using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Nakliye.Domain.Notifications;
using Nakliye.Domain.Users;

namespace Nakliye.Infrastructure.Persistence.Configurations;

internal sealed class NotificationConfiguration : IEntityTypeConfiguration<Notification>
{
    public void Configure(EntityTypeBuilder<Notification> builder)
    {
        builder.ToTable("notifications");
        builder.HasKey(item => item.Id);
        builder.Property(item => item.Id).ValueGeneratedNever();
        builder.Property(item => item.Kind).HasConversion<string>().HasMaxLength(30);
        builder.Property(item => item.Title).HasMaxLength(Notification.MaxTitleLength);
        builder.Property(item => item.Body).HasMaxLength(Notification.MaxBodyLength);

        // Bildirim kutusu: kullanıcının en yeni bildirimleri.
        builder.HasIndex(item => new { item.UserId, item.CreatedAt });

        // Gönderim kuyruğu yalnızca gönderilmemiş satırları tarar; gönderilenler indekste yer tutmaz.
        builder.HasIndex(item => item.CreatedAt).HasFilter("pushed_at IS NULL");

        builder.HasOne<User>().WithMany().HasForeignKey(item => item.UserId).OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class PushDeviceConfiguration : IEntityTypeConfiguration<PushDevice>
{
    public void Configure(EntityTypeBuilder<PushDevice> builder)
    {
        builder.ToTable("push_devices");
        builder.HasKey(device => device.Id);
        builder.Property(device => device.Id).ValueGeneratedNever();
        builder.Property(device => device.Token).HasMaxLength(PushDevice.MaxTokenLength);

        // Bir token tek kullanıcıya aittir; aynı telefonda hesap değişirse taşınır.
        builder.HasIndex(device => device.Token).IsUnique();
        builder.HasIndex(device => device.UserId);

        builder.HasOne<User>().WithMany().HasForeignKey(device => device.UserId).OnDelete(DeleteBehavior.Cascade);
    }
}
