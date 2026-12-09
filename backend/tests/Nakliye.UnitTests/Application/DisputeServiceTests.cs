using Nakliye.Application.Common;
using Nakliye.Application.Delivery;
using Nakliye.Application.Disputes;
using Nakliye.Application.Matching;
using Nakliye.Application.Onboarding;
using Nakliye.Domain.Jobs;

namespace Nakliye.UnitTests.Application;

/// <summary>UC-14: karşı tarafın yanıtı, geri çekme (2a), 48 saat kuralı (4a) ve yönetici kararı (FR-12, R3).</summary>
public sealed class DisputeServiceTests
{
    private static readonly byte[] Jpeg = [0xFF, 0xD8, 0xFF, 0xE0, 1, 2, 3, 4];
    private static readonly byte[] Pdf = "%PDF-1.7 belge"u8.ToArray();
    private static readonly Guid Admin = Guid.NewGuid();
    private const string Reason = "İki taraf da fotoğraf ekledi; paletlerin ikisi hasarlı.";

    private static UploadedFile Photo(byte[]? content = null)
    {
        var bytes = content ?? Jpeg;
        return new UploadedFile(new MemoryStream(bytes), bytes.Length);
    }

    /// <summary>Teslim edilmiş ve işverenin itiraz ettiği iş.</summary>
    private static async Task<(MatchingTestContext Context, Guid JobId)> DisputedAsync()
    {
        var context = new MatchingTestContext();
        var listing = context.Publish();
        var request = await context.RequestAsync(listing);
        var job = await context.ApproveAsync(listing, request.Id);
        var driver = context.Driver.Id;
        await context.Deliveries.MarkLoadedAsync(driver, job.Id, Photo(), CancellationToken.None);
        await context.Deliveries.StartTransitAsync(driver, job.Id, CancellationToken.None);
        await context.Deliveries.MarkDeliveredAsync(driver, job.Id, Photo(), CancellationToken.None);
        await context.Deliveries.DisputeAsync(context.Shipper.Id, job.Id, new DisputeInput(DisputeReason.MissingOrDamaged, "İki palet hasarlı geldi."), CancellationToken.None);
        return (context, job.Id);
    }

    private static Task<JobView> RespondAsync(MatchingTestContext context, Guid jobId, UploadedFile? photo = null) =>
        context.Disputes.RespondAsync(context.Driver.Id, jobId, "Yükleme fotoğrafında paletler sağlam.", photo, CancellationToken.None);

    private static Task<JobView> DecideAsync(MatchingTestContext context, Guid jobId, DisputeDecision decision, decimal? amount = null, string reason = Reason) =>
        context.Disputes.DecideAsync(Admin, jobId, new DisputeDecisionInput(decision, amount, reason), CancellationToken.None);

    [Fact]
    public async Task FullPaymentToDriver_ReleasesTheNetAmount_AndCompletesTheJob()
    {
        var (context, jobId) = await DisputedAsync();
        await RespondAsync(context, jobId);

        var done = await DecideAsync(context, jobId, DisputeDecision.FullPaymentToDriver);

        Assert.Equal(JobStatus.Completed, done.Status);
        Assert.Equal(DisputeStatus.Resolved, done.Dispute!.Status);
        Assert.Equal(17_945m, done.Dispute.DriverAmount);
        Assert.Equal(0m, done.Dispute.ShipperRefund);
        Assert.Equal(17_945m, Assert.Single(context.Payments.Releases).Amount);
        Assert.Empty(context.Payments.Refunds);
        var last = done.Events[^1];
        Assert.Equal("admin", last.Actor);
        Assert.Equal(JobStatus.Completed, last.Status);
        Assert.Contains(Reason, last.Note, StringComparison.Ordinal);
    }

    /// <summary>R3: kısmi kararda girilen tutar şoföre, şoför payının kalanı işverene; platform payı korunur.</summary>
    [Fact]
    public async Task PartialPayment_SplitsTheDriverShare()
    {
        var (context, jobId) = await DisputedAsync();
        await RespondAsync(context, jobId);

        var done = await DecideAsync(context, jobId, DisputeDecision.PartialPayment, 10_000m);

        Assert.Equal(10_000m, Assert.Single(context.Payments.Releases).Amount);
        Assert.Equal(7_945m, Assert.Single(context.Payments.Refunds).Amount);
        Assert.Equal(10_000m, done.Dispute!.DriverAmount);
        Assert.Equal(7_945m, done.Dispute.ShipperRefund);
        Assert.Contains(context.Jobs.Payments, p => p.Type == PaymentType.Refund && p.Amount == 7_945m);
    }

    [Fact]
    public async Task Refund_ReturnsTheWholeFreightToTheShipper()
    {
        var (context, jobId) = await DisputedAsync();
        await RespondAsync(context, jobId);

        var done = await DecideAsync(context, jobId, DisputeDecision.RefundToShipper);

        Assert.Empty(context.Payments.Releases);
        Assert.Equal(18_500m, Assert.Single(context.Payments.Refunds).Amount);
        Assert.Equal(0m, done.Dispute!.DriverAmount);
        Assert.Equal(JobStatus.Completed, done.Status);
    }

    /// <summary>4a ve sınır değer: yanıt yoksa karar 48 saat dolmadan verilemez; 48. saatte verilebilir.</summary>
    [Fact]
    public async Task WithoutAnAnswer_TheAdminWaits48Hours()
    {
        var (context, jobId) = await DisputedAsync();

        context.Clock.Advance(TimeSpan.FromHours(48) - TimeSpan.FromMinutes(1));
        var early = await Assert.ThrowsAsync<AppException>(() => DecideAsync(context, jobId, DisputeDecision.FullPaymentToDriver));
        var queueBefore = Assert.Single(await context.Disputes.ListOpenAsync(CancellationToken.None));
        context.Clock.Advance(TimeSpan.FromMinutes(1));
        var queueAfter = Assert.Single(await context.Disputes.ListOpenAsync(CancellationToken.None));
        var done = await DecideAsync(context, jobId, DisputeDecision.FullPaymentToDriver);

        Assert.Equal(AppErrorCode.Conflict, early.Code);
        Assert.False(queueBefore.CanDecide);
        Assert.False(queueBefore.Responded);
        Assert.True(queueAfter.CanDecide);
        Assert.Equal(JobStatus.Completed, done.Status);
        Assert.Empty(await context.Disputes.ListOpenAsync(CancellationToken.None));
    }

    [Fact]
    public async Task Answer_IsRecordedWithPhoto_AndUnlocksTheDecision()
    {
        var (context, jobId) = await DisputedAsync();
        var filesBefore = context.Storage.Files.Count;

        var answered = await RespondAsync(context, jobId, Photo());
        var queue = Assert.Single(await context.Disputes.ListOpenAsync(CancellationToken.None));

        var last = answered.Events[^1];
        Assert.Equal("driver", last.Actor);
        Assert.Equal(JobStatus.Disputed, last.Status);
        Assert.True(last.HasPhoto);
        Assert.Equal(filesBefore + 1, context.Storage.Files.Count);
        Assert.True(answered.Dispute!.Responded);
        Assert.Equal("shipper", answered.Dispute.OpenedBy);
        Assert.True(queue.CanDecide);
        Assert.Equal("Kuzey Lojistik Ltd. Şti.", queue.ShipperName);
        Assert.Equal("Mehmet Demir", queue.DriverName);
    }

    /// <summary>R2: yalnızca karşı taraf yanıtlar, yalnızca açan geri çeker; yabancı işi göremez.</summary>
    [Fact]
    public async Task OnlyTheRightSide_AnswersOrWithdraws()
    {
        var (context, jobId) = await DisputedAsync();
        var stranger = context.AddDriver("+905321119999", "Ali Kaya");

        var openerAnswers = await Assert.ThrowsAsync<AppException>(() =>
            context.Disputes.RespondAsync(context.Shipper.Id, jobId, "Ben de yanıt vereyim.", null, CancellationToken.None));
        var strangerAnswers = await Assert.ThrowsAsync<AppException>(() =>
            context.Disputes.RespondAsync(stranger.Id, jobId, "Merhaba.", null, CancellationToken.None));
        var driverWithdraws = await Assert.ThrowsAsync<AppException>(() =>
            context.Disputes.WithdrawAsync(context.Driver.Id, jobId, CancellationToken.None));

        Assert.Equal(AppErrorCode.Forbidden, openerAnswers.Code);
        Assert.Equal(AppErrorCode.NotFound, strangerAnswers.Code);
        Assert.Equal(AppErrorCode.Forbidden, driverWithdraws.Code);
        Assert.Equal(JobStatus.Disputed, context.Jobs.Items.Single().Status);
    }

    /// <summary>2a: taraflar anlaşır, itirazı açan geri çeker; ödeme UC-05'teki gibi şoföre aktarılır.</summary>
    [Fact]
    public async Task Withdraw_PaysTheDriver_AndClosesTheDispute()
    {
        var (context, jobId) = await DisputedAsync();

        var done = await context.Disputes.WithdrawAsync(context.Shipper.Id, jobId, CancellationToken.None);
        var again = await Assert.ThrowsAsync<AppException>(() => DecideAsync(context, jobId, DisputeDecision.RefundToShipper));

        Assert.Equal(JobStatus.Completed, done.Status);
        Assert.Equal(DisputeStatus.Withdrawn, done.Dispute!.Status);
        Assert.Equal(17_945m, Assert.Single(context.Payments.Releases).Amount);
        Assert.Equal(DisputeService.WithdrawNote, done.Events[^1].Note);
        Assert.Equal(AppErrorCode.Conflict, again.Code);
        Assert.Empty(context.Payments.Refunds);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(17_945)]
    [InlineData(20_000)]
    public async Task PartialAmount_MustBeBetweenZeroAndTheDriverShare(int amount)
    {
        var (context, jobId) = await DisputedAsync();
        await RespondAsync(context, jobId);

        var error = await Assert.ThrowsAsync<AppException>(() => DecideAsync(context, jobId, DisputeDecision.PartialPayment, amount));

        Assert.Equal(AppErrorCode.Validation, error.Code);
        Assert.Empty(context.Payments.Releases);
        Assert.Equal(JobStatus.Disputed, context.Jobs.Items.Single().Status);
    }

    [Fact]
    public async Task PartialAmount_WithMoreThanTwoDecimals_AndShortReason_AreRefused()
    {
        var (context, jobId) = await DisputedAsync();
        await RespondAsync(context, jobId);

        var decimals = await Assert.ThrowsAsync<AppException>(() => DecideAsync(context, jobId, DisputeDecision.PartialPayment, 10_000.005m));
        var shortReason = await Assert.ThrowsAsync<AppException>(() => DecideAsync(context, jobId, DisputeDecision.FullPaymentToDriver, reason: "Kısa"));
        var undefined = await Assert.ThrowsAsync<AppException>(() => DecideAsync(context, jobId, (DisputeDecision)9));

        Assert.Equal(AppErrorCode.Validation, decimals.Code);
        Assert.Equal(AppErrorCode.Validation, shortReason.Code);
        Assert.Equal(AppErrorCode.Validation, undefined.Code);
    }

    /// <summary>TC-47, NFR-04: iki yönetici aynı anda karar verirse ikincisinin kaydı iş satırında çakışır; para hareket etmez.</summary>
    [Fact]
    public async Task ConcurrentDecision_MovesNoMoney()
    {
        var (context, jobId) = await DisputedAsync();
        await RespondAsync(context, jobId);
        context.UnitOfWork.FailNext = true;

        var error = await Assert.ThrowsAsync<AppException>(() => DecideAsync(context, jobId, DisputeDecision.RefundToShipper));

        Assert.Equal(AppErrorCode.Conflict, error.Code);
        Assert.Equal("İtiraz zaten sonuçlandı.", error.Message);
        Assert.Empty(context.Payments.Releases);
        Assert.Empty(context.Payments.Refunds);
    }

    [Fact]
    public async Task SecondDecision_IsConflict_AndPaysNothingMore()
    {
        var (context, jobId) = await DisputedAsync();
        await RespondAsync(context, jobId);
        await DecideAsync(context, jobId, DisputeDecision.FullPaymentToDriver);

        var again = await Assert.ThrowsAsync<AppException>(() => DecideAsync(context, jobId, DisputeDecision.RefundToShipper));
        var lateAnswer = await Assert.ThrowsAsync<AppException>(() => RespondAsync(context, jobId));

        Assert.Equal(AppErrorCode.Conflict, again.Code);
        Assert.Equal(AppErrorCode.Conflict, lateAnswer.Code);
        Assert.Single(context.Payments.Releases);
        Assert.Empty(context.Payments.Refunds);
    }

    [Fact]
    public async Task AnswerPhoto_MustBeAnImage_AndTheTextIsRequired()
    {
        var (context, jobId) = await DisputedAsync();
        var filesBefore = context.Storage.Files.Count;

        var pdf = await Assert.ThrowsAsync<AppException>(() => RespondAsync(context, jobId, Photo(Pdf)));
        var blank = await Assert.ThrowsAsync<AppException>(() =>
            context.Disputes.RespondAsync(context.Driver.Id, jobId, "   ", null, CancellationToken.None));

        Assert.Equal(AppErrorCode.Validation, pdf.Code);
        Assert.Equal(AppErrorCode.Validation, blank.Code);
        Assert.Equal(filesBefore, context.Storage.Files.Count);
    }

    [Fact]
    public async Task AnswersAreLimited()
    {
        var (context, jobId) = await DisputedAsync();
        for (var i = 0; i < DisputeService.MaxResponses; i++)
        {
            await RespondAsync(context, jobId);
        }

        var tooMany = await Assert.ThrowsAsync<AppException>(() => RespondAsync(context, jobId));

        Assert.Equal(AppErrorCode.Conflict, tooMany.Code);
    }

    [Fact]
    public async Task JobWithoutDispute_IsNotFoundForTheAdmin()
    {
        var context = new MatchingTestContext();
        var listing = context.Publish();
        var request = await context.RequestAsync(listing);
        var job = await context.ApproveAsync(listing, request.Id);

        var error = await Assert.ThrowsAsync<AppException>(() => context.Disputes.GetAsync(job.Id, CancellationToken.None));
        var missing = await Assert.ThrowsAsync<AppException>(() => context.Disputes.GetAsync(Guid.NewGuid(), CancellationToken.None));

        Assert.Equal(AppErrorCode.NotFound, error.Code);
        Assert.Equal(AppErrorCode.NotFound, missing.Code);
        Assert.Null(job.Dispute);
    }

    /// <summary>
    /// UC-14 adım 5: yönetici itirazlı işi iki tarafın bilgisi ve durum geçmişiyle açar, teslim fotoğrafını görür.
    /// Fotoğrafı olmayan ya da başka işe ait kayıt 404; tanımsız karar türü 400 ve ödeme yapılmaz.
    /// </summary>
    [Fact]
    public async Task Admin_ReviewsTheDisputedJob_WithItsPhotos()
    {
        var (context, jobId) = await DisputedAsync();
        var none = CancellationToken.None;

        var view = await context.Disputes.GetAsync(jobId, none);
        var delivered = view.Events.Last(e => e.Status == JobStatus.Delivered);
        var withoutPhoto = view.Events.First(e => !e.HasPhoto);
        var photo = await context.Disputes.ReadPhotoAsync(jobId, delivered.Id, none);
        var noPhoto = await Assert.ThrowsAsync<AppException>(() => context.Disputes.ReadPhotoAsync(jobId, withoutPhoto.Id, none));
        var otherJob = await Assert.ThrowsAsync<AppException>(() => context.Disputes.ReadPhotoAsync(Guid.NewGuid(), delivered.Id, none));
        await RespondAsync(context, jobId);
        var unknown = await Assert.ThrowsAsync<AppException>(() => DecideAsync(context, jobId, (DisputeDecision)99));

        Assert.Equal(JobStatus.Disputed, view.Status);
        Assert.Equal("shipper", view.Dispute!.OpenedBy);
        Assert.True(delivered.HasPhoto);
        Assert.Equal(Jpeg, photo.Content);
        Assert.Equal("image/jpeg", photo.ContentType);
        Assert.Equal(AppErrorCode.NotFound, noPhoto.Code);
        Assert.Equal(AppErrorCode.NotFound, otherJob.Code);
        Assert.Equal(AppErrorCode.Validation, unknown.Code);
        Assert.Empty(context.Payments.Releases);
    }

    /// <summary>UC-14: itirazı şoför de açabilir (ör. ödeme anlaşmazlığı); bu durumda işveren yanıtlar, şoför geri çeker.</summary>
    [Fact]
    public async Task Driver_CanOpenADispute_AndTheShipperAnswers()
    {
        var context = new MatchingTestContext();
        var listing = context.Publish();
        var request = await context.RequestAsync(listing);
        var job = await context.ApproveAsync(listing, request.Id);
        var driver = context.Driver.Id;
        await context.Deliveries.MarkLoadedAsync(driver, job.Id, Photo(), CancellationToken.None);
        await context.Deliveries.StartTransitAsync(driver, job.Id, CancellationToken.None);
        await context.Deliveries.MarkDeliveredAsync(driver, job.Id, Photo(), CancellationToken.None);

        var opened = await context.Deliveries.DisputeAsync(driver, job.Id, new DisputeInput(DisputeReason.PaymentDisagreement, "İşveren bekleme ücretini kabul etmiyor."), CancellationToken.None);
        var answered = await context.Disputes.RespondAsync(context.Shipper.Id, job.Id, "Bekleme süresi sözleşmede yoktu.", null, CancellationToken.None);
        var byShipper = await Assert.ThrowsAsync<AppException>(() => context.Disputes.WithdrawAsync(context.Shipper.Id, job.Id, CancellationToken.None));
        var done = await context.Disputes.WithdrawAsync(driver, job.Id, CancellationToken.None);

        Assert.Equal("driver", opened.Dispute!.OpenedBy);
        Assert.StartsWith("Şoför itiraz açtı", opened.Events[^1].Note, StringComparison.Ordinal);
        Assert.True(answered.Dispute!.Responded);
        Assert.Equal(AppErrorCode.Forbidden, byShipper.Code);
        Assert.Equal(JobStatus.Completed, done.Status);
        Assert.Equal(17_945m, Assert.Single(context.Payments.Releases).Amount);
    }
}
