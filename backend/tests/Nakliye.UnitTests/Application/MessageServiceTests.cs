using Nakliye.Application.Abstractions;
using Nakliye.Application.Common;
using Nakliye.Application.Messaging;
using Nakliye.Application.Onboarding;
using Nakliye.Domain.Jobs;

namespace Nakliye.UnitTests.Application;

internal sealed class FakeMessageRepository : IMessageRepository
{
    public List<Message> Items { get; } = [];

    public void Add(Message message) => Items.Add(message);

    public Task<IReadOnlyList<Message>> ListForJobAsync(Guid jobId, CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<Message>>(Items.Where(m => m.JobId == jobId).OrderBy(m => m.SentAt).ToList());
}

/// <summary>UC-13: yazışma, okundu bilgisi (adım 5), salt okunur (1a), ödeme uyarısı (3a); FR-19, R2.</summary>
public sealed class MessageServiceTests
{
    private static readonly byte[] Jpeg = [0xFF, 0xD8, 0xFF, 0xE0, 1, 2, 3, 4];
    private static readonly byte[] Pdf = "%PDF-1.7 belge"u8.ToArray();

    private sealed class Context
    {
        public MatchingTestContext Matching { get; } = new();

        public FakeMessageRepository Messages { get; } = new();

        public MessageService Service => new(Matching.Jobs, Messages, Matching.Storage, Matching.Notifier, Matching.UnitOfWork, Matching.Clock);

        public Guid Driver => Matching.Driver.Id;

        public Guid Shipper => Matching.Shipper.Id;

        public async Task<Guid> MatchedJobAsync()
        {
            var listing = Matching.Publish();
            var request = await Matching.RequestAsync(listing);
            return (await Matching.ApproveAsync(listing, request.Id)).Id;
        }

        public Task<SentMessageView> SendAsync(Guid sender, Guid jobId, string text, byte[]? photo = null) =>
            Service.SendAsync(sender, jobId, text, photo is null ? null : new UploadedFile(new MemoryStream(photo), photo.Length), CancellationToken.None);
    }

    [Fact]
    public async Task Message_IsReadWhenTheOtherSideOpensTheConversation()
    {
        var context = new Context();
        var jobId = await context.MatchedJobAsync();
        await context.SendAsync(context.Driver, jobId, "Yarın 08:00'de rampadayım.");
        context.Matching.Clock.Advance(TimeSpan.FromMinutes(5));

        var ownView = await context.Service.GetAsync(context.Driver, jobId, CancellationToken.None);
        var shipperView = await context.Service.GetAsync(context.Shipper, jobId, CancellationToken.None);
        var driverAfter = await context.Service.GetAsync(context.Driver, jobId, CancellationToken.None);

        Assert.Null(Assert.Single(ownView.Messages).ReadAt);
        var seen = Assert.Single(shipperView.Messages);
        Assert.False(seen.Mine);
        Assert.Equal("driver", seen.Sender);
        Assert.Equal(context.Matching.Clock.UtcNow, Assert.Single(driverAfter.Messages).ReadAt);
        Assert.True(driverAfter.Messages[0].Mine);
        Assert.False(driverAfter.ReadOnly);
    }

    /// <summary>3a: IBAN ya da platform dışı ödeme izi gönderimi engellemez, uyarı döner.</summary>
    [Theory]
    [InlineData("IBAN'ım TR33 0006 1005 1978 6457 8413 26", true)]
    [InlineData("Ödemeyi elden yaparız", true)]
    [InlineData("Yarın 08:00'de yükleriz", false)]
    public async Task PaymentDetails_TriggerAWarning(string text, bool warned)
    {
        var context = new Context();
        var jobId = await context.MatchedJobAsync();

        var sent = await context.SendAsync(context.Shipper, jobId, text);

        Assert.Equal(warned, sent.PaymentWarning);
        Assert.Single(context.Messages.Items);
    }

    /// <summary>R2: işin tarafı olmayan yazışmayı göremez, mesaj gönderemez.</summary>
    [Fact]
    public async Task Stranger_CannotReadOrWrite()
    {
        var context = new Context();
        var jobId = await context.MatchedJobAsync();
        var stranger = context.Matching.AddDriver("+905321119999", "Ali Kaya");

        var read = await Assert.ThrowsAsync<AppException>(() => context.Service.GetAsync(stranger.Id, jobId, CancellationToken.None));
        var write = await Assert.ThrowsAsync<AppException>(() => context.SendAsync(stranger.Id, jobId, "Merhaba"));

        Assert.Equal(AppErrorCode.NotFound, read.Code);
        Assert.Equal(AppErrorCode.NotFound, write.Code);
        Assert.Empty(context.Messages.Items);
    }

    /// <summary>1a ve sınır değer: iş tamamlanalı 30 gün olana kadar yazılır; 30 gün + 1 dk'da salt okunur.</summary>
    [Fact]
    public async Task Conversation_BecomesReadOnly30DaysAfterCompletion()
    {
        var context = new Context();
        var jobId = await context.MatchedJobAsync();
        var job = context.Matching.Jobs.Items.Single();
        job.MarkLoaded(TestData.Now);
        job.StartTransit(TestData.Now);
        job.MarkDelivered(TestData.Now);
        job.ConfirmDelivery(TestData.Now);

        context.Matching.Clock.UtcNow = TestData.Now.AddDays(30);
        await context.SendAsync(context.Driver, jobId, "Teşekkürler, kolay gelsin.");
        context.Matching.Clock.Advance(TimeSpan.FromMinutes(1));
        var late = await Assert.ThrowsAsync<AppException>(() => context.SendAsync(context.Shipper, jobId, "Size de."));
        var view = await context.Service.GetAsync(context.Shipper, jobId, CancellationToken.None);

        Assert.Equal(AppErrorCode.Conflict, late.Code);
        Assert.True(view.ReadOnly);
        Assert.Single(view.Messages);
    }

    [Fact]
    public async Task CancelledJob_IsReadOnly()
    {
        var context = new Context();
        var jobId = await context.MatchedJobAsync();
        context.Matching.Jobs.Items.Single().Cancel(TestData.Now);

        var error = await Assert.ThrowsAsync<AppException>(() => context.SendAsync(context.Driver, jobId, "Neden iptal?"));

        Assert.Equal(AppErrorCode.Conflict, error.Code);
    }

    [Theory]
    [InlineData("   ")]
    [InlineData(null)]
    public async Task EmptyMessage_IsRefused(string? text)
    {
        var context = new Context();
        var jobId = await context.MatchedJobAsync();

        var error = await Assert.ThrowsAsync<AppException>(() => context.SendAsync(context.Driver, jobId, text!));

        Assert.Equal(AppErrorCode.Validation, error.Code);
    }

    /// <summary>Sınır değer: 2000 karakter gider, 2001 gitmez.</summary>
    [Fact]
    public async Task MessageLimit_Is2000Characters()
    {
        var context = new Context();
        var jobId = await context.MatchedJobAsync();

        await context.SendAsync(context.Driver, jobId, new string('a', Message.MaxLength));
        var error = await Assert.ThrowsAsync<AppException>(() => context.SendAsync(context.Driver, jobId, new string('a', Message.MaxLength + 1)));

        Assert.Equal(AppErrorCode.Validation, error.Code);
        Assert.Single(context.Messages.Items);
    }

    [Fact]
    public async Task Photo_IsStoredForTheTwoSides_AndOnlyImagesAreAccepted()
    {
        var context = new Context();
        var jobId = await context.MatchedJobAsync();

        var sent = await context.SendAsync(context.Driver, jobId, "Yük böyle bağlandı.", Jpeg);
        var photo = await context.Service.ReadPhotoAsync(context.Shipper, jobId, sent.Message.Id, CancellationToken.None);
        var pdf = await Assert.ThrowsAsync<AppException>(() => context.SendAsync(context.Driver, jobId, "Belge", Pdf));

        Assert.True(sent.Message.HasPhoto);
        Assert.Equal(Jpeg, photo.Content);
        Assert.Equal(AppErrorCode.Validation, pdf.Code);
        Assert.Single(context.Messages.Items);
    }

    /// <summary>UC-14 adım 5: yönetici yalnızca itirazdaki işin yazışmasını ve fotoğraflarını görür; okundu bilgisi değişmez.</summary>
    [Fact]
    public async Task Admin_SeesTheConversation_OnlyForDisputedJobs()
    {
        var context = new Context();
        var jobId = await context.MatchedJobAsync();
        var withPhoto = await context.SendAsync(context.Driver, jobId, "Paletler sağlam yüklendi.", Jpeg);

        var before = await Assert.ThrowsAsync<AppException>(() => context.Service.GetForDisputeAsync(jobId, CancellationToken.None));
        var photoBefore = await Assert.ThrowsAsync<AppException>(() => context.Service.ReadPhotoForDisputeAsync(jobId, withPhoto.Message.Id, CancellationToken.None));
        var job = context.Matching.Jobs.Items.Single();
        job.MarkLoaded(TestData.Now);
        job.StartTransit(TestData.Now);
        job.MarkDelivered(TestData.Now);
        context.Matching.Jobs.AddDispute(Dispute.Open(job, context.Shipper, DisputeReason.MissingOrDamaged, "İki palet hasarlı.", TestData.Now));
        var view = await context.Service.GetForDisputeAsync(jobId, CancellationToken.None);

        var photo = await context.Service.ReadPhotoForDisputeAsync(jobId, withPhoto.Message.Id, CancellationToken.None);
        var noSuchPhoto = await Assert.ThrowsAsync<AppException>(() => context.Service.ReadPhotoForDisputeAsync(jobId, Guid.NewGuid(), CancellationToken.None));

        Assert.Equal(AppErrorCode.NotFound, before.Code);
        Assert.Equal(AppErrorCode.NotFound, photoBefore.Code);
        Assert.Equal(Jpeg, photo.Content);
        Assert.Equal(AppErrorCode.NotFound, noSuchPhoto.Code);
        var message = Assert.Single(view.Messages);
        Assert.Equal("driver", message.Sender);
        Assert.Null(message.ReadAt);
        Assert.True(view.ReadOnly);
    }
}
