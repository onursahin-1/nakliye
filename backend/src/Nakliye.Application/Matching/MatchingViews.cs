using Nakliye.Domain.Listings;

namespace Nakliye.Application.Matching;

internal static class MatchingViews
{
    public static RouteSummary Route(Listing listing) =>
        new(
            listing.PickupProvince,
            listing.PickupDistrict,
            listing.PickupFrom,
            listing.PickupTo,
            listing.DeliveryProvince,
            listing.DeliveryDistrict,
            listing.DeliveryFrom,
            listing.DeliveryTo,
            listing.DistanceKm);
}
