using Nakliye.Application.Abstractions;
using Nakliye.Domain.Common;
using Nakliye.Domain.Freight;
using Nakliye.Domain.Listings;
using Nakliye.Domain.Users;

namespace Nakliye.Infrastructure.DemoData;

/// <summary>Pazar: yayındaki, iptal edilmiş ve süresi dolmuş ilanlar; her durumdan talep ve teklif.</summary>
public sealed partial class DemoDataSeeder
{
    /// <summary>Hasan'ın yoldaki işinin teslim noktasından çıkan ilan (UC-11 dönüş yükü).</summary>
    private Listing _returnLoad = null!;

    /// <summary>Güzergah: il, ilçe ve açık adres.</summary>
    private sealed record Leg(string FromProvince, string FromDistrict, string FromAddress, string ToProvince, string ToDistrict, string ToAddress);

    /// <summary>Yük: tür, dorse, ağırlık, palet ve (varsa) ADR sınıfı.</summary>
    private sealed record Load(CargoType Cargo, TrailerType Trailer, decimal Tons, int? Pallets, AdrClass? Adr = null);

    private static readonly Leg TuzlaToSincan = new("İstanbul", "Tuzla", "Tuzla Kimya OSB, 1. Cadde No: 14", "Ankara", "Sincan", "Sincan 1. OSB, Ahi Evran Cd. No: 22");
    private static readonly Load DryFoodPallets = new(CargoType.DryFood, TrailerType.Curtainsider, 18m, 33);

    private void SeedMarket()
    {
        SeedOpenRequests();
        SeedRevisedListing();
        SeedOffers();
        SeedClosedListings();
        SeedSearchListings();
    }

    /// <summary>Ayşe'nin ilanına iki bekleyen talep ve süresi dolmuş bir talep.</summary>
    private void SeedOpenRequests()
    {
        var listing = Publish(_ayse, TuzlaToSincan, DryFoodPallets, H(20), D(-1));
        var expired = RequestFrom(_mustafa, listing, H(-5));
        expired.Expire(H(-2.9));
        Notify(H(-2.9)).RequestExpired(expired, listing);
        RequestFrom(_hasan, listing, H(-0.5));
        RequestFrom(_emre, listing, H(-0.25));

        var tanker = Publish(
            _elif,
            new Leg("Kocaeli", "Dilovası", "Dilovası OSB, 4. Cadde No: 7", "Mersin", "Akdeniz", "Mersin Serbest Bölge, 3. Sokak No: 11"),
            new Load(CargoType.LiquidBulk, TrailerType.Tanker, 28m, null, AdrClass.FlammableLiquids),
            H(26),
            H(-6));
        RequestFrom(_ali, tanker, H(-0.7));

        var rejected = Publish(
            _mehmet,
            new Leg("Sakarya", "Adapazarı", "Adapazarı 1. OSB, Sanayi Cd. No: 5", "İstanbul", "Arnavutköy", "Hadımköy Sanayi, Mermer Sk. No: 3"),
            new Load(CargoType.GeneralPallet, TrailerType.Curtainsider, 21m, 30),
            H(32),
            H(-14));
        var declined = RequestFrom(_emre, rejected, H(-13));
        declined.Reject();
        Notify(H(-12.5)).RequestClosed(declined, rejected, matchedElsewhere: false);
    }

    /// <summary>UC-09: talep geldikten sonra ilan değişti (talep yeniden onaya düştü), bir şoför talebini geri çekti, işveren başka şoföre teklif gönderdi.</summary>
    private void SeedRevisedListing()
    {
        var leg = new Leg("Bursa", "Nilüfer", "Nilüfer OSB, Mavi Cd. No: 9", "İzmir", "Kemalpaşa", "Kemalpaşa OSB, 2. Sokak No: 30");
        var load = new Load(CargoType.GeneralPallet, TrailerType.Curtainsider, 14m, 26);
        var listing = Publish(_ayse, leg, load, H(28), D(-1));
        var superseded = RequestFrom(_mustafa, listing, H(-10));
        var withdrawn = RequestFrom(_emre, listing, H(-9.5));
        withdrawn.Withdraw();

        listing.Revise(Draft(leg, load, H(28), Freight(load, listing.DistanceKm) + 1_500m), H(-8));
        superseded.Supersede();
        Notify(H(-8)).ListingRevised([_mustafa.Id], listing);

        OfferTo(_hasan, listing, H(-0.3));
    }

    private void SeedOffers()
    {
        var oversize = Publish(
            _mehmet,
            new Leg("Eskişehir", "Odunpazarı", "Eskişehir OSB, 15. Cadde No: 2", "Bursa", "Osmangazi", "Demirtaş OSB, Ali Osman Sönmez Cd. No: 18"),
            new Load(CargoType.Oversize, TrailerType.Flatbed, 25m, null),
            H(40),
            H(-12));
        OfferTo(_ibrahim, oversize, H(-10)).Reject();
        Notify(H(-9)).OfferDeclined(oversize);

        var cold = Publish(
            _ayse,
            new Leg("Kocaeli", "Gebze", "Gebze Güzeller OSB, Dilek Cd. No: 4", "Konya", "Selçuklu", "Konya OSB, Büyük Kayacık Cd. No: 12"),
            new Load(CargoType.ColdChain, TrailerType.Reefer, 16m, 24),
            H(30),
            H(-4));
        Notify(H(-4)).ListingMatch([_mustafa.Id], cold);

        _returnLoad = Publish(
            _mehmet,
            new Leg("Ankara", "Yenimahalle", "Ostim OSB, 1234. Cadde No: 8", "Kayseri", "Melikgazi", "Kayseri OSB, 12. Cadde No: 21"),
            new Load(CargoType.GeneralPallet, TrailerType.Curtainsider, 20m, 32),
            H(20),
            H(-2));
    }

    /// <summary>İptal edilmiş (talep eden şoföre bildirilmiş) ve süresi dolmuş ilanlar: İlanlarım listesinin sonu.</summary>
    private void SeedClosedListings()
    {
        var cancelled = Publish(
            _ayse,
            new Leg("İstanbul", "Esenyurt", "Esenyurt Lojistik Merkezi, B Blok", "Antalya", "Kepez", "Antalya OSB, 6. Cadde No: 40"),
            DryFoodPallets,
            H(18),
            H(-34));
        var request = RequestFrom(_hasan, cancelled, H(-30));
        cancelled.Cancel("Müşteri siparişi gelecek haftaya erteledi.");
        request.CloseForCancelledListing();
        Notify(H(-28)).ListingCancelled([_hasan.Id], cancelled);

        var expired = Publish(
            _ayse,
            new Leg("Konya", "Karatay", "Karatay Sanayi, Fetih Cd. No: 3", "İzmir", "Bornova", "Işıkkent, Ankara Cd. No: 77"),
            new Load(CargoType.DryFood, TrailerType.Curtainsider, 10m, 18),
            D(-3),
            D(-5));
        expired.Expire();
    }

    /// <summary>Yük arama listesi ve haritası boş kalmasın: farklı bölge, yük ve dorseden yayındaki ilanlar.</summary>
    private void SeedSearchListings()
    {
        Publish(_ayse, new Leg("İzmir", "Bornova", "Pınarbaşı Sanayi, 3. Sokak No: 1", "İstanbul", "Esenyurt", "Esenyurt Lojistik Merkezi, A Blok"), new Load(CargoType.DryFood, TrailerType.Curtainsider, 20m, 33), H(44), H(-20));
        Publish(_ayse, new Leg("Konya", "Karatay", "Konya Organize Sanayi, 2. Cadde No: 8", "Ankara", "Yenimahalle", "Ostim OSB, 1100. Cadde No: 5"), new Load(CargoType.GeneralPallet, TrailerType.Curtainsider, 12m, 20), H(52), H(-9));
        Publish(_ayse, new Leg("Adana", "Seyhan", "Hacı Sabancı OSB, Turgut Özal Blv. No: 2", "Gaziantep", "Şahinbey", "Gaziantep 4. OSB, 83207 Nolu Cd."), new Load(CargoType.ColdChain, TrailerType.Reefer, 18m, 26), H(60), H(-3));
        Publish(_ayse, new Leg("İstanbul", "Tuzla", "Tuzla Deri OSB, Ana Cadde No: 6", "Bursa", "Nilüfer", "Nilüfer OSB, Kırmızı Cd. No: 3"), new Load(CargoType.HighValue, TrailerType.BoxTrailer, 6m, 10), H(26), H(-1));
        Publish(_mehmet, new Leg("Kocaeli", "Gebze", "Gebze Plastikçiler OSB, 1. Cadde", "Samsun", "Atakum", "Samsun Merkez OSB, 4. Cadde No: 9"), new Load(CargoType.GeneralPallet, TrailerType.Flatbed, 22m, 24), H(70), H(-16));
        Publish(_mehmet, new Leg("Bursa", "İnegöl", "İnegöl OSB, Mobilya Cd. No: 15", "Ankara", "Sincan", "Sincan 2. OSB, 5. Cadde No: 3"), new Load(CargoType.Fragile, TrailerType.BoxTrailer, 10m, 18), H(36), H(-5));
        Publish(_mehmet, new Leg("Tekirdağ", "Çorlu", "Çorlu Deri OSB, 2. Sokak No: 4", "İzmir", "Bornova", "Kemalpaşa Cd. No: 120"), new Load(CargoType.HighValue, TrailerType.Curtainsider, 8m, 12), H(80), H(-7));
        Publish(_mehmet, new Leg("Ankara", "Sincan", "Sincan 1. OSB, Fatih Blv. No: 50", "İstanbul", "Tuzla", "Tuzla Tersaneler Bölgesi, Kat Sk. No: 2"), new Load(CargoType.Oversize, TrailerType.Lowbed, 32m, null), H(100), H(-11));
        Publish(_elif, new Leg("İzmir", "Aliağa", "Aliağa Kimya OSB, Petkim Yolu No: 3", "Bursa", "Nilüfer", "Nilüfer OSB, Yeşil Cd. No: 12"), new Load(CargoType.LiquidBulk, TrailerType.Tanker, 24m, null, AdrClass.Corrosives), H(48), H(-15));
        Publish(_elif, new Leg("Manisa", "Yunusemre", "Manisa OSB, 4. Kısım, Keçiliköy Cd.", "Denizli", "Merkezefendi", "Denizli OSB, 1. Cadde No: 26"), new Load(CargoType.DryFood, TrailerType.Curtainsider, 15m, 26), H(28), H(-8));
        Publish(_elif, new Leg("Trabzon", "Ortahisar", "Arsin OSB, 2. Cadde No: 3", "Erzurum", "Yakutiye", "Erzurum 1. OSB, 3. Cadde No: 6"), new Load(CargoType.GeneralPallet, TrailerType.Curtainsider, 14m, 24), H(90), H(-18));
        Publish(_elif, new Leg("Antalya", "Kepez", "Antalya OSB, 22. Cadde No: 2", "Konya", "Selçuklu", "Konya OSB, Kosgeb Cd. No: 4"), new Load(CargoType.ColdChain, TrailerType.Reefer, 20m, 28), H(40), H(-6));
    }

    /// <summary>UC-04: şoför "İşi al" der; işverene bildirim gider.</summary>
    private JobRequest RequestFrom(User driver, Listing listing, DateTimeOffset at)
    {
        var request = JobRequest.Create(listing.Id, driver.Id, JobRequestDirection.DriverRequest, at, listing.PickupTo);
        _db.JobRequests.Add(request);
        Notify(at).RequestReceived(listing);
        return request;
    }

    /// <summary>UC-10: işveren uygun şoföre teklif gönderir; şoföre bildirim gider.</summary>
    private JobRequest OfferTo(User driver, Listing listing, DateTimeOffset at)
    {
        var request = JobRequest.Create(listing.Id, driver.Id, JobRequestDirection.ShipperOffer, at, listing.PickupTo);
        _db.JobRequests.Add(request);
        Notify(at).OfferReceived(request, listing);
        return request;
    }

    /// <param name="createdAt">İlanın verildiği an; yükleme bundan sonra olmalı.</param>
    private Listing Publish(User shipper, Leg leg, Load load, DateTimeOffset pickupFrom, DateTimeOffset createdAt)
    {
        var listing = Listing.Publish(shipper.Id, Draft(leg, load, pickupFrom, freight: null), createdAt);
        _db.Listings.Add(listing);
        return listing;
    }

    /// <summary>
    /// UC-02 formunun sunucuya gelen hâli: konum ilçe merkezi, mesafe kuş uçuşu × 1,25 (OSRM'siz tahmin), yükleme 4 saatlik,
    /// teslim yol süresinden 2 saat sonra başlayan 8 saatlik aralık. Navlun verilmezse önerilen fiyattan hesaplanır.
    /// </summary>
    private ListingDraft Draft(Leg leg, Load load, DateTimeOffset pickupFrom, decimal? freight)
    {
        var from = Place(leg.FromProvince, leg.FromDistrict);
        var to = Place(leg.ToProvince, leg.ToDistrict);
        var distance = decimal.Round((decimal)Geo.StraightKm(Point(from), Point(to)) * 1.25m, 1);
        var deliveryFrom = pickupFrom.AddHours(Listing.MinTransitHours(distance) + 2);
        return new ListingDraft(
            Stop(from, leg.FromAddress, pickupFrom, 4),
            Stop(to, leg.ToAddress, deliveryFrom, 8),
            load.Cargo,
            load.Tons,
            load.Pallets,
            load.Trailer,
            load.Adr,
            freight ?? Freight(load, distance),
            distance);
    }

    /// <summary>Önerilen navlun: km başı ücret, ADR ek ücreti, en düşük navlun; 50 TL'ye yuvarlanır.</summary>
    private decimal Freight(Load load, decimal distanceKm)
    {
        var amount = _pricing.RatePerKm[load.Trailer] * distanceKm;
        if (load.Adr is not null)
        {
            amount *= 1 + _pricing.AdrSurcharge;
        }

        return Math.Max(_pricing.MinimumFreight, decimal.Round(amount / 50m) * 50m);
    }

    private static ListingStop Stop(District place, string address, DateTimeOffset from, int hours) =>
        new(place.ProvinceName, place.Name, place.Region, address, Point(place), from, from.AddHours(hours));

    private static NetTopologySuite.Geometries.Point Point(District place) => Geo.At(place.Latitude, place.Longitude);

    private District Place(string province, string district) =>
        _places.Provinces.SingleOrDefault(item => item.Name == province)?.Districts.SingleOrDefault(item => item.Name == district)
        ?? throw new InvalidOperationException($"Örnek veride bilinmeyen ilçe: {province}/{district}");
}
