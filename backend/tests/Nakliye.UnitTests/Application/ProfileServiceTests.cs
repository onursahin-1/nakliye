using Nakliye.Application.Common;
using Nakliye.Application.Profiles;
using Nakliye.Domain.Freight;
using Nakliye.Domain.Users;

namespace Nakliye.UnitTests.Application;

/// <summary>UC-15: profil, rozetler, üyelik, tamamlanan iş, puanlar; iletişim bilgisi yok (NFR-03).</summary>
public sealed class ProfileServiceTests
{
    private static readonly DocumentType[] DriverBadges = [DocumentType.DriverLicense, DocumentType.Src];

    private sealed class Context
    {
        public Context()
        {
            Service = new ProfileService(Ratings.Users, Documents, Vehicles, Ratings.Jobs, Ratings.Service, Ratings.Clock);
        }

        public RatingTestContext Ratings { get; } = new();

        public FakeDocumentRepository Documents { get; } = new();

        public FakeVehicleRepository Vehicles { get; } = new();

        public ProfileService Service { get; }

        public void Approve(User user, DocumentType type, DateOnly? validUntil)
        {
            // Ehliyet ön ve arka yüz ister; diğerleri tek sayfa.
            StoredFile[] files = type == DocumentType.DriverLicense
                ? [new StoredFile("on", "image/jpeg", 10), new StoredFile("arka", "image/jpeg", 10)]
                : [new StoredFile("k", "image/jpeg", 10)];
            var document = Document.Upload(user, type, validUntil, files, TestData.Now);
            document.Approve(Guid.NewGuid(), TestData.Now);
            Documents.Add(document);
        }
    }

    [Fact]
    public async Task DriverProfile_ShowsBadges_Vehicle_Jobs_AndRatings()
    {
        var context = new Context();
        var driver = context.Ratings.Driver;
        context.Approve(driver, DocumentType.Src, null);
        context.Approve(driver, DocumentType.DriverLicense, DateOnly.FromDateTime(TestData.Now.AddYears(1).DateTime));
        context.Vehicles.Add(Vehicle.Register(driver.Id, "16 MK 482", TrailerType.Curtainsider, 26m));
        var job = context.Ratings.Completed();
        await context.Ratings.Service.GiveAsync(context.Ratings.Shipper.Id, job.Id, RatingTestContext.Input(4, "Zamanında geldi."), CancellationToken.None);

        var profile = await context.Service.GetAsync(context.Ratings.Shipper.Id, driver.Id, CancellationToken.None);

        Assert.Equal("Mehmet Demir", profile.DisplayName);
        Assert.Equal(UserRole.Driver, profile.Role);
        Assert.Equal(TestData.Now, profile.MemberSince);
        Assert.Equal(1, profile.CompletedJobs);
        Assert.Equal(DriverBadges, profile.VerifiedDocuments);
        Assert.False(profile.IsNewMember);
        Assert.Equal(TrailerType.Curtainsider, profile.Trailer);
        Assert.Equal(26m, profile.CapacityTons);
        Assert.Equal(4.0, profile.Ratings.Average);
        Assert.Equal("Zamanında geldi.", Assert.Single(profile.Ratings.Comments).Comment);
    }

    /// <summary>3a: puanı olmayan "Yeni üye"; süresi geçmiş belge rozet sayılmaz.</summary>
    [Fact]
    public async Task NewMember_WithAnExpiredDocument_HasNoBadgeForIt()
    {
        var context = new Context();
        var driver = context.Ratings.Driver;
        context.Approve(driver, DocumentType.Adr, DateOnly.FromDateTime(TestData.Now.AddDays(10).DateTime));
        context.Ratings.Clock.Advance(TimeSpan.FromDays(11));

        var profile = await context.Service.GetAsync(context.Ratings.Shipper.Id, driver.Id, CancellationToken.None);

        Assert.True(profile.IsNewMember);
        Assert.Empty(profile.VerifiedDocuments);
        Assert.Equal(0, profile.CompletedJobs);
        Assert.Null(profile.Ratings.Average);
    }

    [Fact]
    public async Task ShipperProfile_UsesTheCompanyName_AndHasNoVehicle()
    {
        var context = new Context();
        context.Approve(context.Ratings.Shipper, DocumentType.TaxCertificate, null);

        var profile = await context.Service.GetAsync(context.Ratings.Driver.Id, context.Ratings.Shipper.Id, CancellationToken.None);

        Assert.Equal("Kuzey Lojistik Ltd. Şti.", profile.DisplayName);
        Assert.Equal([DocumentType.TaxCertificate], profile.VerifiedDocuments);
        Assert.Null(profile.Trailer);
    }

    /// <summary>NFR-03: profil sözleşmesinde telefon ya da plaka alanı yok.</summary>
    [Fact]
    public void ProfileContract_HasNoContactFields()
    {
        var names = typeof(ProfileView).GetProperties().Select(p => p.Name).ToList();

        Assert.DoesNotContain("Phone", names);
        Assert.DoesNotContain("Plate", names);
    }

    /// <summary>Ön koşul: profilleri yalnızca aktif hesap görür; yönetici profili ve olmayan kullanıcı 404.</summary>
    [Fact]
    public async Task OnlyActiveAccounts_SeeProfiles()
    {
        var context = new Context();
        var pending = User.Register("+905321119999", UserRole.Driver, TestData.Now);
        var admin = User.CreateAdmin("+905550000000", TestData.Now);
        context.Ratings.Users.Add(pending);
        context.Ratings.Users.Add(admin);

        var byPending = await Assert.ThrowsAsync<AppException>(() => context.Service.GetAsync(pending.Id, context.Ratings.Driver.Id, CancellationToken.None));
        var adminProfile = await Assert.ThrowsAsync<AppException>(() => context.Service.GetAsync(context.Ratings.Driver.Id, admin.Id, CancellationToken.None));
        var missing = await Assert.ThrowsAsync<AppException>(() => context.Service.GetAsync(context.Ratings.Driver.Id, Guid.NewGuid(), CancellationToken.None));

        Assert.Equal(AppErrorCode.Forbidden, byPending.Code);
        Assert.Equal(AppErrorCode.NotFound, adminProfile.Code);
        Assert.Equal(AppErrorCode.NotFound, missing.Code);
    }
}
