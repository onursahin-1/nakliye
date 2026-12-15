using System.Net;
using System.Net.Http.Json;
using static Nakliye.IntegrationTests.TestUsers;

namespace Nakliye.IntegrationTests;

/// <summary>UC-01 yük tercihleri gerçek veritabanıyla (dizi kolonları, tekil plaka).</summary>
public sealed class PreferencesEndpointsTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private static readonly string[] DryFood = ["dryFood"];
    private static readonly byte[] Jpeg = [0xFF, 0xD8, 0xFF, 0xE0, .. "belge"u8.ToArray()];
    private static readonly string NextYear = DateTime.UtcNow.AddYears(1).ToString("yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture);

    private static object Body(string plate, string trailer, string[] cargo, string[]? adr = null) => new
    {
        vehicle = new { plate, trailerType = trailer, capacityTons = 26 },
        adrClasses = adr ?? [],
        cargoTypes = cargo,
        regions = new[] { "marmara", "aegean" },
        maxDistanceKm = 1200,
    };

    [Fact]
    public async Task PendingDriver_SavesAndReadsPreferences()
    {
        using var driver = await SignUpAsync(factory, "driver");

        var initial = await ReadAsync(await driver.GetAsync(Url("/me/preferences")));
        Assert.Equal(System.Text.Json.JsonValueKind.Null, initial.GetProperty("vehicle").ValueKind);
        Assert.Equal("none", initial.GetProperty("adrDocument").GetProperty("state").GetString());

        var plate = Seed.UniquePlate("34 KL");
        var saved = await ReadAsync(await driver.PutAsJsonAsync(Url("/me/preferences"), Body(plate, "reefer", ["coldChain", "dryFood"])));
        Assert.Equal("reefer", saved.GetProperty("vehicle").GetProperty("trailerType").GetString());

        var again = await ReadAsync(await driver.GetAsync(Url("/me/preferences")));
        Assert.Equal(["dryFood", "coldChain"], again.GetProperty("cargoTypes").EnumerateArray().Select(e => e.GetString()));
        Assert.Equal(1200, again.GetProperty("maxDistanceKm").GetInt32());
    }

    [Fact]
    public async Task InvalidChoices_AreRejected()
    {
        using var driver = await SignUpAsync(factory, "driver");
        var plate = Seed.UniquePlate("16 MK");

        var incompatible = await driver.PutAsJsonAsync(Url("/me/preferences"), Body(plate, "curtainsider", ["coldChain"]));
        var adrWithoutDocument = await driver.PutAsJsonAsync(Url("/me/preferences"), Body(plate, "tanker", ["liquidBulk"], ["flammableLiquids"]));

        Assert.Equal(HttpStatusCode.BadRequest, incompatible.StatusCode);
        Assert.Contains("dorsesiyle taşınamaz", await incompatible.Content.ReadAsStringAsync(), StringComparison.Ordinal);
        Assert.Equal(HttpStatusCode.BadRequest, adrWithoutDocument.StatusCode);
    }

    [Fact]
    public async Task SamePlate_CannotBelongToTwoDrivers()
    {
        using var first = await SignUpAsync(factory, "driver");
        using var second = await SignUpAsync(factory, "driver");
        var plate = Seed.UniquePlate("06 AB");

        await ReadAsync(await first.PutAsJsonAsync(Url("/me/preferences"), Body(plate, "flatbed", ["oversize"])));
        var taken = await second.PutAsJsonAsync(Url("/me/preferences"), Body(plate, "flatbed", ["oversize"]));

        Assert.Equal(HttpStatusCode.Conflict, taken.StatusCode);
    }

    /// <summary>UC-01 4a uçtan uca: aktif şoför ADR ekler, yönetici onaylar, ADR sınıfları açılır.</summary>
    [Fact]
    public async Task ActiveDriver_AddsAdrLater_AndCanChooseAdrClassesAfterApproval()
    {
        using var driver = await SignUpAsync(factory, "driver");
        var id = (await ReadAsync(await driver.GetAsync(Url("/me")))).GetProperty("id").GetString()!;
        await ReadAsync(await driver.PutAsJsonAsync(Url("/me/profile"), new { fullName = "Mehmet Demir" }));
        await UploadAsync(driver, "driverLicense", NextYear, ("on.jpg", Jpeg), ("arka.jpg", Jpeg));
        await UploadAsync(driver, "src", null, ("src.jpg", Jpeg));
        await ReadAsync(await driver.PostAsync(Url("/me/submit"), null));
        using var admin = await SignInAdminAsync(factory);
        await ReadAsync(await admin.PostAsJsonAsync(Url($"/admin/applications/{id}/decision"), new
        {
            decisions = new[] { new { type = "driverLicense", approve = true }, new { type = "src", approve = true } },
        }));

        var adr = await UploadAsync(driver, "adr", NextYear, ("adr.jpg", Jpeg));
        Assert.Equal(HttpStatusCode.OK, adr.StatusCode);
        var queue = await ReadAsync(await admin.GetAsync(Url("/admin/applications")));
        var entry = queue.EnumerateArray().Single(a => a.GetProperty("userId").GetString() == id);
        Assert.Equal("documentUpdate", entry.GetProperty("kind").GetString());

        var result = await ReadAsync(await admin.PostAsJsonAsync(Url($"/admin/applications/{id}/decision"), new
        {
            decisions = new[] { new { type = "adr", approve = true } },
        }));
        Assert.Equal("active", result.GetProperty("status").GetString());

        var plate = Seed.UniquePlate("35 TR");
        var saved = await ReadAsync(await driver.PutAsJsonAsync(Url("/me/preferences"), Body(plate, "tanker", ["liquidBulk"], ["flammableLiquids"])));
        Assert.Equal("valid", saved.GetProperty("adrDocument").GetProperty("state").GetString());
        Assert.Equal(["flammableLiquids"], saved.GetProperty("adrClasses").EnumerateArray().Select(e => e.GetString()));
    }

    /// <summary>Tercih penceresindeki "Uygula · N ilan": kaydetmeden sayar, bölge seçilmezse hiçbir ilan uymaz.</summary>
    [Fact]
    public async Task Preview_CountsMatchingListings_WithoutSaving()
    {
        using var driver = await SignUpAsync(factory, "driver");
        var plate = Seed.UniquePlate("34 PV");

        var preview = await ReadAsync(await driver.PostAsJsonAsync(Url("/me/preferences/preview"), Body(plate, "curtainsider", ["dryFood", "generalPallet"])));
        var noRegion = await ReadAsync(await driver.PostAsJsonAsync(Url("/me/preferences/preview"), new
        {
            vehicle = new { plate, trailerType = "curtainsider", capacityTons = 26 },
            adrClasses = Array.Empty<string>(),
            cargoTypes = DryFood,
            regions = Array.Empty<string>(),
            maxDistanceKm = 1200,
        }));

        Assert.True(preview.GetProperty("matchingListings").GetInt32() >= 0);
        Assert.Equal(0, noRegion.GetProperty("matchingListings").GetInt32());
        var saved = await ReadAsync(await driver.GetAsync(Url("/me/preferences")));
        Assert.Equal(System.Text.Json.JsonValueKind.Null, saved.GetProperty("vehicle").ValueKind);
    }

    [Fact]
    public async Task Shipper_IsForbidden()
    {
        using var shipper = await SignUpAsync(factory, "shipper");

        Assert.Equal(HttpStatusCode.Forbidden, (await shipper.GetAsync(Url("/me/preferences"))).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await shipper.PostAsJsonAsync(Url("/me/preferences/preview"), Body("34 AB 123", "curtainsider", ["dryFood"]))).StatusCode);
    }
}
