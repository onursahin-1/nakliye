using System.Globalization;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Nakliye.Domain.Common;
using static Nakliye.IntegrationTests.TestUsers;

namespace Nakliye.IntegrationTests;

/// <summary>UC-03 yük pazarı gerçek PostGIS sorgusuyla (ST_DWithin) (TC-19).</summary>
public sealed class MarketEndpointsTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private static readonly byte[] Pdf = "%PDF-1.7 vergi levhası"u8.ToArray();
    private static readonly byte[] Jpeg = [0xFF, 0xD8, 0xFF, 0xE0, .. "belge"u8.ToArray()];
    private static readonly string NextYear = DateTime.UtcNow.AddYears(1).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);

    private static readonly string[] Cargo = ["dryFood", "generalPallet"];
    private static readonly string[] Regions = ["marmara", "centralAnatolia"];

    private static string At(DateTimeOffset value) => value.ToOffset(TurkeyTime.Offset).ToString("O", CultureInfo.InvariantCulture);

    private static string Query(string extra = "")
    {
        var from = Uri.EscapeDataString(At(DateTimeOffset.UtcNow));
        var until = Uri.EscapeDataString(At(DateTimeOffset.UtcNow.AddDays(7)));
        return $"/market/listings?originLat=40.20&originLng=28.95&radiusKm=50&from={from}&until={until}{extra}";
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

    private async Task<string> PublishAsync(string cargo, string trailer)
    {
        var (nilufer, sincan) = await DistrictIdsAsync();
        using var shipper = await SignUpAsync(factory, "shipper");
        var id = (await ReadAsync(await shipper.GetAsync(Url("/me")))).GetProperty("id").GetString()!;
        await ReadAsync(await shipper.PutAsJsonAsync(Url("/me/profile"), new { fullName = "Elif Arslan", companyName = "Kuzey Lojistik Ltd. Şti.", taxNumber = Seed.RandomTaxNumber() }));
        await UploadAsync(shipper, "taxCertificate", null, ("levha.pdf", Pdf));
        await ReadAsync(await shipper.PostAsync(Url("/me/submit"), null));
        using (var admin = await SignInAdminAsync(factory))
        {
            await ReadAsync(await admin.PostAsJsonAsync(Url($"/admin/applications/{id}/decision"), new { decisions = new[] { new { type = "taxCertificate", approve = true } } }));
        }

        var today = DateTimeOffset.UtcNow.ToOffset(TurkeyTime.Offset);
        var pickup = new DateTimeOffset(today.Year, today.Month, today.Day, 8, 0, 0, TurkeyTime.Offset).AddDays(1);
        var created = await ReadAsync(await shipper.PostAsJsonAsync(Url("/listings"), new
        {
            pickup = new { districtId = nilufer, address = "Nilüfer OSB, Kayapa Cd. 12", pin = (object?)null, from = At(pickup), to = At(pickup.AddHours(4)) },
            delivery = new { districtId = sincan, address = "Sincan 1. OSB, Ahi Evran Cd. 5", pin = (object?)null, from = At(pickup.AddHours(21)), to = At(pickup.AddHours(30)) },
            cargo = new { cargoType = cargo, weightTons = 18, palletCount = 33, requiredTrailer = trailer, adrClass = (string?)null },
            freight = 18_500,
        }));
        return created.GetProperty("listing").GetProperty("id").GetString()!;
    }

    /// <summary>Onaylı şoför: tenteli dorse, kuru gıda ve paletli yük, Marmara ve İç Anadolu.</summary>
    private async Task<HttpClient> ActiveDriverAsync()
    {
        var driver = await SignUpAsync(factory, "driver");
        var id = (await ReadAsync(await driver.GetAsync(Url("/me")))).GetProperty("id").GetString()!;
        await ReadAsync(await driver.PutAsJsonAsync(Url("/me/profile"), new { fullName = "Mehmet Demir" }));
        await UploadAsync(driver, "driverLicense", NextYear, ("on.jpg", Jpeg), ("arka.jpg", Jpeg));
        await UploadAsync(driver, "src", null, ("src.jpg", Jpeg));
        await ReadAsync(await driver.PostAsync(Url("/me/submit"), null));
        using (var admin = await SignInAdminAsync(factory))
        {
            await ReadAsync(await admin.PostAsJsonAsync(Url($"/admin/applications/{id}/decision"), new
            {
                decisions = new[] { new { type = "driverLicense", approve = true }, new { type = "src", approve = true } },
            }));
        }

        await ReadAsync(await driver.PutAsJsonAsync(Url("/me/preferences"), new
        {
            vehicle = new { plate = $"16 MK {Random.Shared.Next(1000, 9999)}", trailerType = "curtainsider", capacityTons = 26 },
            adrClasses = Array.Empty<string>(),
            cargoTypes = Cargo,
            regions = Regions,
            maxDistanceKm = 1000,
        }));
        return driver;
    }

    private static JsonElement? Find(JsonElement page, string id) =>
        page.GetProperty("items").EnumerateArray().Cast<JsonElement?>().FirstOrDefault(item => item!.Value.GetProperty("id").GetString() == id);

    [Fact]
    public async Task ActiveDriver_FindsNearbyListing_WithPayout_AndWithoutAddress()
    {
        var listingId = await PublishAsync("dryFood", "curtainsider");
        using var driver = await ActiveDriverAsync();

        var response = await driver.GetAsync(Url(Query()));
        var page = await ReadAsync(response);

        Assert.True(page.GetProperty("profileReady").GetBoolean());
        var item = Find(page, listingId)!.Value;
        Assert.True(item.GetProperty("fits").GetBoolean());
        Assert.Equal(17_945m, item.GetProperty("driverPayout").GetDecimal());
        Assert.Equal("Kuzey Lojistik Ltd. Şti.", item.GetProperty("companyName").GetString());
        Assert.InRange(item.GetProperty("distanceToPickupKm").GetDouble(), 0, 5);
        Assert.DoesNotContain("Kayapa", await response.Content.ReadAsStringAsync(), StringComparison.Ordinal);
    }

    [Fact]
    public async Task Destination_And_PreferenceFilter_NarrowTheResults()
    {
        var fitting = await PublishAsync("dryFood", "curtainsider");
        var cold = await PublishAsync("coldChain", "reefer");
        using var driver = await ActiveDriverAsync();

        var matching = await ReadAsync(await driver.GetAsync(Url(Query())));
        var all = await ReadAsync(await driver.GetAsync(Url(Query("&matchOnly=false&sort=payout"))));
        var toIzmir = await ReadAsync(await driver.GetAsync(Url(Query("&destProvince=" + Uri.EscapeDataString("İzmir")))));
        var nearSincan = await ReadAsync(await driver.GetAsync(Url(Query("&destLat=39.97&destLng=32.56&destRadiusKm=25"))));
        var farAway = await ReadAsync(await driver.GetAsync(Url("/market/listings?originLat=38.42&originLng=27.14&radiusKm=50&from=" +
            Uri.EscapeDataString(At(DateTimeOffset.UtcNow)) + "&until=" + Uri.EscapeDataString(At(DateTimeOffset.UtcNow.AddDays(7))))));

        Assert.NotNull(Find(matching, fitting));
        Assert.Null(Find(matching, cold));
        var coldItem = Find(all, cold)!.Value;
        Assert.False(coldItem.GetProperty("fits").GetBoolean());
        Assert.Equal(["trailer", "cargoType"], coldItem.GetProperty("unmet").EnumerateArray().Select(e => e.GetString()));
        Assert.Null(Find(toIzmir, fitting));
        Assert.NotNull(Find(nearSincan, fitting));
        Assert.Null(Find(farAway, fitting));
    }

    [Fact]
    public async Task Detail_ShowsChecks_AndOthersAreRefused()
    {
        var listingId = await PublishAsync("dryFood", "curtainsider");
        using var driver = await ActiveDriverAsync();
        using var shipper = await SignUpAsync(factory, "shipper");
        using var pendingDriver = await SignUpAsync(factory, "driver");

        var detail = await ReadAsync(await driver.GetAsync(Url($"/market/listings/{listingId}?originLat=40.2&originLng=28.95")));
        var badSort = await driver.GetAsync(Url(Query("&sort=cheapest")));
        var missing = await driver.GetAsync(Url($"/market/listings/{Guid.NewGuid()}"));
        var fromShipper = await shipper.GetAsync(Url(Query()));
        var fromPending = await pendingDriver.GetAsync(Url(Query()));

        Assert.Equal(6, detail.GetProperty("minTransitHours").GetInt32());
        Assert.All(detail.GetProperty("checks").EnumerateArray(), c => Assert.True(c.GetProperty("ok").GetBoolean()));
        Assert.Equal("curtainsider", detail.GetProperty("driver").GetProperty("trailer").GetString());
        Assert.Equal(HttpStatusCode.BadRequest, badSort.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, missing.StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, fromShipper.StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, fromPending.StatusCode);
    }
}
