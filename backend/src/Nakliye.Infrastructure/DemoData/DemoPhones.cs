namespace Nakliye.Infrastructure.DemoData;

/// <summary>
/// Örnek verideki hesapların telefon numaraları. Giriş kodu (OTP) Development ortamında ekranda görünür.
/// Liste ve her hesabın durumu: docs/ornek-veri.md.
/// </summary>
public static class DemoPhones
{
    // Yöneticiler (panel)
    public const string Admin = "+905550000000";
    public const string SecondAdmin = "+905550000001";

    // İşverenler
    public const string ShipperFood = "+905551000001";
    public const string ShipperConstruction = "+905551000002";
    public const string ShipperChemicals = "+905551000003";
    public const string ShipperInReview = "+905551000004";
    public const string ShipperNew = "+905551000005";
    public const string ShipperRejected = "+905551000006";
    public const string ShipperSuspended = "+905551000007";

    // Şoförler
    public const string DriverCurtain = "+905552000001";
    public const string DriverReefer = "+905552000002";
    public const string DriverTanker = "+905552000003";
    public const string DriverFlatbed = "+905552000004";
    public const string DriverDocumentUpdate = "+905552000005";
    public const string DriverInReview = "+905552000006";
    public const string DriverResubmitted = "+905552000007";
    public const string DriverRejected = "+905552000008";
    public const string DriverSuspended = "+905552000009";
    public const string DriverDeleted = "+905552000010";
    public const string DriverIncomplete = "+905552000011";

    /// <summary>Bu numara varsa örnek veri yüklenmiş sayılır ve seed yeniden çalışmaz.</summary>
    public const string Marker = ShipperFood;
}
