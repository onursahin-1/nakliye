using Nakliye.Application.Common;
using Nakliye.Application.Delivery;
using Nakliye.Application.Matching;
using Nakliye.Application.Onboarding;
using Nakliye.Domain.Common;
using Nakliye.Domain.Jobs;
using Nakliye.Domain.Listings;
using Nakliye.Domain.Notifications;

namespace Nakliye.UnitTests.Application;

/// <summary>
/// Süreye bağlı kurallar kimse ekranı açmasa da işler (UC-04 4a, UC-10 6a, UC-05 4b; TC-64) ve UC-12 adım 1 ile 3a
/// (yükleme noktasına varış, gecikme bildirimi; TC-65).
/// </summary>
public sealed class DeadlineAndProgressTests
{
    private static readonly CancellationToken None = CancellationToken.None;
    private static readonly byte[] Jpeg = [0xFF, 0xD8, 0xFF, 0xE0, 1, 2, 3, 4];

    private static UploadedFile Photo() => new(new MemoryStream(Jpeg), Jpeg.Length);

    private static DeadlineSweeper Sweeper(MatchingTestContext context) =>
        new(context.RequestRepository, context.Listings, context.Jobs, context.Payments, context.Notifier, context.UnitOfWork, context.Clock);

    private static async Task<(MatchingTestContext Context, Guid JobId)> MatchedAsync()
    {
        var context = new MatchingTestContext();
        var listing = context.Publish();
        var request = await context.RequestAsync(listing);
        var job = await context.ApproveAsync(listing, request.Id);
        return (context, job.Id);
    }

    [Fact]
    public async Task UnansweredRequest_IsDropped_AndTheDriverIsTold()
    {
        var context = new MatchingTestContext();
        var listing = context.Publish();
        var mine = await context.RequestAsync(listing);
        var request = context.RequestOf(mine.Id);
        context.Clock.UtcNow = request.ExpiresAt.AddMinutes(1);

        var result = await Sweeper(context).SweepAsync(None);

        Assert.Equal(new SweepResult(1, 0), result);
        Assert.Equal(JobRequestStatus.Expired, request.Status);
        var alert = context.Notifications.Items.Single(n => n.UserId == context.Driver.Id);
        Assert.Equal("Talebin yanıtlanmadı", alert.Title);
        Assert.Equal(listing.Id, alert.ListingId);
    }

    [Fact]
    public async Task UnansweredOffer_IsDropped_AndTheShipperIsTold()
    {
        var context = new MatchingTestContext();
        var listing = context.Publish();
        var offer = await context.Offers.SendOfferAsync(context.Shipper.Id, listing.Id, context.Driver.Id, None);
        var request = context.RequestOf(offer.RequestId!.Value);
        context.Clock.UtcNow = request.ExpiresAt.AddMinutes(1);

        await Sweeper(context).SweepAsync(None);

        Assert.Equal(JobRequestStatus.Expired, request.Status);
        Assert.Contains(context.Notifications.Items, n => n.UserId == context.Shipper.Id && n.Title == "Teklifin süresi doldu");
    }

    [Fact]
    public async Task DeliveryWithoutAnswer_IsConfirmedAfter48Hours_WithoutAnyoneOpeningIt()
    {
        var (context, jobId) = await MatchedAsync();
        await context.Deliveries.MarkLoadedAsync(context.Driver.Id, jobId, Photo(), None);
        await context.Deliveries.StartTransitAsync(context.Driver.Id, jobId, None);
        await context.Deliveries.MarkDeliveredAsync(context.Driver.Id, jobId, Photo(), None);
        var job = context.Jobs.Items.Single();

        context.Clock.Advance(Deadlines.DeliveryAutoConfirm - TimeSpan.FromMinutes(1));
        var early = await Sweeper(context).SweepAsync(None);
        context.Clock.Advance(TimeSpan.FromMinutes(2));
        var due = await Sweeper(context).SweepAsync(None);
        var again = await Sweeper(context).SweepAsync(None);

        Assert.Equal(new SweepResult(0, 0), early);
        Assert.Equal(new SweepResult(0, 1), due);
        Assert.Equal(new SweepResult(0, 0), again);
        Assert.Equal(JobStatus.Completed, job.Status);
        Assert.Single(context.Payments.Releases);
        Assert.Contains(NotificationKind.PaymentReleased, context.Notifications.KindsFor(context.Driver.Id));
    }

    [Fact]
    public async Task ArrivalAtPickup_IsReportedOnce_BeforeLoading()
    {
        var (context, jobId) = await MatchedAsync();

        var view = await context.Deliveries.ArriveAtPickupAsync(context.Driver.Id, jobId, None);
        var twice = await Assert.ThrowsAsync<AppException>(() => context.Deliveries.ArriveAtPickupAsync(context.Driver.Id, jobId, None));
        var byShipper = await Assert.ThrowsAsync<AppException>(() => context.Deliveries.ArriveAtPickupAsync(context.Shipper.Id, jobId, None));

        Assert.Equal(context.Clock.UtcNow, view.ArrivedAtPickupAt);
        Assert.Equal(DeliveryService.ArrivedNote, view.Events[^1].Note);
        Assert.Equal(JobStatus.Matched, view.Events[^1].Status);
        Assert.Equal(AppErrorCode.Conflict, twice.Code);
        Assert.Equal(AppErrorCode.Forbidden, byShipper.Code);
        Assert.Contains(context.Notifications.Items, n => n.UserId == context.Shipper.Id && n.Title == "Şoför yükleme noktasında");
    }

    [Fact]
    public async Task Delay_IsReportedWithAnEta_AndTheShipperIsTold()
    {
        var (context, jobId) = await MatchedAsync();
        var eta = context.Clock.UtcNow.AddHours(3);

        var view = await context.Deliveries.ReportDelayAsync(context.Driver.Id, jobId, new DelayInput(eta, "  Gümrük kuyruğu uzun.  "), None);

        Assert.Equal(eta, view.EstimatedArrivalAt);
        Assert.Equal("Gümrük kuyruğu uzun.", view.DelayReason);
        Assert.Contains("Gümrük kuyruğu uzun.", view.Events[^1].Note, StringComparison.Ordinal);
        var alert = context.Notifications.Items.Last(n => n.UserId == context.Shipper.Id);
        Assert.Equal("Gecikme bildirildi", alert.Title);
        Assert.DoesNotContain("Gümrük", alert.Body, StringComparison.Ordinal);
    }

    /// <summary>
    /// TC-69 (UC-12 4a): bağlantısız kaydedilen adımlar bağlantı gelince cihazdaki zamanlarıyla geçmişe yazılır ve
    /// "çevrimdışı kaydedildi" notu alır; 48 saatlik onay süresi ise sunucunun teslimi aldığı andan sayılır.
    /// </summary>
    [Fact]
    public async Task OfflineSteps_KeepTheirDeviceTime_ButDeadlinesCountFromArrival()
    {
        var (context, jobId) = await MatchedAsync();
        var start = context.Clock.UtcNow;
        context.Clock.Advance(TimeSpan.FromHours(3));
        var sentAt = context.Clock.UtcNow;

        await context.Deliveries.ArriveAtPickupAsync(context.Driver.Id, jobId, start.AddMinutes(20), None);
        await context.Deliveries.MarkLoadedAsync(context.Driver.Id, jobId, Photo(), start.AddMinutes(50), None);
        await context.Deliveries.StartTransitAsync(context.Driver.Id, jobId, start.AddHours(1), None);
        var view = await context.Deliveries.MarkDeliveredAsync(context.Driver.Id, jobId, Photo(), start.AddHours(2), None);

        Assert.Equal(
            [start.AddMinutes(20), start.AddMinutes(50), start.AddHours(1), start.AddHours(2)],
            view.Events.Skip(view.Events.Count - 4).Select(e => e.At));
        Assert.Equal(start.AddMinutes(20), view.ArrivedAtPickupAt);
        Assert.All(view.Events.Where(e => e.Status != JobStatus.Matched), e => Assert.Contains("Çevrimdışı kaydedildi", e.Note, StringComparison.Ordinal));
        Assert.Equal(sentAt + Deadlines.DeliveryAutoConfirm, view.AutoConfirmAt);
    }

    /// <summary>
    /// Sınır değer (UC-12 4a): cihaz saati 5 dk'ya kadar ileride ise "şimdi" sayılır, 5 dk + 1 sn reddedilir;
    /// 24 saatten eski ya da son kayıttan önceki zaman reddedilir; reddedilen adım işi değiştirmez.
    /// </summary>
    [Fact]
    public async Task OfflineStepTimes_AreBounded()
    {
        var (context, jobId) = await MatchedAsync();
        var matchedAt = context.Clock.UtcNow;
        context.Clock.Advance(TimeSpan.FromHours(1));
        var now = context.Clock.UtcNow;
        Task<JobView> Load(DateTimeOffset at) => context.Deliveries.MarkLoadedAsync(context.Driver.Id, jobId, Photo(), at, None);

        foreach (var at in new[] { now + DeliveryService.ClockSkew + TimeSpan.FromSeconds(1), now - DeliveryService.MaxOfflineAge - TimeSpan.FromSeconds(1), matchedAt.AddSeconds(-1) })
        {
            var error = await Assert.ThrowsAsync<AppException>(() => Load(at));
            Assert.Equal(AppErrorCode.Validation, error.Code);
        }

        Assert.Equal(JobStatus.Matched, context.Jobs.Items.Single().Status);
        var view = await Load(now + DeliveryService.ClockSkew);
        Assert.Equal(now, view.Events[^1].At);
        Assert.Null(view.Events[^1].Note);
    }

    /// <summary>Sınır değer: tahmini varış şimdi ya da geçmiş, 7 gün + 1 dk; neden 4 karakter, 301 karakter.</summary>
    [Fact]
    public async Task Delay_RejectsImpossibleEtas_AndShortReasons_AndIsClosedAfterDelivery()
    {
        var (context, jobId) = await MatchedAsync();
        var now = context.Clock.UtcNow;
        Task<JobView> Report(DateTimeOffset eta, string reason) =>
            context.Deliveries.ReportDelayAsync(context.Driver.Id, jobId, new DelayInput(eta, reason), None);

        foreach (var (eta, reason) in new[]
        {
            (now, "Trafik yoğun."),
            (now.AddDays(7).AddMinutes(1), "Trafik yoğun."),
            (now.AddHours(1), "Kaza"),
            (now.AddHours(1), new string('a', Job.MaxDelayReasonLength + 1)),
        })
        {
            var error = await Assert.ThrowsAsync<AppException>(() => Report(eta, reason));
            Assert.Equal(AppErrorCode.Validation, error.Code);
        }

        await Report(now.AddDays(7), "Arıza");
        await context.Deliveries.MarkLoadedAsync(context.Driver.Id, jobId, Photo(), None);
        await context.Deliveries.StartTransitAsync(context.Driver.Id, jobId, None);
        await context.Deliveries.MarkDeliveredAsync(context.Driver.Id, jobId, Photo(), None);
        var closed = await Assert.ThrowsAsync<AppException>(() => Report(now.AddHours(1), "Trafik yoğun."));
        Assert.Equal(AppErrorCode.Conflict, closed.Code);
    }
}
