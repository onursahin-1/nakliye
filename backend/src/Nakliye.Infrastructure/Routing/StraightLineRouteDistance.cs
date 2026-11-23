using Nakliye.Application.Abstractions;
using Nakliye.Domain.Common;
using NetTopologySuite.Geometries;

namespace Nakliye.Infrastructure.Routing;

/// <summary>
/// Yol mesafesi tahmini: kuş uçuşu × 1,25 (ekip kararı, 27 Ekim). Dış servis gerektirmez; ekranda "yaklaşık" yazar.
/// "Routing:Provider" = "Osrm" ise <see cref="OsrmRouteDistance"/> kullanılır; o da hata olursa bu tahmine döner.
/// </summary>
public sealed class StraightLineRouteDistance : IRouteDistance
{
    public const decimal RoadFactor = 1.25m;
    public const string MethodName = "straightLine";

    public Task<RouteDistance> MeasureAsync(Point origin, Point destination, CancellationToken cancellationToken)
    {
        var straight = decimal.Round((decimal)Geo.StraightKm(origin, destination), 1);
        // Aynı ilçe içinde bile en az 1 km sayılır; mesafe sıfır olamaz.
        var road = Math.Max(1m, decimal.Round(straight * RoadFactor, 1));
        return Task.FromResult(new RouteDistance(straight, road, MethodName));
    }
}
