using Nakliye.Domain.Listings;

namespace Nakliye.Application.Matching;

/// <summary>
/// UC-04 4a: süresi geçen talepler okunurken düşürülür. Zamanlanmış bir iş beklemeye gerek kalmaz;
/// karşı taraf süre geçtikten sonra ekrana baktığında talebi zaten "süresi doldu" olarak görür.
/// </summary>
internal static class RequestExpiry
{
    /// <summary>Bir talep bile düşürüldüyse true; çağıran değişiklikleri kaydeder.</summary>
    public static bool Apply(IEnumerable<JobRequest> requests, DateTimeOffset now)
    {
        var changed = false;
        foreach (var request in requests.Where(request => request.IsOverdue(now)))
        {
            request.Expire(now);
            changed = true;
        }

        return changed;
    }
}
