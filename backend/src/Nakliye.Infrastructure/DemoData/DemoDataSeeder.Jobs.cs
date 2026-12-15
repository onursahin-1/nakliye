using Nakliye.Application.Delivery;
using Nakliye.Application.Disputes;
using Nakliye.Application.Matching;
using Nakliye.Domain.Common;
using Nakliye.Domain.Jobs;
using Nakliye.Domain.Listings;
using Nakliye.Domain.Notifications;
using Nakliye.Domain.Users;

namespace Nakliye.Infrastructure.DemoData;

/// <summary>
/// İşlerin adımları: eşleşme ve emanet, varış, yükleme, yola çıkış, gecikme, teslim, onay, itiraz, yönetici kararı,
/// puan ve mesaj. Her adım uygulamadaki servisin yazdığı kayıtları (durum geçmişi, ödeme, bildirim) aynı biçimde yazar.
/// </summary>
public sealed partial class DemoDataSeeder
{
    /// <summary>DeliverySettlement.AutoConfirmNote ile aynı metin (o sınıf Application dışına kapalı).</summary>
    private const string AutoConfirmNote = "İşveren 48 saat içinde yanıt vermediği için teslim otomatik onaylandı.";

    /// <summary>Genel, zamanında, iletişim, güvenilirlik (1–5) ve isteğe bağlı yorum.</summary>
    private sealed record Review(int Overall, int Timeliness, int Communication, int Reliability, string? Comment);

    /// <summary>
    /// UC-04 / UC-10: ilan verilir, şoför talep eder (ya da işveren teklif eder), karşı taraf kabul eder; iş oluşur ve
    /// navlun emanete alınır. Yükleme aralığı <paramref name="pickupFrom"/>'da başlar.
    /// </summary>
    private Job Match(User shipper, User driver, Leg leg, Load load, DateTimeOffset pickupFrom, DateTimeOffset matchedAt, bool offer = false)
    {
        var listing = Publish(shipper, leg, load, pickupFrom, matchedAt.AddHours(-8));
        var requestAt = matchedAt.AddHours(-1);
        var request = offer ? OfferTo(driver, listing, requestAt) : RequestFrom(driver, listing, requestAt);
        request.Accept(matchedAt);
        listing.MarkMatched();

        var job = Job.Match(listing.Id, driver.Id, shipper.Id, listing.Freight, _pricing.PlatformFeeRate, matchedAt);
        _db.Jobs.Add(job);
        var actor = offer ? driver.Id : shipper.Id;
        _db.JobStatusEvents.Add(JobStatusEvent.Record(job, actor));
        Notify(matchedAt).Matched(job, listing, actor);
        _db.Payments.Add(Payment.Record(job.Id, PaymentType.Hold, job.Freight, $"FAKE-{job.Id:N}", matchedAt));
        return job;
    }

    /// <summary>UC-12 adım 1: "Yükleme noktasındayım".</summary>
    private void Arrive(Job job, DateTimeOffset at)
    {
        job.ArriveAtPickup(at);
        _db.JobStatusEvents.Add(JobStatusEvent.Remark(job, job.DriverId, at, DeliveryService.ArrivedNote));
        Notify(at).ArrivedAtPickup(job);
    }

    /// <summary>UC-05: yükleme fotoğrafla işaretlenir.</summary>
    private async Task LoadAsync(Job job, DateTimeOffset at, CancellationToken cancellationToken)
    {
        job.MarkLoaded(at);
        _db.JobStatusEvents.Add(JobStatusEvent.Record(job, job.DriverId, await PhotoAsync(job, cancellationToken)));
        Notify(at).JobProgress(job);
    }

    private void StartTransit(Job job, DateTimeOffset at)
    {
        job.StartTransit(at);
        _db.JobStatusEvents.Add(JobStatusEvent.Record(job, job.DriverId));
        Notify(at).JobProgress(job);
    }

    /// <summary>UC-05: teslim fotoğrafla işaretlenir; işverenin 48 saatlik onay süresi başlar.</summary>
    private async Task DeliverAsync(Job job, DateTimeOffset at, CancellationToken cancellationToken)
    {
        job.MarkDelivered(at);
        _db.JobStatusEvents.Add(JobStatusEvent.Record(job, job.DriverId, await PhotoAsync(job, cancellationToken)));
        Notify(at).JobProgress(job);
    }

    /// <summary>Eşleşmeden teslime kadar bütün şoför adımları: varış, yükleme, yola çıkış, teslim.</summary>
    private async Task DriveAsync(Job job, DateTimeOffset pickupFrom, DateTimeOffset deliveredAt, CancellationToken cancellationToken)
    {
        Arrive(job, pickupFrom.AddMinutes(20));
        await LoadAsync(job, pickupFrom.AddHours(1.5), cancellationToken);
        StartTransit(job, pickupFrom.AddHours(2));
        await DeliverAsync(job, deliveredAt, cancellationToken);
    }

    /// <summary>UC-12 3a.</summary>
    private void ReportDelay(Job job, DateTimeOffset estimatedArrival, string reason, DateTimeOffset at)
    {
        job.ReportDelay(estimatedArrival, reason, at);
        _db.JobStatusEvents.Add(JobStatusEvent.Remark(job, job.DriverId, at, $"Gecikme bildirildi. Tahmini varış: {TurkeyTime.Format(estimatedArrival)}. Neden: {job.DelayReason}"));
        Notify(at).DelayReported(job);
    }

    /// <summary>UC-05 adım 4–6: teslim onaylanır, şoför payı emanetten aktarılır, iki taraf puanlamaya çağrılır.</summary>
    private void Confirm(Job job, Guid actorId, DateTimeOffset at, string? note = null)
    {
        job.ConfirmDelivery(at);
        _db.JobStatusEvents.Add(JobStatusEvent.Record(job, actorId, note: note));
        _db.Payments.Add(Payment.Record(job.Id, PaymentType.Release, job.DriverPayout, $"FAKE-{job.Id:N}", at));
        Notify(at).Settled(job, job.DriverPayout);
    }

    /// <summary>UC-05 4b: işveren 48 saat içinde yanıt vermedi.</summary>
    private void AutoConfirm(Job job) => Confirm(job, job.ShipperId, job.AutoConfirmAt!.Value, AutoConfirmNote);

    /// <summary>UC-14 adım 1–3.</summary>
    private Dispute OpenDispute(Job job, Guid openedBy, DisputeReason reason, string description, DateTimeOffset at)
    {
        var dispute = Dispute.Open(job, openedBy, reason, description, at);
        _db.Disputes.Add(dispute);
        var side = openedBy == job.DriverId ? "Şoför" : "İşveren";
        _db.JobStatusEvents.Add(JobStatusEvent.Record(job, openedBy, note: $"{side} itiraz açtı; ödeme yönetici kararına kadar emanette."));
        Notify(at).DisputeOpened(job, openedBy);
        return dispute;
    }

    /// <summary>UC-14 adım 4: karşı taraf açıklama ve fotoğraf ekler.</summary>
    private async Task RespondAsync(Job job, Dispute dispute, string text, DateTimeOffset at, CancellationToken cancellationToken)
    {
        var responder = DisputeViews.CounterpartyOf(job, dispute);
        _db.JobStatusEvents.Add(JobStatusEvent.Remark(job, responder, at, text, await PhotoAsync(job, cancellationToken)));
        Notify(at).DisputeAnswered(job, dispute.OpenedBy);
    }

    /// <summary>UC-14 adım 6–7: yönetici kararı ve para hareketi.</summary>
    private void Decide(Job job, Dispute dispute, DisputeDecision decision, decimal? driverAmount, string reason, DateTimeOffset at)
    {
        dispute.Resolve(decision, driverAmount, _admin.Id, at);
        var split = DisputeViews.Split(job, decision, dispute.DriverAmount);
        job.ResolveDispute(at);
        _db.JobStatusEvents.Add(JobStatusEvent.Record(job, _admin.Id, note: DisputeService.DecisionNote(decision, reason)));
        if (split.DriverAmount > 0)
        {
            _db.Payments.Add(Payment.Record(job.Id, PaymentType.Release, split.DriverAmount, $"FAKE-{job.Id:N}", at));
        }

        if (split.ShipperRefund > 0)
        {
            _db.Payments.Add(Payment.Record(job.Id, PaymentType.Refund, split.ShipperRefund, $"FAKE-{job.Id:N}", at));
        }

        Notify(at).DisputeDecided(job, split);
    }

    /// <summary>UC-14 2a: taraflar anlaştı, itirazı açan geri çekti; ödeme şoföre geçer.</summary>
    private void Withdraw(Job job, Dispute dispute, DateTimeOffset at)
    {
        dispute.Withdraw(dispute.OpenedBy, at);
        Confirm(job, dispute.OpenedBy, at, DisputeService.WithdrawNote);
    }

    /// <summary>UC-06: puan ve isteğe bağlı yorum. İş tamamlandıktan sonra 7 gün içinde verilir.</summary>
    private Rating Rate(Job job, Guid raterId, Review review, DateTimeOffset at)
    {
        var rating = Rating.Give(job, raterId, new RatingScores(review.Overall, review.Timeliness, review.Communication, review.Reliability), review.Comment, at);
        _db.Ratings.Add(rating);
        return rating;
    }

    /// <summary>
    /// UC-13: yazışma. Bir saatten eski mesajlar okunmuş sayılır; yeni mesaj varsa alıcıya tek "yeni mesaj" bildirimi düşer.
    /// </summary>
    private void Chat(Job job, params (Guid Sender, DateTimeOffset At, string Text)[] lines)
    {
        foreach (var (sender, at, text) in lines)
        {
            var message = Message.Send(job, sender, text, null, at);
            if (at < H(-1))
            {
                message.MarkRead(at.AddMinutes(7));
            }

            _db.Messages.Add(message);
        }

        var unread = lines.Where(line => line.At >= H(-1)).ToList();
        if (unread.Count > 0)
        {
            var first = unread[0];
            var recipient = first.Sender == job.DriverId ? job.ShipperId : job.DriverId;
            var title = first.Sender == job.DriverId ? "Şoförden yeni mesaj" : "İşverenden yeni mesaj";
            _db.Notifications.Add(Notification.Create(recipient, NotificationKind.MessageReceived, title, "İş yazışmasında okunmamış mesajın var.", first.At, job.Id));
        }
    }

    /// <summary>Yükleme, teslim ya da itiraz fotoğrafı yerine geçen görsel; işin klasörüne yazılır.</summary>
    private async Task<string> PhotoAsync(Job job, CancellationToken cancellationToken)
    {
        var key = $"jobs/{job.Id:N}/{Guid.NewGuid():N}.png";
        await _storage.SaveAsync(key, DemoImages.Photo(_photoCount++), DemoImages.ContentType, cancellationToken);
        return key;
    }
}
