using Nakliye.Application.Abstractions;
using Nakliye.Application.Common;
using Nakliye.Application.Delivery;
using Nakliye.Application.Matching;
using Nakliye.Application.Notifications;
using Nakliye.Application.Onboarding;
using Nakliye.Domain.Common;
using Nakliye.Domain.Jobs;

namespace Nakliye.Application.Disputes;

/// <summary>
/// UC-14: itirazın karşı tarafça yanıtlanması (adım 4), açan tarafça geri çekilmesi (2a) ve yönetici kararı (adım 5–7).
/// Para, karar verilene kadar emanette kalır; karar gerekçesiyle durum geçmişine yazılır (FR-12, NFR-04).
/// </summary>
public sealed class DisputeService(
    IUserRepository users,
    ICompanyRepository companies,
    IVehicleRepository vehicles,
    IListingRepository listings,
    IJobRepository jobs,
    IPaymentService payments,
    IFileStorage storage,
    Notifier notifier,
    IUnitOfWork unitOfWork,
    IClock clock)
{
    /// <summary>Karşı taraf bir itiraza en fazla bu kadar yanıt ekleyebilir.</summary>
    public const int MaxResponses = 5;

    public const int MinReasonLength = 10;

    /// <summary>Gerekçe, karar etiketiyle birlikte durum geçmişine (en fazla 500 karakter) sığar.</summary>
    public const int MaxReasonLength = 400;

    public const string WithdrawNote = "İtiraz geri çekildi; ödeme şoföre aktarıldı.";

    private const string ClosedAccount = "Kapatılmış hesap";

    private JobViewFactory Views => new(users, companies, vehicles, listings, jobs);

    /// <summary>Adım 4: karşı taraf açıklamasını ve isteğe bağlı fotoğrafını ekler.</summary>
    public async Task<JobView> RespondAsync(Guid userId, Guid jobId, string text, UploadedFile? photo, CancellationToken cancellationToken)
    {
        var (job, dispute) = await OpenDisputeForPartyAsync(userId, jobId, cancellationToken);
        if (userId != DisputeViews.CounterpartyOf(job, dispute))
        {
            throw new AppException(AppErrorCode.Forbidden, "İtiraza yalnızca karşı taraf yanıt verir.");
        }

        var events = await jobs.ListEventsAsync(job.Id, cancellationToken);
        if (events.Count(item => item.Status == JobStatus.Disputed && item.ActorId == userId) >= MaxResponses)
        {
            throw new AppException(AppErrorCode.Conflict, $"Bir itiraza en fazla {MaxResponses} yanıt eklenebilir.");
        }

        var answer = ValidAnswer(text);
        var bytes = photo is null ? null : await JobPhotos.ReadAsync(photo, cancellationToken);
        var key = bytes is null ? null : await JobPhotos.StoreAsync(storage, job.Id, bytes, cancellationToken);
        jobs.AddEvent(JobStatusEvent.Remark(job, userId, clock.UtcNow, answer, key));
        notifier.DisputeAnswered(job, dispute.OpenedBy);
        await JobPhotos.SaveOrForgetAsync(unitOfWork, storage, key, cancellationToken);
        return await Views.BuildAsync(job, cancellationToken);
    }

    /// <summary>2a: taraflar anlaştı; itirazı açan geri çeker ve ödeme UC-05'teki gibi şoföre aktarılır.</summary>
    public async Task<JobView> WithdrawAsync(Guid userId, Guid jobId, CancellationToken cancellationToken)
    {
        var (job, dispute) = await OpenDisputeForPartyAsync(userId, jobId, cancellationToken);
        if (userId != dispute.OpenedBy)
        {
            throw new AppException(AppErrorCode.Forbidden, "İtirazı yalnızca açan taraf geri çekebilir.");
        }

        var now = clock.UtcNow;
        dispute.Withdraw(userId, now);
        await new DeliverySettlement(jobs, payments, notifier, unitOfWork).ConfirmAsync(job, userId, WithdrawNote, now, cancellationToken);
        return await Views.BuildAsync(job, cancellationToken);
    }

    /// <summary>Yönetici kuyruğu: karar bekleyen itirazlar, en eskisi önce.</summary>
    public async Task<IReadOnlyList<DisputeQueueItem>> ListOpenAsync(CancellationToken cancellationToken)
    {
        var open = await jobs.ListOpenDisputesAsync(cancellationToken);
        var now = clock.UtcNow;
        var items = new List<DisputeQueueItem>(open.Count);
        foreach (var dispute in open)
        {
            items.Add(await QueueItemAsync(dispute, now, cancellationToken));
        }

        return items;
    }

    /// <summary>Yönetici incelemesi (adım 5): iş, iki tarafın iletişim bilgisi, itiraz ve durum geçmişi.</summary>
    public async Task<JobView> GetAsync(Guid jobId, CancellationToken cancellationToken)
    {
        var job = await jobs.FindAsync(jobId, cancellationToken)
            ?? throw new AppException(AppErrorCode.NotFound, "İş bulunamadı.");
        _ = await jobs.FindDisputeAsync(job.Id, cancellationToken)
            ?? throw new AppException(AppErrorCode.NotFound, "Bu işte itiraz yok.");
        return await Views.BuildAsync(job, cancellationToken);
    }

    /// <summary>Yönetici, durum geçmişindeki teslim ve itiraz fotoğraflarını görür.</summary>
    public async Task<JobPhoto> ReadPhotoAsync(Guid jobId, Guid eventId, CancellationToken cancellationToken)
    {
        var item = (await jobs.ListEventsAsync(jobId, cancellationToken)).FirstOrDefault(e => e.Id == eventId);
        if (item?.PhotoKey is not { } key)
        {
            throw new AppException(AppErrorCode.NotFound, "Fotoğraf bulunamadı.");
        }

        return await JobPhotos.ReadStoredAsync(storage, key, cancellationToken);
    }

    /// <summary>
    /// Adım 6–7: karar uygulanır, para emanetten çıkar, iş tamamlanır ve gerekçe durum geçmişine yazılır.
    /// 4a: karşı taraf yanıt vermediyse karar ancak 48 saatlik süre dolunca verilebilir.
    /// </summary>
    public async Task<JobView> DecideAsync(Guid adminId, Guid jobId, DisputeDecisionInput input, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(input);
        var job = await jobs.FindAsync(jobId, cancellationToken)
            ?? throw new AppException(AppErrorCode.NotFound, "İş bulunamadı.");
        var dispute = await OpenDisputeAsync(job, cancellationToken);
        var now = clock.UtcNow;
        await EnsureDecidableAsync(job, dispute, now, cancellationToken);
        var reason = ValidateDecision(job, input);

        var hold = await jobs.FindPaymentAsync(job.Id, PaymentType.Hold, cancellationToken)
            ?? throw new AppException(AppErrorCode.Conflict, "Bu işin emanet kaydı bulunamadı.");
        Resolve(dispute, input, adminId, now);
        var split = DisputeViews.Split(job, input.Decision, dispute.DriverAmount);
        job.ResolveDispute(now);
        jobs.AddEvent(JobStatusEvent.Record(job, adminId, note: DecisionNote(input.Decision, reason)));

        // TC-47, NFR-04: önce karar kaydedilir; aynı anda karar veren ikinci yönetici iş satırında çakışır ve para
        // hareket ettirmeden düşer. Ödeme ancak bundan sonra, aynı veritabanı işleminde yapılır.
        await unitOfWork.ExecuteInTransactionAsync(
            async token =>
            {
                await SaveDecisionAsync(token);
                await MovePaymentAsync(job, hold, split, now, token);
                notifier.DisputeDecided(job, split);
                await unitOfWork.SaveChangesAsync(token);
            },
            cancellationToken);
        return await Views.BuildAsync(job, cancellationToken);
    }

    private async Task SaveDecisionAsync(CancellationToken cancellationToken)
    {
        try
        {
            await unitOfWork.SaveChangesAsync(cancellationToken);
        }
        catch (AppException error) when (error.Code == AppErrorCode.Conflict)
        {
            throw new AppException(AppErrorCode.Conflict, "İtiraz zaten sonuçlandı.", innerException: error);
        }
    }

    public static string DecisionNote(DisputeDecision decision, string reason)
    {
        var label = decision switch
        {
            DisputeDecision.FullPaymentToDriver => "ödemenin tamamı şoföre",
            DisputeDecision.PartialPayment => "kısmi ödeme",
            _ => "navlun işverene iade",
        };
        return $"Yönetici kararı: {label}. Gerekçe: {reason}";
    }

    private static string ValidateDecision(Job job, DisputeDecisionInput input)
    {
        if (!Enum.IsDefined(input.Decision))
        {
            throw new AppException(AppErrorCode.Validation, "Karar geçersiz.");
        }

        var reason = (input.Reason ?? string.Empty).Trim();
        if (reason.Length is < MinReasonLength or > MaxReasonLength)
        {
            throw new AppException(AppErrorCode.Validation, $"Gerekçe {MinReasonLength} ile {MaxReasonLength} karakter arasında olmalı.");
        }

        if (input.Decision == DisputeDecision.PartialPayment && !IsValidPartial(input.DriverAmount, job.DriverPayout))
        {
            throw new AppException(AppErrorCode.Validation, "Kısmi ödemede şoföre geçecek tutar 0 ile şoför payı arasında, en fazla iki ondalıklı olmalı.");
        }

        return reason;
    }

    private static bool IsValidPartial(decimal? amount, decimal driverPayout) =>
        amount is { } value && value > 0 && value < driverPayout && decimal.Round(value, 2) == value;

    private static void Resolve(Dispute dispute, DisputeDecisionInput input, Guid adminId, DateTimeOffset now)
    {
        try
        {
            dispute.Resolve(input.Decision, input.DriverAmount, adminId, now);
        }
        catch (DomainException error)
        {
            throw new AppException(AppErrorCode.Validation, error.Message, innerException: error);
        }
    }

    private async Task MovePaymentAsync(Job job, Payment hold, DisputeSplit split, DateTimeOffset now, CancellationToken cancellationToken)
    {
        if (split.DriverAmount > 0)
        {
            await payments.ReleaseAsync(hold.Reference, split.DriverAmount, cancellationToken);
            jobs.AddPayment(Payment.Record(job.Id, PaymentType.Release, split.DriverAmount, hold.Reference, now));
        }

        if (split.ShipperRefund > 0)
        {
            await payments.RefundAsync(hold.Reference, split.ShipperRefund, cancellationToken);
            jobs.AddPayment(Payment.Record(job.Id, PaymentType.Refund, split.ShipperRefund, hold.Reference, now));
        }
    }

    private async Task EnsureDecidableAsync(Job job, Dispute dispute, DateTimeOffset now, CancellationToken cancellationToken)
    {
        var events = await jobs.ListEventsAsync(job.Id, cancellationToken);
        if (!DisputeViews.Responded(job, dispute, events) && now < dispute.OpenedAt + Deadlines.DisputeResponse)
        {
            throw new AppException(AppErrorCode.Conflict, "Karşı taraf henüz yanıt vermedi; 48 saatlik yanıt süresi dolmadan karar verilemez.");
        }
    }

    private async Task<(Job Job, Dispute Dispute)> OpenDisputeForPartyAsync(Guid userId, Guid jobId, CancellationToken cancellationToken)
    {
        var job = await jobs.FindAsync(jobId, cancellationToken);
        if (job is null || (job.DriverId != userId && job.ShipperId != userId))
        {
            throw new AppException(AppErrorCode.NotFound, "İş bulunamadı.");
        }

        return (job, await OpenDisputeAsync(job, cancellationToken));
    }

    private async Task<Dispute> OpenDisputeAsync(Job job, CancellationToken cancellationToken)
    {
        var dispute = await jobs.FindDisputeAsync(job.Id, cancellationToken)
            ?? throw new AppException(AppErrorCode.NotFound, "Bu işte itiraz yok.");
        return dispute.Status == DisputeStatus.Open && job.Status == JobStatus.Disputed
            ? dispute
            : throw new AppException(AppErrorCode.Conflict, "İtiraz zaten sonuçlandı.");
    }

    private static string ValidAnswer(string? text)
    {
        var trimmed = (text ?? string.Empty).Trim();
        return trimmed.Length is > 0 and <= 500
            ? trimmed
            : throw new AppException(AppErrorCode.Validation, "Yanıt boş olamaz ve en fazla 500 karakter olabilir.");
    }

    private async Task<DisputeQueueItem> QueueItemAsync(Dispute dispute, DateTimeOffset now, CancellationToken cancellationToken)
    {
        var job = await jobs.FindAsync(dispute.JobId, cancellationToken)
            ?? throw new AppException(AppErrorCode.NotFound, "İş bulunamadı.");
        var listing = await listings.FindAsync(job.ListingId, cancellationToken);
        var (pickup, delivery) = listing is null ? (string.Empty, string.Empty) : (listing.PickupProvince, listing.DeliveryProvince);
        var (shipperName, driverName) = await PartyNamesAsync(job, cancellationToken);
        var events = await jobs.ListEventsAsync(job.Id, cancellationToken);
        var responded = DisputeViews.Responded(job, dispute, events);
        var due = dispute.OpenedAt + Deadlines.DisputeResponse;
        return new DisputeQueueItem(
            job.Id,
            pickup,
            delivery,
            job.Freight,
            shipperName,
            driverName,
            dispute.Reason,
            dispute.OpenedBy == job.DriverId ? "driver" : "shipper",
            dispute.OpenedAt,
            due,
            responded,
            responded || now >= due);
    }

    private async Task<(string Shipper, string Driver)> PartyNamesAsync(Job job, CancellationToken cancellationToken)
    {
        var company = await companies.FindAsync(job.ShipperId, cancellationToken);
        var driver = await users.FindByIdAsync(job.DriverId, cancellationToken);
        return (company?.Name ?? ClosedAccount, driver?.FullName ?? ClosedAccount);
    }
}
