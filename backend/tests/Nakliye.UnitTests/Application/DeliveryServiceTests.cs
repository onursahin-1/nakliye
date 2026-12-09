using Nakliye.Application.Common;
using Nakliye.Application.Delivery;
using Nakliye.Application.Matching;
using Nakliye.Application.Onboarding;
using Nakliye.Domain.Jobs;

namespace Nakliye.UnitTests.Application;

/// <summary>UC-05 ve UC-12: yükleme, yola çıkış, teslim, onay, itiraz ve 48 saatte otomatik onay (TC-29 – TC-35).</summary>
public sealed class DeliveryServiceTests
{
    private static readonly byte[] Jpeg = [0xFF, 0xD8, 0xFF, 0xE0, 1, 2, 3, 4];
    private static readonly byte[] Pdf = "%PDF-1.7 belge"u8.ToArray();
    private static readonly JobStatus[] FullHistory = [JobStatus.Matched, JobStatus.Loaded, JobStatus.InTransit, JobStatus.Delivered, JobStatus.Completed];
    private static readonly bool[] PhotoSteps = [false, true, false, true, false];

    private static UploadedFile Photo(byte[]? content = null)
    {
        var bytes = content ?? Jpeg;
        return new UploadedFile(new MemoryStream(bytes), bytes.Length);
    }

    private static async Task<(MatchingTestContext Context, JobView Job)> MatchedAsync()
    {
        var context = new MatchingTestContext();
        var listing = context.Publish();
        var request = await context.RequestAsync(listing);
        return (context, await context.ApproveAsync(listing, request.Id));
    }

    private static async Task<JobView> DeliverAsync(MatchingTestContext context, Guid jobId)
    {
        var driver = context.Driver.Id;
        await context.Deliveries.MarkLoadedAsync(driver, jobId, Photo(), CancellationToken.None);
        await context.Deliveries.StartTransitAsync(driver, jobId, CancellationToken.None);
        return await context.Deliveries.MarkDeliveredAsync(driver, jobId, Photo(), CancellationToken.None);
    }

    [Fact]
    public async Task FullFlow_EndsCompleted_AndPaysTheDriverTheNetAmount()
    {
        var (context, job) = await MatchedAsync();

        var delivered = await DeliverAsync(context, job.Id);
        var done = await context.Deliveries.ConfirmAsync(context.Shipper.Id, job.Id, CancellationToken.None);

        Assert.Equal(JobStatus.Delivered, delivered.Status);
        Assert.Equal(delivered.StatusChangedAt.AddHours(48), delivered.AutoConfirmAt);
        Assert.Equal(JobStatus.Completed, done.Status);
        Assert.Null(done.AutoConfirmAt);
        Assert.Equal(($"HOLD-{job.Id:N}", 17_945m), Assert.Single(context.Payments.Releases));
        Assert.Contains(context.Jobs.Payments, p => p.Type == PaymentType.Release && p.Amount == 17_945m);
        Assert.Equal(FullHistory, done.Events.Select(e => e.Status).ToArray());
        Assert.Equal(PhotoSteps, done.Events.Select(e => e.HasPhoto).ToArray());
        Assert.Equal(2, context.Storage.Files.Count);
    }

    [Fact]
    public async Task Steps_MustFollowTheOrder_AndOnlyTheDriverMarksThem()
    {
        var (context, job) = await MatchedAsync();
        var stranger = context.AddDriver("+905321119999", "Ali Kaya");

        var tooEarly = await Assert.ThrowsAsync<AppException>(() => context.Deliveries.MarkDeliveredAsync(context.Driver.Id, job.Id, Photo(), CancellationToken.None));
        var byShipper = await Assert.ThrowsAsync<AppException>(() => context.Deliveries.MarkLoadedAsync(context.Shipper.Id, job.Id, Photo(), CancellationToken.None));
        var byStranger = await Assert.ThrowsAsync<AppException>(() => context.Deliveries.MarkLoadedAsync(stranger.Id, job.Id, Photo(), CancellationToken.None));

        Assert.Equal(AppErrorCode.Conflict, tooEarly.Code);
        Assert.Equal(AppErrorCode.Forbidden, byShipper.Code);
        Assert.Equal(AppErrorCode.NotFound, byStranger.Code);
        Assert.Equal(JobStatus.Matched, context.Jobs.Items.Single().Status);
        Assert.Empty(context.Storage.Files);
    }

    [Fact]
    public async Task OnlyJpegOrPng_IsAcceptedAsAPhoto()
    {
        var (context, job) = await MatchedAsync();

        var error = await Assert.ThrowsAsync<AppException>(() => context.Deliveries.MarkLoadedAsync(context.Driver.Id, job.Id, Photo(Pdf), CancellationToken.None));

        Assert.Equal(AppErrorCode.Validation, error.Code);
        Assert.Equal(JobStatus.Matched, context.Jobs.Items.Single().Status);
        Assert.Empty(context.Storage.Files);
    }

    [Fact]
    public async Task OnlyTheShipper_ConfirmsADeliveredJob()
    {
        var (context, job) = await MatchedAsync();

        var beforeDelivery = await Assert.ThrowsAsync<AppException>(() => context.Deliveries.ConfirmAsync(context.Shipper.Id, job.Id, CancellationToken.None));
        await DeliverAsync(context, job.Id);
        var byDriver = await Assert.ThrowsAsync<AppException>(() => context.Deliveries.ConfirmAsync(context.Driver.Id, job.Id, CancellationToken.None));

        Assert.Equal(AppErrorCode.Conflict, beforeDelivery.Code);
        Assert.Equal(AppErrorCode.Forbidden, byDriver.Code);
        Assert.Empty(context.Payments.Releases);
    }

    [Fact]
    public async Task Dispute_KeepsThePaymentInEscrow()
    {
        var (context, job) = await MatchedAsync();
        await DeliverAsync(context, job.Id);

        var disputed = await context.Deliveries.DisputeAsync(context.Shipper.Id, job.Id, new DisputeInput(DisputeReason.MissingOrDamaged, "İki palet hasarlı geldi."), CancellationToken.None);
        context.Clock.Advance(TimeSpan.FromHours(72));
        var later = await context.JobQueries.GetAsync(context.Shipper.Id, job.Id, CancellationToken.None);

        Assert.Equal(JobStatus.Disputed, disputed.Status);
        Assert.Equal(JobStatus.Disputed, later.Status);
        Assert.Equal(DisputeReason.MissingOrDamaged, Assert.Single(context.Jobs.Disputes).Reason);
        Assert.Empty(context.Payments.Releases);
    }

    /// <summary>
    /// NFR-04: onay kaydedilirken iş satırı çakışırsa (aynı anda itiraz açıldı ya da başka bir onay geldi) para hareket
    /// etmez. Önce durum kaydedilir, ödeme ancak ondan sonra yapılır.
    /// </summary>
    [Fact]
    public async Task ConcurrentChange_OnConfirm_MovesNoMoney()
    {
        var (context, job) = await MatchedAsync();
        await DeliverAsync(context, job.Id);
        context.UnitOfWork.FailNext = true;

        var error = await Assert.ThrowsAsync<AppException>(() => context.Deliveries.ConfirmAsync(context.Shipper.Id, job.Id, CancellationToken.None));

        Assert.Equal(AppErrorCode.Conflict, error.Code);
        Assert.Empty(context.Payments.Releases);
        Assert.DoesNotContain(context.Jobs.Payments, p => p.Type == PaymentType.Release);
    }

    [Fact]
    public async Task ConcurrentChange_OnAutoConfirm_MovesNoMoney_AndReadingDoesNotFail()
    {
        var (context, job) = await MatchedAsync();
        await DeliverAsync(context, job.Id);
        context.Clock.Advance(TimeSpan.FromHours(48));
        context.UnitOfWork.FailNext = true;

        await context.JobQueries.GetAsync(context.Driver.Id, job.Id, CancellationToken.None);

        Assert.Empty(context.Payments.Releases);
    }

    [Fact]
    public async Task WithoutAnswerFor48Hours_TheDeliveryIsConfirmedAutomatically()
    {
        var (context, job) = await MatchedAsync();
        await DeliverAsync(context, job.Id);

        context.Clock.Advance(TimeSpan.FromHours(47));
        var stillWaiting = await context.JobQueries.GetAsync(context.Driver.Id, job.Id, CancellationToken.None);
        context.Clock.Advance(TimeSpan.FromHours(1));
        var confirmed = await context.JobQueries.GetAsync(context.Driver.Id, job.Id, CancellationToken.None);

        Assert.Equal(JobStatus.Delivered, stillWaiting.Status);
        Assert.Equal(JobStatus.Completed, confirmed.Status);
        var last = confirmed.Events[^1];
        Assert.Equal("shipper", last.Actor);
        Assert.Equal("İşveren 48 saat içinde yanıt vermediği için teslim otomatik onaylandı.", last.Note);
        Assert.Single(context.Payments.Releases);
    }

    [Fact]
    public async Task Photos_AreVisibleOnlyToTheTwoSides()
    {
        var (context, job) = await MatchedAsync();
        var delivered = await DeliverAsync(context, job.Id);
        var photoEvent = delivered.Events.First(e => e.HasPhoto);
        var stranger = context.AddShipper("+905329991111", "Başka Firma");

        var seen = await context.Deliveries.ReadPhotoAsync(context.Shipper.Id, job.Id, photoEvent.Id, CancellationToken.None);
        var error = await Assert.ThrowsAsync<AppException>(() => context.Deliveries.ReadPhotoAsync(stranger.Id, job.Id, photoEvent.Id, CancellationToken.None));

        Assert.Equal(Jpeg, seen.Content);
        Assert.Equal("image/jpeg", seen.ContentType);
        Assert.Equal(AppErrorCode.NotFound, error.Code);
    }
}
