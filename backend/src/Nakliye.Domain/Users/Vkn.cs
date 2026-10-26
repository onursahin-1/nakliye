namespace Nakliye.Domain.Users;

/// <summary>
/// Vergi kimlik numarası (VKN) kontrol hanesi. Son hane, ilk 9 haneden Gelir İdaresi'nin
/// algoritmasıyla hesaplanır; yanlış yazılan bir rakam çoğunlukla burada yakalanır.
/// </summary>
public static class Vkn
{
    public const int Length = 10;

    /// <summary>10 rakamdan oluşuyor ve kontrol hanesi tutuyor mu?</summary>
    public static bool IsValid(string? value)
    {
        if (value is null || value.Length != Length || !value.All(char.IsAsciiDigit))
        {
            return false;
        }

        return CheckDigit(value) == value[9] - '0';
    }

    /// <summary>İlk 9 haneden kontrol hanesini hesaplar.</summary>
    public static int CheckDigit(string value)
    {
        ArgumentNullException.ThrowIfNull(value);
        var sum = 0;
        for (var i = 0; i < 9; i++)
        {
            var shifted = (value[i] - '0' + 9 - i) % 10;
            var weighted = shifted * (1 << (9 - i)) % 9;
            sum += shifted != 0 && weighted == 0 ? 9 : weighted;
        }

        return (10 - (sum % 10)) % 10;
    }
}
