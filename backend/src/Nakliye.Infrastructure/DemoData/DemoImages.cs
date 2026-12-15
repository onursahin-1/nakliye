using System.Buffers.Binary;
using System.IO.Compression;
using System.Text;
using Nakliye.Domain.Users;

namespace Nakliye.Infrastructure.DemoData;

/// <summary>
/// Örnek veriler için yer tutucu görseller (PNG). Gerçek belge ya da fotoğraf değildir; belge ve fotoğraf ekranlarının
/// boş kalmaması için türüne göre farklı renkte, belge kartına benzeyen basit bir resim üretir. Dış kütüphane kullanmaz.
/// </summary>
internal static class DemoImages
{
    public const string ContentType = "image/png";

    private const int Width = 480;
    private const int Height = 300;

    /// <summary>Belge görseli; ön yüz (0) ve arka yüz (1) farklı tonda.</summary>
    public static byte[] Document(DocumentType type, int index)
    {
        var accent = type switch
        {
            DocumentType.DriverLicense => (R: 200, G: 70, B: 90),
            DocumentType.Src => (R: 40, G: 110, B: 190),
            DocumentType.Adr => (R: 235, G: 140, B: 20),
            _ => (R: 60, G: 140, B: 90),
        };
        return Card(accent, index == 0 ? (R: 246, G: 244, B: 238) : (R: 226, G: 228, B: 232));
    }

    /// <summary>Yükleme, teslim ya da itiraz fotoğrafı yerine geçen görsel.</summary>
    public static byte[] Photo(int variant) => Card(
        (variant % 3) switch
        {
            0 => (R: 30, G: 60, B: 90),
            1 => (R: 90, G: 70, B: 40),
            _ => (R: 70, G: 90, B: 60),
        },
        (R: 205, G: 214, B: 222));

    private static byte[] Card((int R, int G, int B) accent, (int R, int G, int B) paper)
    {
        // Her satır: filtre baytı (0) + RGB pikseller.
        var stride = 1 + (Width * 3);
        var raw = new byte[stride * Height];
        for (var y = 0; y < Height; y++)
        {
            for (var x = 0; x < Width; x++)
            {
                var color = ColorAt(x, y, accent, paper);
                var offset = (y * stride) + 1 + (x * 3);
                raw[offset] = (byte)color.R;
                raw[offset + 1] = (byte)color.G;
                raw[offset + 2] = (byte)color.B;
            }
        }

        return Encode(raw);
    }

    /// <summary>Üst bant, fotoğraf kutusu ve yazı satırlarını andıran çizgiler.</summary>
    private static (int R, int G, int B) ColorAt(int x, int y, (int R, int G, int B) accent, (int R, int G, int B) paper)
    {
        if (IsFrame(x, y))
        {
            return accent;
        }

        if (IsPhotoBox(x, y))
        {
            return ((accent.R / 2) + 90, (accent.G / 2) + 90, (accent.B / 2) + 90);
        }

        return IsTextLine(x, y) ? (150, 150, 155) : paper;
    }

    /// <summary>Kenarlık ve üst bant.</summary>
    private static bool IsFrame(int x, int y) => x < 6 || y < 56 || x >= Width - 6 || y >= Height - 6;

    private static bool IsPhotoBox(int x, int y) => x is >= 28 and < 128 && y is >= 84 and < 214;

    private static bool IsTextLine(int x, int y) => x is >= 152 and < 440 && y is >= 92 and < 232 && (y - 92) % 28 < 10;

    private static byte[] Encode(byte[] raw)
    {
        using var png = new MemoryStream();
        png.Write([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);

        var header = new byte[13];
        BinaryPrimitives.WriteInt32BigEndian(header, Width);
        BinaryPrimitives.WriteInt32BigEndian(header.AsSpan(4), Height);
        header[8] = 8; // bit derinliği
        header[9] = 2; // RGB
        WriteChunk(png, "IHDR", header);

        using (var compressed = new MemoryStream())
        {
            using (var zlib = new ZLibStream(compressed, CompressionLevel.Optimal, leaveOpen: true))
            {
                zlib.Write(raw);
            }

            WriteChunk(png, "IDAT", compressed.ToArray());
        }

        WriteChunk(png, "IEND", []);
        return png.ToArray();
    }

    private static void WriteChunk(Stream output, string type, byte[] data)
    {
        Span<byte> length = stackalloc byte[4];
        BinaryPrimitives.WriteInt32BigEndian(length, data.Length);
        output.Write(length);

        var typeBytes = Encoding.ASCII.GetBytes(type);
        output.Write(typeBytes);
        output.Write(data);

        Span<byte> crc = stackalloc byte[4];
        BinaryPrimitives.WriteUInt32BigEndian(crc, Crc32(typeBytes, data));
        output.Write(crc);
    }

    private static uint Crc32(byte[] type, byte[] data)
    {
        var crc = 0xFFFFFFFFu;
        crc = Update(crc, type);
        crc = Update(crc, data);
        return crc ^ 0xFFFFFFFFu;
    }

    private static uint Update(uint crc, byte[] bytes)
    {
        foreach (var b in bytes)
        {
            crc ^= b;
            for (var bit = 0; bit < 8; bit++)
            {
                crc = (crc & 1) != 0 ? 0xEDB88320u ^ (crc >> 1) : crc >> 1;
            }
        }

        return crc;
    }
}
