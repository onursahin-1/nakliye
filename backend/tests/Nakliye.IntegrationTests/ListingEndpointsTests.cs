using System.Globalization;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Nakliye.Domain.Common;
using Nakliye.Domain.Freight;
using Nakliye.Infrastructure.Persistence;
using static Nakliye.IntegrationTests.TestUsers;

namespace Nakliye.IntegrationTests;

/// <summary>UC-02 ilan oluşturma gerçek API ve veritabanıyla (TC-16).</summary>
public sealed class ListingEndpointsTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private static readonly byte[] Pdf = "%PDF-1.7 vergi levhası"u8.ToArray();

    private static string At(DateTimeOffset value) => value.ToOffset(TurkeyTime.Offset).ToString("O", CultureInfo.InvariantCulture);

    /// <summary>Yarın 08:00 TSİ yükleme, ertesi gün teslim; Bursa/Nilüfer → Ankara/Sincan.</summary>
    private static object Body(int pickupId, int deliveryId, decimal freight = 18_500m, int deliveryHoursAfterPickup = 24)
    {
        var today = DateTimeOffset.UtcNow.ToOffset(TurkeyTime.Offset);
        var pickup = new DateTimeOffset(today.Year, today.Month, today.Day, 8, 0, 0, TurkeyTime.Offset).AddDays(1);
        var delivery = pickup.AddHours(deliveryHoursAfterPickup);
        return new
        {
            pickup = new { districtId = pickupId, address = "Nilüfer OSB, Kayapa Cd. 12", pin = (object?)null, from = At(pickup), to = At(pickup.AddHours(4)) },
            delivery = new { districtId = deliveryId, address = "Sincan 1. OSB, Ahi Evran Cd. 5", pin = (object?)null, from = At(delivery.AddHours(-3)), to = At(delivery) },
            cargo = new { cargoType = "dryFood", weightTons = 18, palletCount = 33, requiredTrailer = "curtainsider", adrClass = (string?)null },
            freight,
        };
    }

    private async Task<(int Nilufer, int Sincan)> DistrictIdsAsync()
    {
        using var anonymous = factory.CreateClient();
        var provinces = await ReadAsync(await anonymous.GetAsync(Url("/places")));
        int Find(string province, string district) => provinces.EnumerateArray()
            .Single(p => p.GetProperty("name").GetString() == province)
            .GetProperty("districts").EnumerateArray()
            .Single(d => d.GetProperty("name").GetString() == district)
            .GetProperty("id").GetInt32();
        return (Find("Bursa", "Nilüfer"), Find("Ankara", "Sincan"));
    }

    private async Task<HttpClient> ActiveShipperAsync()
    {
        var shipper = await SignUpAsync(factory, "shipper");
        var id = (await ReadAsync(await shipper.GetAsync(Url("/me")))).GetProperty("id").GetString()!;
        await ReadAsync(await shipper.PutAsJsonAsync(Url("/me/profile"), new { fullName = "Elif Arslan", companyName = "Kuzey Lojistik Ltd. Şti.", taxNumber = Seed.RandomTaxNumber() }));
        Assert.Equal(HttpStatusCode.OK, (await UploadAsync(shipper, "taxCertificate", null, ("levha.pdf", Pdf))).StatusCode);
        await ReadAsync(await shipper.PostAsync(Url("/me/submit"), null));
        using var admin = await SignInAdminAsync(factory);
        await ReadAsync(await admin.PostAsJsonAsync(Url($"/admin/applications/{id}/decision"), new
        {
            decisions = new[] { new { type = "taxCertificate", approve = true } },
        }));
        return shipper;
    }

    [Fact]
    public async Task Places_ListAll81ProvincesAnd973Districts_WithoutSignIn()
    {
        using var anonymous = factory.CreateClient();

        var response = await anonymous.GetAsync(Url("/places"));
        var provinces = await ReadAsync(response);

        Assert.Equal(81, provinces.GetArrayLength());
        Assert.Equal(973, provinces.EnumerateArray().Sum(p => p.GetProperty("districts").GetArrayLength()));
        var bursa = provinces.EnumerateArray().Single(p => p.GetProperty("code").GetInt32() == 16);
        var nilufer = bursa.GetProperty("districts").EnumerateArray().Single(d => d.GetProperty("name").GetString() == "Nilüfer");
        Assert.Equal("marmara", nilufer.GetProperty("region").GetString());
        Assert.InRange(nilufer.GetProperty("latitude").GetDouble(), 40.1, 40.3);
        Assert.Contains("max-age", response.Headers.CacheControl?.ToString(), StringComparison.Ordinal);
    }

    [Fact]
    public async Task ActiveShipper_GetsQuote_PublishesListing_AndSeesItInTheirList()
    {
        var (nilufer, sincan) = await DistrictIdsAsync();
        using var shipper = await ActiveShipperAsync();

        var quote = await ReadAsync(await shipper.PostAsJsonAsync(Url("/listings/quote"), new
        {
            pickupDistrictId = nilufer, deliveryDistrictId = sincan, trailer = "curtainsider", adr = false, freight = 18_500,
        }));
        Assert.InRange(quote.GetProperty("roadKm").GetDecimal(), 370m, 400m);
        Assert.Equal("straightLine", quote.GetProperty("distanceMethod").GetString());
        Assert.Equal(0.03m, quote.GetProperty("platformFeeRate").GetDecimal());
        Assert.Equal(555m, quote.GetProperty("split").GetProperty("platformFee").GetDecimal());

        var created = await shipper.PostAsJsonAsync(Url("/listings"), Body(nilufer, sincan));
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var result = await ReadAsync(created);
        var listing = result.GetProperty("listing");
        Assert.Equal("published", listing.GetProperty("status").GetString());
        Assert.Equal("Nilüfer", listing.GetProperty("pickup").GetProperty("district").GetString());
        Assert.False(result.GetProperty("belowSuggested").GetBoolean());

        var mine = await ReadAsync(await shipper.GetAsync(Url("/me/listings")));
        Assert.Equal(listing.GetProperty("id").GetString(), mine[0].GetProperty("id").GetString());

        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var row = await db.Listings.SingleAsync(l => l.Id == Guid.Parse(listing.GetProperty("id").GetString()!));
        Assert.Equal(Region.Marmara, row.PickupRegion);
        Assert.Equal("Ankara", row.DeliveryProvince);
    }

    [Fact]
    public async Task PendingShipper_AndDriver_CannotPublish()
    {
        var (nilufer, sincan) = await DistrictIdsAsync();
        using var pending = await SignUpAsync(factory, "shipper");
        using var driver = await SignUpAsync(factory, "driver");

        var fromPending = await pending.PostAsJsonAsync(Url("/listings"), Body(nilufer, sincan));
        var fromDriver = await driver.PostAsJsonAsync(Url("/listings"), Body(nilufer, sincan));

        Assert.Equal(HttpStatusCode.Forbidden, fromPending.StatusCode);
        Assert.Contains("onaylanınca", await fromPending.Content.ReadAsStringAsync(), StringComparison.Ordinal);
        Assert.Equal(HttpStatusCode.Forbidden, fromDriver.StatusCode);
    }

    [Fact]
    public async Task ImpossibleDeliveryTime_IsRejectedWithTheEarliestTime()
    {
        var (nilufer, sincan) = await DistrictIdsAsync();
        using var shipper = await ActiveShipperAsync();

        var response = await shipper.PostAsJsonAsync(Url("/listings"), Body(nilufer, sincan, deliveryHoursAfterPickup: 3));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = JsonDocument.Parse(await response.Content.ReadAsStringAsync()).RootElement;
        Assert.Contains("teslim en erken", problem.GetProperty("detail").GetString(), StringComparison.Ordinal);
    }
}
