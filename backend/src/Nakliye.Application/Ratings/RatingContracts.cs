using Nakliye.Domain.Users;

namespace Nakliye.Application.Ratings;

/// <summary>
/// UC-06 adım 2–3: 1–5 arası genel puan, üç alt kriter ve isteğe bağlı yorum.
/// Alt kriterler puanlanan tarafa göre okunur: şoför için zamanında teslim, iletişim, yüke özen;
/// işveren için yükün zamanında hazır olması, iletişim, ödeme hızı.
/// </summary>
public sealed record RatingInput(int Overall, int Timeliness, int Communication, int Reliability, string? Comment);

public sealed record RatingView(
    Guid Id,
    int Overall,
    int Timeliness,
    int Communication,
    int Reliability,
    string? Comment,
    DateTimeOffset CreatedAt);

/// <summary>
/// Bir işin puanlama durumu. <see cref="Received"/> karşı tarafın verdiği puandır; misilleme puanını önlemek için
/// kullanıcı kendi puanını verene ya da süre dolana kadar gizli tutulur.
/// </summary>
/// <param name="CanRate">İş tamamlanmış, süre dolmamış ve kullanıcı henüz puan vermemişse doğru.</param>
/// <param name="Deadline">Puanlamanın kapanacağı an; iş tamamlanmadıysa boş.</param>
public sealed record JobRatingView(bool CanRate, DateTimeOffset? Deadline, RatingView? Given, RatingView? Received);

/// <summary>Bir kullanıcının ortalama genel puanı ve aldığı puan sayısı; hiç puanı yoksa ortalama boş.</summary>
public sealed record RatingSummary(Guid UserId, double? Average, int Count);

/// <summary>Profilde yayınlanan yorum. Puanlayanın kimliği ve telefonu gösterilmez (NFR-03).</summary>
public sealed record RatingCommentView(int Overall, string Comment, DateTimeOffset CreatedAt);

/// <summary>
/// UC-06 5a yönetici görünümü: kullanıcının aldığı bir puan, gizlenmiş olsa bile yorumuyla. Puanlayanın adı yalnızca
/// yöneticiye gösterilir (şikâyeti değerlendirmek için); telefon yine yoktur.
/// </summary>
public sealed record AdminRatingView(
    Guid Id,
    Guid JobId,
    string RaterName,
    int Overall,
    int Timeliness,
    int Communication,
    int Reliability,
    string? Comment,
    bool CommentHidden,
    DateTimeOffset CreatedAt);

/// <summary>UC-06 adım 5 ve UC-15: profilde görünen puan özeti ve yorumlar.</summary>
/// <param name="Distribution">Genel puanı 1, 2, 3, 4 ve 5 yıldız olan puan sayıları (sırasıyla; yorumsuzlar dahil).</param>
public sealed record RatingProfileView(
    Guid UserId,
    string DisplayName,
    UserRole Role,
    double? Average,
    int Count,
    double? Timeliness,
    double? Communication,
    double? Reliability,
    IReadOnlyList<RatingCommentView> Comments,
    IReadOnlyList<int> Distribution);
