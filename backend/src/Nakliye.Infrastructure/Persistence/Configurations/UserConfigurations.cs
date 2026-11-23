using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Nakliye.Domain.Auth;
using Nakliye.Domain.Users;

namespace Nakliye.Infrastructure.Persistence.Configurations;

internal sealed class UserConfiguration : IEntityTypeConfiguration<User>
{
    public void Configure(EntityTypeBuilder<User> builder)
    {
        builder.ToTable("users");
        builder.HasKey(user => user.Id);
        builder.Property(user => user.Id).ValueGeneratedNever();
        // 13: +905XXXXXXXXX; silinmiş hesapta "deleted:" + kimlik (40 karakter).
        builder.Property(user => user.Phone).HasMaxLength(40);
        builder.Property(user => user.Role).HasConversion<string>().HasMaxLength(20);
        builder.Property(user => user.Status).HasConversion<string>().HasMaxLength(20);
        builder.Property(user => user.StatusBeforeSuspension).HasConversion<string>().HasMaxLength(20);
        builder.Property(user => user.SuspensionReason).HasMaxLength(User.MaxReasonLength);
        builder.Property(user => user.FullName).HasMaxLength(100);
        builder.HasIndex(user => user.Phone).IsUnique();

        // UC-08: aynı başvuruya iki yönetici aynı anda karar verirse ikincisi kaydedilmesin diye iyimser kilit.
        builder.Property<uint>("Version").HasColumnName("xmin").HasColumnType("xid").IsRowVersion();
    }
}

internal sealed class DriverProfileConfiguration : IEntityTypeConfiguration<DriverProfile>
{
    public void Configure(EntityTypeBuilder<DriverProfile> builder)
    {
        builder.ToTable("driver_profiles", table =>
            table.HasCheckConstraint("ck_driver_profiles_max_distance", "max_distance_km BETWEEN 1 AND 3000"));
        builder.HasKey(profile => profile.UserId);
        builder.HasOne<User>().WithOne().HasForeignKey<DriverProfile>(profile => profile.UserId).OnDelete(DeleteBehavior.Cascade);

        // PostgreSQL integer[] dizileri; "kesişiyor mu" sorgusu && operatörüne çevrilir.
        builder.PrimitiveCollection(profile => profile.AdrClasses);
        builder.PrimitiveCollection(profile => profile.CargoTypes);
        builder.PrimitiveCollection(profile => profile.Regions);
    }
}

internal sealed class VehicleConfiguration : IEntityTypeConfiguration<Vehicle>
{
    public void Configure(EntityTypeBuilder<Vehicle> builder)
    {
        builder.ToTable("vehicles", table =>
            table.HasCheckConstraint("ck_vehicles_capacity", "capacity_tons > 0 AND capacity_tons <= 40"));
        builder.HasKey(vehicle => vehicle.Id);
        builder.Property(vehicle => vehicle.Id).ValueGeneratedNever();
        builder.Property(vehicle => vehicle.Plate).HasMaxLength(10);
        builder.Property(vehicle => vehicle.TrailerType).HasConversion<string>().HasMaxLength(20);
        builder.Property(vehicle => vehicle.CapacityTons).HasPrecision(5, 2);
        builder.HasIndex(vehicle => vehicle.Plate).IsUnique();

        // UC-01 kararı: şoför başına tek araç.
        builder.HasIndex(vehicle => vehicle.DriverId).IsUnique();
        builder.HasOne<User>().WithMany().HasForeignKey(vehicle => vehicle.DriverId).OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class CompanyConfiguration : IEntityTypeConfiguration<Company>
{
    public void Configure(EntityTypeBuilder<Company> builder)
    {
        builder.ToTable("companies");
        builder.HasKey(company => company.UserId);
        builder.Property(company => company.Name).HasMaxLength(200);
        builder.Property(company => company.TaxNumber).HasMaxLength(10);
        builder.HasIndex(company => company.TaxNumber).IsUnique();
        builder.HasOne<User>().WithOne().HasForeignKey<Company>(company => company.UserId).OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class DocumentConfiguration : IEntityTypeConfiguration<Document>
{
    public void Configure(EntityTypeBuilder<Document> builder)
    {
        builder.ToTable("documents");
        builder.HasKey(document => document.Id);
        builder.Property(document => document.Id).ValueGeneratedNever();
        builder.Property(document => document.Type).HasConversion<string>().HasMaxLength(20);
        builder.Property(document => document.Status).HasConversion<string>().HasMaxLength(20);
        builder.Property(document => document.RejectionReason).HasMaxLength(500);

        // Her türden tek güncel belge: yeniden yüklenen belge eskisinin yerini alır.
        builder.HasIndex(document => new { document.UserId, document.Type }).IsUnique();
        builder.HasMany(document => document.Files).WithOne().HasForeignKey(file => file.DocumentId).OnDelete(DeleteBehavior.Cascade);
        builder.Navigation(document => document.Files).AutoInclude();
        builder.HasIndex(document => document.Status);
        builder.HasOne<User>().WithMany().HasForeignKey(document => document.UserId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne<User>().WithMany().HasForeignKey(document => document.ReviewedBy).OnDelete(DeleteBehavior.Restrict);

        // Aktif hesabın belge güncellemesine iki yönetici aynı anda karar verirse ikincisi kaydedilmez (UC-01 4a).
        builder.Property<uint>("Version").HasColumnName("xmin").HasColumnType("xid").IsRowVersion();
    }
}

internal sealed class OtpChallengeConfiguration : IEntityTypeConfiguration<OtpChallenge>
{
    public void Configure(EntityTypeBuilder<OtpChallenge> builder)
    {
        builder.ToTable("otp_challenges");
        builder.HasKey(otp => otp.Id);
        builder.Property(otp => otp.Id).ValueGeneratedNever();
        builder.Property(otp => otp.Phone).HasMaxLength(13);
        builder.Property(otp => otp.CodeHash).HasMaxLength(200);
        builder.HasIndex(otp => new { otp.Phone, otp.CreatedAt });

        // Aynı koda eşzamanlı denemelerde deneme sayacı kaybolmasın diye iyimser kilit (PostgreSQL xmin).
        builder.Property<uint>("Version").HasColumnName("xmin").HasColumnType("xid").IsRowVersion();
    }
}

internal sealed class RefreshTokenConfiguration : IEntityTypeConfiguration<RefreshToken>
{
    public void Configure(EntityTypeBuilder<RefreshToken> builder)
    {
        builder.ToTable("refresh_tokens");
        builder.HasKey(token => token.Id);
        builder.Property(token => token.Id).ValueGeneratedNever();
        builder.Property(token => token.TokenHash).HasMaxLength(200);
        builder.HasIndex(token => token.TokenHash).IsUnique();
        builder.HasOne<User>().WithMany().HasForeignKey(token => token.UserId).OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class DocumentFileConfiguration : IEntityTypeConfiguration<DocumentFile>
{
    public void Configure(EntityTypeBuilder<DocumentFile> builder)
    {
        builder.ToTable("document_files", table => table.HasCheckConstraint("ck_document_files_page_index", "page_index BETWEEN 0 AND 1"));
        builder.HasKey(file => new { file.DocumentId, file.Index });
        builder.Property(file => file.Index).HasColumnName("page_index");
        builder.Property(file => file.FileKey).HasMaxLength(300);
        builder.HasIndex(file => file.FileKey).IsUnique();
        builder.Property(file => file.ContentType).HasMaxLength(50);
    }
}

internal sealed class DocumentReviewConfiguration : IEntityTypeConfiguration<DocumentReview>
{
    public void Configure(EntityTypeBuilder<DocumentReview> builder)
    {
        builder.ToTable("document_reviews");
        builder.HasKey(review => review.Id);
        builder.Property(review => review.Id).ValueGeneratedNever();
        builder.Property(review => review.DocumentType).HasConversion<string>().HasMaxLength(20);
        builder.Property(review => review.Reason).HasMaxLength(Document.MaxReasonLength);
        builder.HasIndex(review => new { review.UserId, review.ReviewedAt });

        // Belge silinse de kayıt kalır: documents tablosuna yabancı anahtar yok (R8 denetim kaydı).
        builder.HasOne<User>().WithMany().HasForeignKey(review => review.UserId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne<User>().WithMany().HasForeignKey(review => review.AdminId).OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class AccountEventConfiguration : IEntityTypeConfiguration<AccountEvent>
{
    public void Configure(EntityTypeBuilder<AccountEvent> builder)
    {
        builder.ToTable("account_events");
        builder.HasKey(item => item.Id);
        builder.Property(item => item.Id).ValueGeneratedNever();
        builder.Property(item => item.Type).HasConversion<string>().HasMaxLength(20);
        builder.Property(item => item.Reason).HasMaxLength(User.MaxReasonLength);
        builder.HasIndex(item => new { item.UserId, item.OccurredAt });
        builder.HasOne<User>().WithMany().HasForeignKey(item => item.UserId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne<User>().WithMany().HasForeignKey(item => item.ActorId).OnDelete(DeleteBehavior.Restrict);
    }
}
