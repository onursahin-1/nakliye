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
}
