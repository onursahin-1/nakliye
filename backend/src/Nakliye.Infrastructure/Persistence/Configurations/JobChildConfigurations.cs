using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Nakliye.Domain.Jobs;
using Nakliye.Domain.Users;

namespace Nakliye.Infrastructure.Persistence.Configurations;

internal sealed class JobStatusEventConfiguration : IEntityTypeConfiguration<JobStatusEvent>
{
    public void Configure(EntityTypeBuilder<JobStatusEvent> builder)
    {
        builder.ToTable("job_status_events");
        builder.HasKey(item => item.Id);
        builder.Property(item => item.Id).ValueGeneratedNever();
        builder.Property(item => item.Status).HasConversion<string>().HasMaxLength(20);
        builder.Property(item => item.PhotoKey).HasMaxLength(300);
        builder.Property(item => item.Note).HasMaxLength(500);
        builder.HasIndex(item => new { item.JobId, item.OccurredAt });
        builder.HasOne<Job>().WithMany().HasForeignKey(item => item.JobId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne<User>().WithMany().HasForeignKey(item => item.ActorId).OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class PaymentConfiguration : IEntityTypeConfiguration<Payment>
{
    public void Configure(EntityTypeBuilder<Payment> builder)
    {
        builder.ToTable("payments", table => table.HasCheckConstraint("ck_payments_amount", "amount > 0"));
        builder.HasKey(payment => payment.Id);
        builder.Property(payment => payment.Id).ValueGeneratedNever();
        builder.Property(payment => payment.Type).HasConversion<string>().HasMaxLength(20);
        builder.Property(payment => payment.Amount).HasPrecision(12, 2);
        builder.Property(payment => payment.Reference).HasMaxLength(100);
        // NFR-04: bir işe her türden (emanet, aktarım, iade) tek kayıt. Aynı anda gelen iki onay ikinci ödemeyi yazamaz.
        builder.HasIndex(payment => new { payment.JobId, payment.Type }).IsUnique();
        builder.HasOne<Job>().WithMany().HasForeignKey(payment => payment.JobId).OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class RatingConfiguration : IEntityTypeConfiguration<Rating>
{
    public void Configure(EntityTypeBuilder<Rating> builder)
    {
        builder.ToTable("ratings", table =>
        {
            table.HasCheckConstraint("ck_ratings_overall", "overall BETWEEN 1 AND 5");
            table.HasCheckConstraint("ck_ratings_timeliness", "timeliness BETWEEN 1 AND 5");
            table.HasCheckConstraint("ck_ratings_communication", "communication BETWEEN 1 AND 5");
            table.HasCheckConstraint("ck_ratings_reliability", "reliability BETWEEN 1 AND 5");
            table.HasCheckConstraint("ck_ratings_not_self", "rater_id <> ratee_id");
        });
        builder.HasKey(rating => rating.Id);
        builder.Property(rating => rating.Id).ValueGeneratedNever();
        builder.Property(rating => rating.Comment).HasMaxLength(1000);

        // Her taraf bir işe bir kez puan verir (FR-14).
        builder.HasIndex(rating => new { rating.JobId, rating.RaterId }).IsUnique();
        builder.HasIndex(rating => rating.RateeId);

        builder.HasOne<Job>().WithMany().HasForeignKey(rating => rating.JobId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<User>().WithMany().HasForeignKey(rating => rating.RaterId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<User>().WithMany().HasForeignKey(rating => rating.RateeId).OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class DisputeConfiguration : IEntityTypeConfiguration<Dispute>
{
    public void Configure(EntityTypeBuilder<Dispute> builder)
    {
        builder.ToTable("disputes");
        builder.HasKey(dispute => dispute.Id);
        builder.Property(dispute => dispute.Id).ValueGeneratedNever();
        builder.Property(dispute => dispute.Reason).HasConversion<string>().HasMaxLength(30);
        builder.Property(dispute => dispute.Status).HasConversion<string>().HasMaxLength(20);
        builder.Property(dispute => dispute.Decision).HasConversion<string>().HasMaxLength(30);
        builder.Property(dispute => dispute.Description).HasMaxLength(2000);
        builder.Property(dispute => dispute.DriverAmount).HasPrecision(12, 2);

        // Bir işe en fazla bir itiraz açılır.
        builder.HasIndex(dispute => dispute.JobId).IsUnique();
        builder.HasIndex(dispute => dispute.Status);

        builder.HasOne<Job>().WithOne().HasForeignKey<Dispute>(dispute => dispute.JobId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<User>().WithMany().HasForeignKey(dispute => dispute.OpenedBy).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<User>().WithMany().HasForeignKey(dispute => dispute.DecidedBy).OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class MessageConfiguration : IEntityTypeConfiguration<Message>
{
    public void Configure(EntityTypeBuilder<Message> builder)
    {
        builder.ToTable("messages");
        builder.HasKey(message => message.Id);
        builder.Property(message => message.Id).ValueGeneratedNever();
        builder.Property(message => message.Body).HasMaxLength(Message.MaxLength);
        builder.Property(message => message.PhotoKey).HasMaxLength(300);
        builder.HasIndex(message => new { message.JobId, message.SentAt });
        builder.HasOne<Job>().WithMany().HasForeignKey(message => message.JobId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne<User>().WithMany().HasForeignKey(message => message.SenderId).OnDelete(DeleteBehavior.Restrict);
    }
}
