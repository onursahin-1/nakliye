using Nakliye.Domain.Common;

namespace Nakliye.Domain.Jobs;

/// <summary>1–5 arası puanlar. Alt kriterlerin anlamı puanlanan tarafa göre değişir.</summary>
public sealed record RatingScores(int Overall, int Timeliness, int Communication, int Reliability);

/// <summary>
/// Tamamlanan bir iş için verilen puan (UC-06). Her taraf bir işe bir kez puan verir (FR-14).
/// Alt kriterler: zamanında (şoför: zamanında teslim · işveren: yük zamanında hazır),
/// iletişim, güvenilirlik (şoför: yüke özen · işveren: ödeme hızı).
/// </summary>
public sealed class Rating : Entity
{
    public const int MinScore = 1;
    public const int MaxScore = 5;

    private Rating(Guid id, Guid jobId, Guid raterId, Guid rateeId, RatingScores scores, string? comment, DateTimeOffset now)
        : base(id)
    {
        JobId = jobId;
        RaterId = raterId;
        RateeId = rateeId;
        Overall = scores.Overall;
        Timeliness = scores.Timeliness;
        Communication = scores.Communication;
        Reliability = scores.Reliability;
        Comment = comment;
        CreatedAt = now;
    }

    private Rating()
    {
    }

    public Guid JobId { get; private set; }

    public Guid RaterId { get; private set; }

    public Guid RateeId { get; private set; }

    public int Overall { get; private set; }

    public int Timeliness { get; private set; }

    public int Communication { get; private set; }

    public int Reliability { get; private set; }

    public string? Comment { get; private set; }

    /// <summary>UC-06 5a: yönetici uygunsuz yorumu gizler; puan ortalamada kalır.</summary>
    public bool IsCommentHidden { get; private set; }

    public DateTimeOffset CreatedAt { get; private set; }

    public static Rating Give(Job job, Guid raterId, RatingScores scores, string? comment, DateTimeOffset now)
    {
        ArgumentNullException.ThrowIfNull(job);
        ArgumentNullException.ThrowIfNull(scores);
        Guard.Against(job.Status != JobStatus.Completed, "Yalnızca tamamlanmış iş puanlanabilir.");
        Guard.Against(now > job.StatusChangedAt + Deadlines.RatingWindow, "Puanlama süresi (7 gün) doldu.");
        var rateeId = RateeOf(job, raterId);
        ValidateScores(scores);
        var text = string.IsNullOrWhiteSpace(comment) ? null : Guard.NotBlank(comment, "Yorum", 1000);
        return new Rating(Guid.NewGuid(), job.Id, raterId, rateeId, scores, text, now);
    }

    public void HideComment() => IsCommentHidden = true;

    /// <summary>Yanlışlıkla gizlenen yorum yeniden yayınlanır.</summary>
    public void ShowComment() => IsCommentHidden = false;

    private static Guid RateeOf(Job job, Guid raterId)
    {
        if (raterId == job.DriverId)
        {
            return job.ShipperId;
        }

        Guard.Against(raterId != job.ShipperId, "Yalnızca işin tarafları puan verebilir.");
        return job.DriverId;
    }

    private static void ValidateScores(RatingScores scores)
    {
        int[] all = [scores.Overall, scores.Timeliness, scores.Communication, scores.Reliability];
        Guard.Against(all.Any(s => s is < MinScore or > MaxScore), $"Puanlar {MinScore} ile {MaxScore} arasında olmalı.");
    }
}
