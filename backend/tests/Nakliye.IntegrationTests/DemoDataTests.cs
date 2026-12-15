using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Nakliye.Application.Abstractions;
using Nakliye.Domain.Jobs;
using Nakliye.Domain.Listings;
using Nakliye.Domain.Users;
using Nakliye.Infrastructure.DemoData;
using Nakliye.Infrastructure.Persistence;

namespace Nakliye.IntegrationTests;

/// <summary>Elle test için örnek veri (docs/ornek-veri.md): yalnızca Development'ta yüklenir ve her ekran durumunu doldurur.</summary>
public sealed class DemoDataTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    [Fact]
    public async Task DemoData_LoadsOnlyInDevelopment_CoversEveryState_AndRunsOnce()
    {
        var enabled = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> { [DemoDataSeeding.EnabledKey] = "true" })
            .Build();

        // Bayrak açık olsa da test ortamında (Development değil) hiçbir şey yazılmaz.
        await DemoDataSeeding.RunAsync(factory.Services, enabled, factory.Services.GetRequiredService<IHostEnvironment>(), CancellationToken.None);
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            Assert.False(await db.Users.AnyAsync(user => user.Phone == DemoPhones.Marker));

            // ADMIN_PHONE ikinci demo yöneticisinin numarasıyla aynıysa hesap açılışta zaten oluşmuştur; seed onu yeniden açmamalı.
            db.Users.Add(User.CreateAdmin(DemoPhones.SecondAdmin, DateTimeOffset.UtcNow));
            await db.SaveChangesAsync();
        }

        using (var scope = factory.Services.CreateScope())
        {
            var result = await ActivatorUtilities.CreateInstance<DemoDataSeeder>(scope.ServiceProvider).SeedAsync(CancellationToken.None);
            Assert.True(result.Seeded);
        }

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            await AssertCoversEveryStateAsync(db);
            Assert.Equal(1, await db.Users.CountAsync(user => user.Phone == DemoPhones.SecondAdmin));
            await AssertFilesAreStoredAsync(db, scope.ServiceProvider.GetRequiredService<IFileStorage>());
        }

        using (var scope = factory.Services.CreateScope())
        {
            var again = await ActivatorUtilities.CreateInstance<DemoDataSeeder>(scope.ServiceProvider).SeedAsync(CancellationToken.None);
            Assert.False(again.Seeded);
        }
    }

    private static async Task AssertCoversEveryStateAsync(AppDbContext db)
    {
        var userStates = await db.Users.Select(user => user.Status).Distinct().ToListAsync();
        Assert.Equal(Enum.GetValues<UserStatus>().Order(), userStates.Order());

        var listingStates = await db.Listings.Select(listing => listing.Status).Distinct().ToListAsync();
        Assert.Equal(Enum.GetValues<ListingStatus>().Order(), listingStates.Order());

        var requestStates = await db.JobRequests.Select(request => request.Status).Distinct().ToListAsync();
        Assert.Equal(Enum.GetValues<JobRequestStatus>().Order(), requestStates.Order());

        // İptal edilmiş iş akışı uygulamada yok; geri kalan her iş durumu var.
        var jobStates = await db.Jobs.Select(job => job.Status).Distinct().ToListAsync();
        Assert.Equal(Enum.GetValues<JobStatus>().Where(status => status != JobStatus.Cancelled).Order(), jobStates.Order());

        var disputeStates = await db.Disputes.Select(dispute => dispute.Status).Distinct().ToListAsync();
        Assert.Equal(Enum.GetValues<DisputeStatus>().Order(), disputeStates.Order());
        var decisions = await db.Disputes.Where(dispute => dispute.Decision != null).Select(dispute => dispute.Decision!.Value).Distinct().ToListAsync();
        Assert.Equal(Enum.GetValues<DisputeDecision>().Order(), decisions.Order());

        var paymentTypes = await db.Payments.Select(payment => payment.Type).Distinct().ToListAsync();
        Assert.Equal(Enum.GetValues<PaymentType>().Order(), paymentTypes.Order());

        Assert.True(await db.Ratings.AnyAsync(rating => rating.IsCommentHidden));
        Assert.True(await db.Messages.AnyAsync(message => message.ReadAt == null));
        Assert.True(await db.Notifications.AnyAsync(notification => notification.ReadAt == null));
        Assert.False(await db.Notifications.AnyAsync(notification => notification.PushedAt == null));
        Assert.True(await db.Documents.AnyAsync(document => document.Status == DocumentStatus.Pending));
        Assert.True(await db.Documents.AnyAsync(document => document.Status == DocumentStatus.Rejected));
    }

    /// <summary>Belge ve iş fotoğrafları depoda gerçekten var ve PNG olarak okunuyor.</summary>
    private static async Task AssertFilesAreStoredAsync(AppDbContext db, IFileStorage storage)
    {
        var document = await db.Documents.Include(item => item.Files).FirstAsync();
        var photoKey = await db.JobStatusEvents.Where(item => item.PhotoKey != null).Select(item => item.PhotoKey!).FirstAsync();
        foreach (var key in document.Files.Select(file => file.FileKey).Append(photoKey))
        {
            var bytes = await storage.ReadAsync(key, CancellationToken.None);
            Assert.Equal([0x89, 0x50, 0x4E, 0x47], bytes[..4]);
        }
    }
}
