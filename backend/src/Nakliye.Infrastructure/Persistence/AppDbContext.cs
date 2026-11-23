using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata;
using Nakliye.Domain.Auth;
using Nakliye.Domain.Jobs;
using Nakliye.Domain.Listings;
using Nakliye.Domain.Notifications;
using Nakliye.Domain.Users;

namespace Nakliye.Infrastructure.Persistence;

public sealed partial class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    // Kimlik ve profil
    public DbSet<User> Users => Set<User>();

    public DbSet<DriverProfile> DriverProfiles => Set<DriverProfile>();

    public DbSet<Vehicle> Vehicles => Set<Vehicle>();

    public DbSet<Company> Companies => Set<Company>();

    public DbSet<Document> Documents => Set<Document>();

    public DbSet<DocumentReview> DocumentReviews => Set<DocumentReview>();

    public DbSet<AccountEvent> AccountEvents => Set<AccountEvent>();

    public DbSet<OtpChallenge> OtpChallenges => Set<OtpChallenge>();

    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();

    // Pazar
    public DbSet<Listing> Listings => Set<Listing>();

    public DbSet<JobRequest> JobRequests => Set<JobRequest>();

    // İş ve ödeme
    public DbSet<Job> Jobs => Set<Job>();

    public DbSet<JobStatusEvent> JobStatusEvents => Set<JobStatusEvent>();

    public DbSet<Payment> Payments => Set<Payment>();

    public DbSet<Rating> Ratings => Set<Rating>();

    public DbSet<Dispute> Disputes => Set<Dispute>();

    public DbSet<Message> Messages => Set<Message>();

    public DbSet<Notification> Notifications => Set<Notification>();

    public DbSet<PushDevice> PushDevices => Set<PushDevice>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        ArgumentNullException.ThrowIfNull(modelBuilder);

        // Yarıçap ve güzergah sorguları (FR-07) için PostGIS eklentisi.
        modelBuilder.HasPostgresExtension("postgis");

        // H19: Türkçe harf katlama için PostgreSQL'in yerleşik translate() fonksiyonu.
        modelBuilder.HasDbFunction(typeof(SqlText).GetMethod(nameof(SqlText.Translate))!).HasName("translate").IsBuiltIn();
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(AppDbContext).Assembly);
        UseSnakeCaseColumns(modelBuilder);
    }

    /// <summary>Açıkça ad verilmemiş tüm kolonları snake_case yapar (StatusChangedAt → status_changed_at).</summary>
    private static void UseSnakeCaseColumns(ModelBuilder modelBuilder)
    {
        foreach (var property in modelBuilder.Model.GetEntityTypes().SelectMany(entity => entity.GetProperties()))
        {
            if (property.FindAnnotation(RelationalAnnotationNames.ColumnName) is null)
            {
                property.SetColumnName(ToSnakeCase(property.Name));
            }
        }
    }

    internal static string ToSnakeCase(string name) =>
        WordBoundary().Replace(name, "$1_$2").ToLowerInvariant();

    [GeneratedRegex("([a-z0-9])([A-Z])")]
    private static partial Regex WordBoundary();
}
