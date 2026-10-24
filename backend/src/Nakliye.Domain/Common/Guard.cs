namespace Nakliye.Domain.Common;

/// <summary>Alan kurallarını tek satırda denetlemek için yardımcılar. Her biri ihlalde <see cref="DomainException"/> fırlatır.</summary>
public static class Guard
{
    public static void Against(bool condition, string message)
    {
        if (condition)
        {
            throw new DomainException(message);
        }
    }

    public static string NotBlank(string? value, string field, int maxLength)
    {
        Against(string.IsNullOrWhiteSpace(value), $"{field} boş olamaz.");
        var trimmed = value!.Trim();
        Against(trimmed.Length > maxLength, $"{field} en fazla {maxLength} karakter olabilir.");
        return trimmed;
    }

    public static Guid NotEmpty(Guid value, string field)
    {
        Against(value == Guid.Empty, $"{field} boş olamaz.");
        return value;
    }

    public static decimal Positive(decimal value, string field)
    {
        Against(value <= 0, $"{field} sıfırdan büyük olmalı.");
        return value;
    }

    public static void InState<TStatus>(TStatus current, TStatus expected, string action)
        where TStatus : struct, Enum
    {
        Against(!current.Equals(expected), $"'{current}' durumundayken {action} yapılamaz.");
    }
}
