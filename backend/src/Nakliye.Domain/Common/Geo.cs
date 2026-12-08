using NetTopologySuite.Geometries;

namespace Nakliye.Domain.Common;

/// <summary>WGS 84 (SRID 4326) konum noktaları. PostGIS'te geography olarak saklanır; mesafeler metre cinsindendir.</summary>
public static class Geo
{
    public const int Wgs84 = 4326;

    private static readonly GeometryFactory Factory = new(new PrecisionModel(), Wgs84);

    public static Point At(double latitude, double longitude)
    {
        Guard.Against(latitude is < -90 or > 90, "Enlem -90 ile 90 arasında olmalı.");
        Guard.Against(longitude is < -180 or > 180, "Boylam -180 ile 180 arasında olmalı.");
        return Factory.CreatePoint(new Coordinate(longitude, latitude));
    }

    private const double EarthRadiusKm = 6371.0088;

    /// <summary>İki nokta arasındaki kuş uçuşu mesafe (km, haversine).</summary>
    public static double StraightKm(Point from, Point to)
    {
        ArgumentNullException.ThrowIfNull(from);
        ArgumentNullException.ThrowIfNull(to);
        var lat1 = Radians(from.Y);
        var lat2 = Radians(to.Y);
        var dLat = lat2 - lat1;
        var dLon = Radians(to.X - from.X);
        var h = (Math.Sin(dLat / 2) * Math.Sin(dLat / 2)) +
                (Math.Cos(lat1) * Math.Cos(lat2) * Math.Sin(dLon / 2) * Math.Sin(dLon / 2));
        return 2 * EarthRadiusKm * Math.Asin(Math.Min(1, Math.Sqrt(h)));
    }

    private static double Radians(double degrees) => degrees * Math.PI / 180;
}
