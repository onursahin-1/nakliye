using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Nakliye.Domain.Jobs;
using Nakliye.Domain.Listings;
using Nakliye.Domain.Users;

namespace Nakliye.Infrastructure.Persistence.Configurations;

internal sealed class JobConfiguration : IEntityTypeConfiguration<Job>
{
    public void Configure(EntityTypeBuilder<Job> builder)
    {
        builder.ToTable("jobs", table =>
        {
            table.HasCheckConstraint("ck_jobs_freight", "freight > 0");
            table.HasCheckConstraint("ck_jobs_platform_fee", "platform_fee >= 0 AND platform_fee <= freight");
        });
        builder.HasKey(job => job.Id);

        builder.Property(job => job.Id).HasColumnName("id").ValueGeneratedNever();
        builder.Property(job => job.ListingId).HasColumnName("listing_id");
        builder.Property(job => job.DriverId).HasColumnName("driver_id");
        builder.Property(job => job.ShipperId).HasColumnName("shipper_id");
        builder.Property(job => job.Freight).HasColumnName("freight").HasPrecision(12, 2);
        builder.Property(job => job.PlatformFee).HasColumnName("platform_fee").HasPrecision(12, 2);
        builder.Property(job => job.Status).HasColumnName("status").HasConversion<string>().HasMaxLength(20);
        builder.Property(job => job.StatusChangedAt).HasColumnName("status_changed_at");
        builder.Property(job => job.DelayReason).HasMaxLength(Job.MaxDelayReasonLength);
        // İyimser kilit (PostgreSQL xmin): aynı işi aynı anda değiştiren iki istekten (ör. teslim onayı ile itiraz,
        // iki yöneticinin kararı) yalnızca ilki kaydedilir; ikincisi çakışma alır (NFR-04).
        builder.Property<uint>("Version").HasColumnName("xmin").HasColumnType("xid").IsRowVersion();
        builder.Ignore(job => job.DriverPayout);
        builder.Ignore(job => job.IsBeforeDelivery);

        // Aynı ilan için iki eşleşme oluşamaz (UC-04, alternatif akış 5a; NFR-04).
        builder.HasIndex(job => job.ListingId).IsUnique();
        builder.HasIndex(job => job.DriverId);
        builder.HasIndex(job => job.ShipperId);

        builder.HasOne<Listing>().WithOne().HasForeignKey<Job>(job => job.ListingId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<User>().WithMany().HasForeignKey(job => job.DriverId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<User>().WithMany().HasForeignKey(job => job.ShipperId).OnDelete(DeleteBehavior.Restrict);
    }
}
