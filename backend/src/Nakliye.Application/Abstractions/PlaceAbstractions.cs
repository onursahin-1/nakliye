using Nakliye.Domain.Freight;
using NetTopologySuite.Geometries;

namespace Nakliye.Application.Abstractions;

/// <summary>Bir ilçe: kimliği il plaka kodu × 100 + ildeki sırası (ör. Bursa/Nilüfer = 1612).</summary>
public sealed record District(int Id, string Name, int ProvinceCode, string ProvinceName, double Latitude, double Longitude, Region Region);

public sealed record Province(int Code, string Name, IReadOnlyList<District> Districts);

/// <summary>81 il ve 973 ilçe; koordinat ilçe merkezidir (UC-02).</summary>
public interface IPlaceDirectory
{
    IReadOnlyList<Province> Provinces { get; }

    District? FindDistrict(int districtId);
}

/// <summary>İki nokta arasındaki yol mesafesi tahmini (FR-06).</summary>
public sealed record RouteDistance(decimal StraightKm, decimal RoadKm, string Method);

/// <summary>
/// Yol mesafesi (FR-06). Uygulamalar: kuş uçuşu × katsayı ve OSRM karayolu mesafesi (Infrastructure/Routing).
/// Sağlayıcı ayarla seçilir; uygulama kodu değişmez (NFR-08).
/// </summary>
public interface IRouteDistance
{
    Task<RouteDistance> MeasureAsync(Point origin, Point destination, CancellationToken cancellationToken);
}
