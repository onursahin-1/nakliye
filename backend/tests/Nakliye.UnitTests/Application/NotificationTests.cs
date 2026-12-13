using Nakliye.Application.Common;
using Nakliye.Application.Delivery;
using Nakliye.Application.Disputes;
using Nakliye.Application.Listings;
using Nakliye.Application.Matching;
using Nakliye.Application.Messaging;
using Nakliye.Application.Notifications;
using Nakliye.Application.Onboarding;
using Nakliye.Domain.Common;
using Nakliye.Domain.Freight;
using Nakliye.Domain.Jobs;
using Nakliye.Domain.Notifications;
using Nakliye.Domain.Users;

namespace Nakliye.UnitTests.Application;

/// <summary>FR-16: iş olaylarında doğru kişiye doğru bildirim (TC-51 – TC-55).</summary>
public sealed class NotificationTests
{
    private static readonly CancellationToken None = CancellationToken.None;
    private static readonly byte[] Jpeg = [0xFF, 0xD8, 0xFF, 0xE0, 1, 2, 3, 4];
    private static readonly string[] Steps = ["Yük yüklendi", "Şoför yola çıktı", "Yük teslim edildi"];

    private static UploadedFile Photo() => new(new MemoryStream(Jpeg), Jpeg.Length);

    private static ListingService ListingsOf(MatchingTestContext context) => new(
        context.Users,
        context.Listings,
        context.RequestRepository,
        new FakePlaceDirectory(),
        new FakeRouteDistance(),
        ListingTestContext.Pricing,
        new FittingDrivers(context.Users, context.Vehicles, context.Documents, context.Jobs),
        context.Notifier,
        context.UnitOfWork,
        context.Clock);

    private static async Task<(MatchingTestContext Context, Guid JobId)> DeliveredAsync()
    {
        var context = new MatchingTestContext();
        var listing = context.Publish();
        var request = await context.RequestAsync(listing);
        var job = await context.ApproveAsync(listing, request.Id);
        await context.Deliveries.MarkLoadedAsync(context.Driver.Id, job.Id, Photo(), None);
        await context.Deliveries.StartTransitAsync(context.Driver.Id, job.Id, None);
        await context.Deliveries.MarkDeliveredAsync(context.Driver.Id, job.Id, Photo(), None);
        return (context, job.Id);
    }

    /// <summary>TC-51 (UC-02 adım 9): yalnızca aracı ve tercihleri uyan aktif şoföre "yeni uygun yük".</summary>
    [Fact]
    public async Task NewListing_NotifiesOnlyFittingDrivers()
    {
        var context = new MatchingTestContext();
        var inactive = context.AddDriver("+905321110001", "Onaysız Şoför", active: false);
        var reefer = context.AddDriver("+905321110002", "Soğuk Zincir", withPreferences: false);
        context.Vehicles.Add(Vehicle.Register(reefer.Id, "34 SZ 001", TrailerType.Reefer, 24m));

        var result = await ListingsOf(context).CreateAsync(context.Shipper.Id, ListingTestContext.Input(), None);

        var alert = Assert.Single(context.Notifications.Items);
        Assert.Equal(context.Driver.Id, alert.UserId);
        Assert.Equal(NotificationKind.ListingMatch, alert.Kind);
        Assert.Equal(result.Listing.Id, alert.ListingId);
        Assert.Equal("Sana uygun yeni yük: Bursa → Ankara", alert.Title);
        Assert.Contains("18.500 TL", alert.Body, StringComparison.Ordinal);
        Assert.Empty(context.Notifications.KindsFor(inactive.Id));
        Assert.Empty(context.Notifications.KindsFor(reefer.Id));
    }

    /// <summary>
    /// TC-68 (UC-11 1a/2a): ilan, devam eden işin teslim noktasından ve teslimden sonra çıkıyorsa o işin şoförüne
    /// "dönüş yükü" bildirimi gider (dokununca o işin dönüş yükü listesi açılır); ona ayrıca "uygun yük" gitmez.
    /// İşi olmayan uygun şoför yine "uygun yük" alır. Teslimden 3 günden sonra yüklenecek ilan dönüş yükü sayılmaz.
    /// </summary>
    [Fact]
    public async Task ListingFromTheDeliveryPoint_IsAReturnLoad_ForTheDriverOnThatJob()
    {
        var context = new MatchingTestContext();
        var free = context.AddDriver("+905321110005", "Hasan Yıldız");
        var listing = context.Publish();
        var request = await context.RequestAsync(listing);
        var job = await context.ApproveAsync(listing, request.Id);
        context.Notifications.Items.Clear();
        var otherShipper = context.AddShipper("+905329990001", "Anadolu Gıda A.Ş.");
        var deliveryStart = listing.DeliveryFrom;
        CreateListingInput Back(TimeSpan after) => new(
            new StopInput(FakePlaceDirectory.Sincan.Id, "Sincan 2. OSB", null, deliveryStart + after, deliveryStart + after + TimeSpan.FromHours(4)),
            new StopInput(FakePlaceDirectory.Nilufer.Id, "Nilüfer OSB", null, deliveryStart + after + TimeSpan.FromDays(1), deliveryStart + after + TimeSpan.FromDays(1) + TimeSpan.FromHours(8)),
            new CargoInput(CargoType.DryFood, 18m, 33, TrailerType.Curtainsider, null),
            16_000m);

        var back = await ListingsOf(context).CreateAsync(otherShipper.Id, Back(TimeSpan.FromHours(6)), None);
        await ListingsOf(context).CreateAsync(otherShipper.Id, Back(TimeSpan.FromDays(4)), None);

        var mine = context.Notifications.Items.Where(n => n.UserId == context.Driver.Id).ToList();
        var alert = Assert.Single(mine, n => n.ListingId == back.Listing.Id);
        Assert.Equal(NotificationKind.ReturnLoadMatch, alert.Kind);
        Assert.Equal(job.Id, alert.JobId);
        Assert.Equal("Dönüş yükü: Ankara → Bursa", alert.Title);
        Assert.DoesNotContain(mine, n => n.Kind == NotificationKind.ReturnLoadMatch && n.ListingId != back.Listing.Id);
        Assert.Contains(context.Notifications.Items, n => n.UserId == free.Id && n.Kind == NotificationKind.ListingMatch && n.ListingId == back.Listing.Id);
    }

    /// <summary>TC-52 (UC-04): talep işverene; onay şoföre; aynı ilana talep eden diğer şoföre "başka şoförle eşleşti".</summary>
    [Fact]
    public async Task RequestAndApproval_NotifyTheRightParties()
    {
        var context = new MatchingTestContext();
        var other = context.AddDriver("+905321110003", "Hasan Yıldız");
        var listing = context.Publish();
        var mine = await context.RequestAsync(listing);
        await context.RequestAsync(listing, other);

        Assert.Equal([NotificationKind.RequestReceived, NotificationKind.RequestReceived], context.Notifications.KindsFor(context.Shipper.Id));

        var job = await context.ApproveAsync(listing, mine.Id);

        var matched = Assert.Single(context.Notifications.Items, n => n.UserId == context.Driver.Id);
        Assert.Equal(NotificationKind.Matched, matched.Kind);
        Assert.Equal(job.Id, matched.JobId);
        var closed = Assert.Single(context.Notifications.Items, n => n.UserId == other.Id);
        Assert.Equal(NotificationKind.RequestClosed, closed.Kind);
        Assert.Contains("başka bir şoförle eşleşti", closed.Body, StringComparison.Ordinal);
        Assert.Equal(2, context.Notifications.KindsFor(context.Shipper.Id).Count);
    }

    /// <summary>TC-53 (UC-10): teklif şoföre, ret ve kabul işverene.</summary>
    [Fact]
    public async Task Offers_NotifyDriver_ThenShipper()
    {
        var context = new MatchingTestContext();
        var other = context.AddDriver("+905321110004", "Hasan Yıldız");
        var listing = context.Publish();
        var declined = await context.Offers.SendOfferAsync(context.Shipper.Id, listing.Id, other.Id, None);
        var accepted = await context.Offers.SendOfferAsync(context.Shipper.Id, listing.Id, context.Driver.Id, None);

        Assert.Equal([NotificationKind.OfferReceived], context.Notifications.KindsFor(context.Driver.Id));
        await context.Matches.DeclineOfferAsync(other.Id, declined.RequestId!.Value, None);
        await context.Matches.AcceptOfferAsync(context.Driver.Id, accepted.RequestId!.Value, None);

        Assert.Equal([NotificationKind.OfferDeclined, NotificationKind.Matched], context.Notifications.KindsFor(context.Shipper.Id));
        Assert.Equal("Teklifin kabul edildi", context.Notifications.Items[^1].Title);
    }

    /// <summary>TC-54 (UC-05, UC-06): adımlar işverene; onayda ödeme şoföre, puanlama çağrısı iki tarafa.</summary>
    [Fact]
    public async Task DeliverySteps_ThenConfirmation_NotifyPaymentAndRating()
    {
        var (context, jobId) = await DeliveredAsync();
        var progress = context.Notifications.Items.Where(n => n.UserId == context.Shipper.Id && n.Kind == NotificationKind.JobProgress).ToList();
        Assert.Equal(Steps, progress.Select(n => n.Title));

        await context.Deliveries.ConfirmAsync(context.Shipper.Id, jobId, None);

        var driverKinds = context.Notifications.KindsFor(context.Driver.Id);
        Assert.Equal([NotificationKind.Matched, NotificationKind.PaymentReleased, NotificationKind.RatingDue], driverKinds);
        Assert.Contains(NotificationKind.RatingDue, context.Notifications.KindsFor(context.Shipper.Id));
        var paid = context.Notifications.Items.Single(n => n.Kind == NotificationKind.PaymentReleased);
        Assert.Contains("17.945 TL", paid.Body, StringComparison.Ordinal);
    }

    /// <summary>UC-05 4b: 48 saat sonra otomatik onayda da şoför ödeme bildirimi alır.</summary>
    [Fact]
    public async Task AutoConfirmation_AlsoNotifiesThePayment()
    {
        var (context, jobId) = await DeliveredAsync();
        context.Clock.Advance(Deadlines.DeliveryAutoConfirm + TimeSpan.FromMinutes(1));

        await context.JobQueries.GetAsync(context.Driver.Id, jobId, None);

        Assert.Contains(NotificationKind.PaymentReleased, context.Notifications.KindsFor(context.Driver.Id));
    }

    /// <summary>TC-55 (UC-14): itiraz karşı tarafa, yanıt açana, karar iki tarafa.</summary>
    [Fact]
    public async Task Dispute_NotifiesCounterparty_Opener_AndBothOnDecision()
    {
        var (context, jobId) = await DeliveredAsync();
        await context.Deliveries.DisputeAsync(context.Shipper.Id, jobId, new DisputeInput(DisputeReason.MissingOrDamaged, "İki palet hasarlı geldi."), None);
        await context.Disputes.RespondAsync(context.Driver.Id, jobId, "Yüklemede paletler sağlamdı.", null, None);
        await context.Disputes.DecideAsync(Guid.NewGuid(), jobId, new DisputeDecisionInput(DisputeDecision.PartialPayment, 10_000m, "Paletlerin ikisi hasarlı, kalan yük tam."), None);

        Assert.Contains(NotificationKind.DisputeOpened, context.Notifications.KindsFor(context.Driver.Id));
        Assert.Contains(NotificationKind.DisputeAnswered, context.Notifications.KindsFor(context.Shipper.Id));
        var decided = context.Notifications.Items.Where(n => n.Kind == NotificationKind.DisputeDecided).ToList();
        Assert.Equal(2, decided.Count);
        Assert.Contains("10.000 TL hesabına aktarıldı", decided.Single(n => n.UserId == context.Driver.Id).Body, StringComparison.Ordinal);
        Assert.Contains("7.945 TL sana iade edildi", decided.Single(n => n.UserId == context.Shipper.Id).Body, StringComparison.Ordinal);
    }

    /// <summary>UC-13: art arda mesajlar tek bildirim; yazışma açılınca okunur; sonraki mesaj yeni bildirim. İçerik bildirime girmez.</summary>
    [Fact]
    public async Task Messages_DoNotPileUp_AndAreClearedWhenRead()
    {
        var context = new MatchingTestContext();
        var listing = context.Publish();
        var request = await context.RequestAsync(listing);
        var job = await context.ApproveAsync(listing, request.Id);
        var messages = new MessageService(context.Jobs, new FakeMessageRepository(), context.Storage, context.Notifier, context.UnitOfWork, context.Clock);

        await messages.SendAsync(context.Driver.Id, job.Id, "IBAN TR00 0000 yazayım mı?", null, None);
        await messages.SendAsync(context.Driver.Id, job.Id, "Yükleme 9'da.", null, None);
        var alert = Assert.Single(context.Notifications.Items, n => n.Kind == NotificationKind.MessageReceived);
        Assert.Equal(context.Shipper.Id, alert.UserId);
        Assert.DoesNotContain("IBAN", alert.Body, StringComparison.Ordinal);

        await messages.GetAsync(context.Shipper.Id, job.Id, None);
        Assert.NotNull(alert.ReadAt);

        await messages.SendAsync(context.Driver.Id, job.Id, "Yola çıktım.", null, None);
        Assert.Equal(2, context.Notifications.Items.Count(n => n.Kind == NotificationKind.MessageReceived));
    }

    /// <summary>FR-17: ilan değişince ya da iptal edilince bekleyen talebi olan şoföre.</summary>
    [Fact]
    public async Task RevisedOrCancelledListing_NotifiesRequestingDrivers()
    {
        var context = new MatchingTestContext();
        var listing = context.Publish();
        await context.RequestAsync(listing);
        var service = ListingsOf(context);

        await service.CancelAsync(context.Shipper.Id, listing.Id, "Müşteri siparişi iptal etti.", None);

        var cancelled = context.Notifications.Items.Last(n => n.UserId == context.Driver.Id);
        Assert.Equal(NotificationKind.ListingCancelled, cancelled.Kind);
        Assert.Equal(listing.Id, cancelled.ListingId);
    }

    /// <summary>FR-17: ilan düzenlenince bekleyen talebi olan şoföre "ilan değişti" bildirimi.</summary>
    [Fact]
    public async Task RevisedListing_NotifiesRequestingDrivers()
    {
        var context = new MatchingTestContext();
        var listing = context.Publish();
        await context.RequestAsync(listing);
        var revision = new ReviseListingInput(
            listing.PickupFrom, listing.PickupTo, listing.DeliveryFrom, listing.DeliveryTo,
            ListingTestContext.Input().Cargo, listing.Freight + 1_000m);

        await ListingsOf(context).UpdateAsync(context.Shipper.Id, listing.Id, revision, None);

        var revised = context.Notifications.Items.Last(n => n.UserId == context.Driver.Id);
        Assert.Equal(NotificationKind.ListingRevised, revised.Kind);
        Assert.Equal(listing.Id, revised.ListingId);
    }

    /// <summary>UC-08 adım 5: başvuru sonucu başvuru sahibine.</summary>
    [Fact]
    public async Task AdminDecision_NotifiesTheApplicant()
    {
        var context = new AdminTestContext();
        var driver = context.SubmittedDriver("+905321111111", TimeSpan.Zero);
        DocumentDecision[] approve = [new(DocumentType.DriverLicense, true, null), new(DocumentType.Src, true, null)];

        await context.Service.DecideAsync(context.Admin.Id, driver.Id, approve, None);

        var alert = Assert.Single(context.Notifications.Items);
        Assert.Equal(driver.Id, alert.UserId);
        Assert.Equal("Hesabın onaylandı", alert.Title);
    }
}

/// <summary>Bildirim kutusu, cihaz kaydı ve gönderim kuyruğu.</summary>
public sealed class NotificationServiceTests
{
    private const string Token = "ExponentPushToken[abcdefghij0123456789]";
    private const string OtherToken = "ExponentPushToken[zyxwvutsrq9876543210]";
    private static readonly CancellationToken None = CancellationToken.None;

    private sealed class Context
    {
        public FakeClock Clock { get; } = new();

        public FakeNotificationRepository Notifications { get; } = new();

        public FakePushDeviceRepository Devices { get; } = new();

        public CapturingPushSender Sender { get; } = new();

        public CountingUnitOfWork UnitOfWork { get; } = new();

        public NotificationService Service => new(Notifications, Devices, UnitOfWork, Clock);

        public PushDispatcher Dispatcher => new(Notifications, Devices, Sender, UnitOfWork, Clock);

        public Notification Add(Guid userId, Guid? jobId = null)
        {
            var item = Notification.Create(userId, NotificationKind.Matched, "Talebin onaylandı", "Bursa → Ankara işi senin.", Clock.UtcNow, jobId);
            Notifications.Add(item);
            return item;
        }
    }

    [Fact]
    public async Task Inbox_ShowsNewestFirst_WithUnreadCount_AndOnlyOwnItems()
    {
        var context = new Context();
        var me = Guid.NewGuid();
        var first = context.Add(me);
        context.Clock.Advance(TimeSpan.FromMinutes(1));
        var second = context.Add(me);
        context.Add(Guid.NewGuid());

        await context.Service.MarkReadAsync(me, first.Id, None);
        var inbox = await context.Service.GetInboxAsync(me, None);

        Assert.Equal(1, inbox.Unread);
        Assert.Equal([second.Id, first.Id], inbox.Items.Select(i => i.Id));
    }

    /// <summary>R2: başkasının bildirimi okunamaz, var olduğu da söylenmez.</summary>
    [Fact]
    public async Task SomeoneElsesNotification_IsNotFound()
    {
        var context = new Context();
        var theirs = context.Add(Guid.NewGuid());

        var error = await Assert.ThrowsAsync<AppException>(() => context.Service.MarkReadAsync(Guid.NewGuid(), theirs.Id, None));

        Assert.Equal(AppErrorCode.NotFound, error.Code);
        Assert.Null(theirs.ReadAt);
    }

    [Fact]
    public async Task MarkAllRead_ClearsTheBadge()
    {
        var context = new Context();
        var me = Guid.NewGuid();
        context.Add(me);
        context.Add(me);

        await context.Service.MarkAllReadAsync(me, None);

        Assert.Equal(0, (await context.Service.GetInboxAsync(me, None)).Unread);
    }

    /// <summary>Aynı telefonda hesap değişince token yeni hesaba taşınır; eski hesabın bildirimi bu telefona gitmez.</summary>
    [Fact]
    public async Task RegisteringATokenOfAnotherAccount_MovesIt()
    {
        var context = new Context();
        var driver = Guid.NewGuid();
        var shipper = Guid.NewGuid();
        await context.Service.RegisterDeviceAsync(driver, new PushTokenInput(Token), None);
        await context.Service.RegisterDeviceAsync(driver, new PushTokenInput(Token), None);

        await context.Service.RegisterDeviceAsync(shipper, new PushTokenInput(" " + Token + " "), None);

        var device = Assert.Single(context.Devices.Items);
        Assert.Equal(shipper, device.UserId);
    }

    [Theory]
    [InlineData("")]
    [InlineData("abc")]
    [InlineData("ExponentPushToken[]")]
    [InlineData("https://evil.example/ExponentPushToken[abcdefghij0123]")]
    public async Task InvalidToken_IsRejected(string token)
    {
        var context = new Context();

        var error = await Assert.ThrowsAsync<AppException>(() => context.Service.RegisterDeviceAsync(Guid.NewGuid(), new PushTokenInput(token), None));

        Assert.Equal(AppErrorCode.Validation, error.Code);
        Assert.Empty(context.Devices.Items);
    }

    [Fact]
    public async Task Unregister_RemovesOnlyOwnDevice()
    {
        var context = new Context();
        var me = Guid.NewGuid();
        await context.Service.RegisterDeviceAsync(me, new PushTokenInput(Token), None);

        await context.Service.UnregisterDeviceAsync(Guid.NewGuid(), new PushTokenInput(Token), None);
        Assert.Single(context.Devices.Items);

        await context.Service.UnregisterDeviceAsync(me, new PushTokenInput(Token), None);
        Assert.Empty(context.Devices.Items);
    }

    /// <summary>Her bildirim kullanıcının tüm telefonlarına bir kez gider; uygulamanın ekranı açması için veriler eklenir.</summary>
    [Fact]
    public async Task Dispatch_SendsToEveryDeviceOnce_WithRoutingData()
    {
        var context = new Context();
        var me = Guid.NewGuid();
        var jobId = Guid.NewGuid();
        context.Devices.Add(PushDevice.Register(me, Token, context.Clock.UtcNow));
        context.Devices.Add(PushDevice.Register(me, OtherToken, context.Clock.UtcNow));
        var item = context.Add(me, jobId);
        context.Add(Guid.NewGuid());

        var processed = await context.Dispatcher.DispatchAsync(None);
        var again = await context.Dispatcher.DispatchAsync(None);

        Assert.Equal(2, processed);
        Assert.Equal(0, again);
        Assert.Equal([Token, OtherToken], context.Sender.Sent.Select(m => m.Token));
        var data = context.Sender.Sent[0].Data;
        Assert.Equal("matched", data["kind"]);
        Assert.Equal(jobId.ToString(), data["jobId"]);
        Assert.Equal(item.Id.ToString(), data["notificationId"]);
        Assert.All(context.Notifications.Items, n => Assert.NotNull(n.PushedAt));
    }

    /// <summary>Sağlayıcıya ulaşılamazsa bildirimler kuyrukta kalır; bir saatten eskisi artık telefona gönderilmez.</summary>
    [Fact]
    public async Task Dispatch_RetriesAfterFailure_ButDropsStaleItems()
    {
        var context = new Context();
        var me = Guid.NewGuid();
        context.Devices.Add(PushDevice.Register(me, Token, context.Clock.UtcNow));
        var item = context.Add(me);
        context.Sender.Fail = true;

        await Assert.ThrowsAsync<HttpRequestException>(() => context.Dispatcher.DispatchAsync(None));
        Assert.Null(item.PushedAt);

        context.Sender.Fail = false;
        context.Clock.Advance(PushDispatcher.MaxAge + TimeSpan.FromMinutes(1));
        await context.Dispatcher.DispatchAsync(None);

        Assert.Empty(context.Sender.Sent);
        Assert.NotNull(item.PushedAt);
    }

    /// <summary>Uygulaması silinmiş telefonun token'ı sağlayıcı "kayıtsız" deyince silinir.</summary>
    [Fact]
    public async Task Dispatch_ForgetsUnregisteredDevices()
    {
        var context = new Context();
        var me = Guid.NewGuid();
        context.Devices.Add(PushDevice.Register(me, Token, context.Clock.UtcNow));
        context.Devices.Add(PushDevice.Register(me, OtherToken, context.Clock.UtcNow));
        context.Sender.Unregistered.Add(OtherToken);
        context.Add(me);

        await context.Dispatcher.DispatchAsync(None);

        Assert.Equal(Token, Assert.Single(context.Devices.Items).Token);
    }

    [Fact]
    public void Notification_RequiresTitleAndBody_WithinLimits()
    {
        Assert.Throws<DomainException>(() => Notification.Create(Guid.NewGuid(), NotificationKind.Matched, " ", "metin", TestData.Now));
        Assert.Throws<DomainException>(() => Notification.Create(Guid.NewGuid(), NotificationKind.Matched, "başlık", new string('a', Notification.MaxBodyLength + 1), TestData.Now));
        Assert.Throws<DomainException>(() => Notification.Create(Guid.Empty, NotificationKind.Matched, "başlık", "metin", TestData.Now));
    }
}
