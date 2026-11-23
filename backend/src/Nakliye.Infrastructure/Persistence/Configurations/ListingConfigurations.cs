using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Nakliye.Domain.Listings;
using Nakliye.Domain.Users;

namespace Nakliye.Infrastructure.Persistence.Configurations;

internal sealed class ListingConfiguration : IEntityTypeConfiguration<Listing>
{
    private const string GeographyPoint = "geography (point, 4326)";

    public void Configure(EntityTypeBuilder<Listing> builder)
    {
        builder.ToTable("listings", table =>
        {
            table.HasCheckConstraint("ck_listings_freight", "freight > 0");
            table.HasCheckConstraint("ck_listings_weight", "weight_tons > 0 AND weight_tons <= 40");
            table.HasCheckConstraint("ck_listings_pickup_window", "pickup_from < pickup_to");
            table.HasCheckConstraint("ck_listings_delivery_window", "delivery_from < delivery_to");
        });
        builder.HasKey(listing => listing.Id);
        builder.Property(listing => listing.Id).ValueGeneratedNever();

        builder.Property(listing => listing.PickupProvince).HasMaxLength(40);
        builder.Property(listing => listing.PickupDistrict).HasMaxLength(60);
        builder.Property(listing => listing.PickupRegion).HasConversion<string>().HasMaxLength(30);
        builder.Property(listing => listing.DeliveryProvince).HasMaxLength(40);
        builder.Property(listing => listing.DeliveryDistrict).HasMaxLength(60);
        builder.Property(listing => listing.DeliveryRegion).HasConversion<string>().HasMaxLength(30);
        builder.Property(listing => listing.PickupAddress).HasMaxLength(300);
        builder.Property(listing => listing.DeliveryAddress).HasMaxLength(300);
        builder.Property(listing => listing.CancelReason).HasMaxLength(Listing.MaxCancelReasonLength);
        builder.Property(listing => listing.PickupPoint).HasColumnType(GeographyPoint);
        builder.Property(listing => listing.DeliveryPoint).HasColumnType(GeographyPoint);

        builder.Property(listing => listing.CargoType).HasConversion<string>().HasMaxLength(20);
        builder.Property(listing => listing.RequiredTrailer).HasConversion<string>().HasMaxLength(20);
        builder.Property(listing => listing.AdrClass).HasConversion<string>().HasMaxLength(20);
        builder.Property(listing => listing.Status).HasConversion<string>().HasMaxLength(20);
        builder.Property(listing => listing.WeightTons).HasPrecision(5, 2);
        builder.Property(listing => listing.Freight).HasPrecision(12, 2);
        builder.Property(listing => listing.DistanceKm).HasPrecision(7, 1);

        // Yarıçap araması (ST_DWithin) için uzamsal indeksler; NFR-01.
        builder.HasIndex(listing => listing.PickupPoint).HasMethod("gist");
        builder.HasIndex(listing => listing.DeliveryPoint).HasMethod("gist");
        builder.HasIndex(listing => new { listing.Status, listing.PickupFrom });
        builder.HasIndex(listing => new { listing.ShipperId, listing.CreatedAt });

        builder.HasOne<User>().WithMany().HasForeignKey(listing => listing.ShipperId).OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class JobRequestConfiguration : IEntityTypeConfiguration<JobRequest>
{
    public void Configure(EntityTypeBuilder<JobRequest> builder)
    {
        builder.ToTable("job_requests");
        builder.HasKey(request => request.Id);
        builder.Property(request => request.Id).ValueGeneratedNever();
        builder.Property(request => request.Direction).HasConversion<string>().HasMaxLength(20);
        builder.Property(request => request.Status).HasConversion<string>().HasMaxLength(20);

        // Aynı şoför aynı ilan için tek talep veya teklif alabilir.
        builder.HasIndex(request => new { request.ListingId, request.DriverId }).IsUnique();
        builder.HasIndex(request => new { request.DriverId, request.Status });

        builder.HasOne<Listing>().WithMany().HasForeignKey(request => request.ListingId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne<User>().WithMany().HasForeignKey(request => request.DriverId).OnDelete(DeleteBehavior.Restrict);
    }
}
