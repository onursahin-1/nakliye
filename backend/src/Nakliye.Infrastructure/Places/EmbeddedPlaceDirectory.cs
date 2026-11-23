using System.Text.Json;
using System.Text.Json.Serialization;
using Nakliye.Application.Abstractions;
using Nakliye.Domain.Freight;

namespace Nakliye.Infrastructure.Places;

/// <summary>
/// İl ve ilçe listesi uygulamanın içinde gömülü bir JSON dosyasından okunur (turkiye-ilceler.json; kaynak dosyanın
/// içinde yazılı). Harita servisi veya API anahtarı gerekmez. İlçe kimliği: il plaka kodu × 100 + ildeki sırası.
/// </summary>
public sealed class EmbeddedPlaceDirectory : IPlaceDirectory
{
    private const string ResourceName = "Nakliye.Infrastructure.Places.turkiye-ilceler.json";

    private static readonly JsonSerializerOptions Options = new()
    {
        PropertyNameCaseInsensitive = true,
        Converters = { new JsonStringEnumConverter() },
    };

    private readonly Dictionary<int, District> byId;

    public EmbeddedPlaceDirectory()
    {
        using var stream = typeof(EmbeddedPlaceDirectory).Assembly.GetManifestResourceStream(ResourceName)
            ?? throw new InvalidOperationException($"Gömülü kaynak bulunamadı: {ResourceName}");
        var file = JsonSerializer.Deserialize<PlaceFile>(stream, Options)
            ?? throw new InvalidOperationException("İl/ilçe dosyası okunamadı.");

        Provinces = file.Provinces
            .Select(p => new Province(
                p.Code,
                p.Name,
                p.Districts.Select((d, index) => new District((p.Code * 100) + index + 1, d.Name, p.Code, p.Name, d.Lat, d.Lon, d.Region)).ToList()))
            .ToList();
        byId = Provinces.SelectMany(p => p.Districts).ToDictionary(d => d.Id);
    }

    public IReadOnlyList<Province> Provinces { get; }

    public District? FindDistrict(int districtId) => byId.GetValueOrDefault(districtId);

    private sealed record PlaceFile(IReadOnlyList<ProvinceRow> Provinces);

    private sealed record ProvinceRow(int Code, string Name, IReadOnlyList<DistrictRow> Districts);

    private sealed record DistrictRow(string Name, double Lat, double Lon, Region Region);
}
