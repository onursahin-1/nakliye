using System.Security.Cryptography;
using System.Text;
using Nakliye.Application.Abstractions;

namespace Nakliye.Infrastructure.Auth;

/// <summary>
/// HMAC-SHA256 ile özetler. Anahtar veritabanında olmadığı için tablo sızsa bile
/// 6 haneli kodlar tek tek denenerek bulunamaz.
/// </summary>
public sealed class HmacSecretHasher(AuthOptions options) : ISecretHasher
{
    private readonly byte[] _key = Encoding.UTF8.GetBytes(options.HashKey);

    public string Hash(string secret) => Convert.ToHexStringLower(Compute(secret));

    public bool Verify(string secret, string hash)
    {
        byte[] expected;
        try
        {
            expected = Convert.FromHexString(hash);
        }
        catch (FormatException)
        {
            return false;
        }

        return CryptographicOperations.FixedTimeEquals(Compute(secret), expected);
    }

    private byte[] Compute(string secret) => HMACSHA256.HashData(_key, Encoding.UTF8.GetBytes(secret));
}
