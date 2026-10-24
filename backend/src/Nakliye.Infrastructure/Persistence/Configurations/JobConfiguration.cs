using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Nakliye.Domain.Jobs;

namespace Nakliye.Infrastructure.Persistence.Configurations;

internal sealed class JobConfiguration : IEntityTypeConfiguration<Job>
{
    public void Configure(EntityTypeBuilder<Job> builder)
    {
        builder.ToTable("jobs");
        builder.HasKey(job => job.Id);

        builder.Property(job => job.Id).HasColumnName("id").ValueGeneratedNever();
        builder.Property(job => job.ListingId).HasColumnName("listing_id");
        builder.Property(job => job.DriverId).HasColumnName("driver_id");
        builder.Property(job => job.ShipperId).HasColumnName("shipper_id");
        builder.Property(job => job.Freight).HasColumnName("freight").HasPrecision(12, 2);
        builder.Property(job => job.PlatformFee).HasColumnName("platform_fee").HasPrecision(12, 2);
        builder.Property(job => job.Status).HasColumnName("status").HasConversion<string>().HasMaxLength(20);
        builder.Property(job => job.StatusChangedAt).HasColumnName("status_changed_at");
        builder.Ignore(job => job.DriverPayout);

        // Aynı ilan için iki eşleşme oluşamaz (UC-04, alternatif akış 5a; NFR-04).
        builder.HasIndex(job => job.ListingId).IsUnique();
        builder.HasIndex(job => job.DriverId);
        builder.HasIndex(job => job.ShipperId);
    }
}
