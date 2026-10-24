using System.Text.RegularExpressions;
using Nakliye.Domain.Common;

namespace Nakliye.Domain.Users;

/// <summary>İşveren firma bilgisi (UC-07, FR-03). Her işveren kullanıcısının bir firması vardır.</summary>
public sealed partial class Company
{
    private Company(Guid userId, string name, string taxNumber)
    {
        UserId = userId;
        Name = name;
        TaxNumber = taxNumber;
    }

    private Company()
    {
    }

    public Guid UserId { get; private set; }

    public string Name { get; private set; } = string.Empty;

    /// <summary>10 haneli vergi kimlik numarası.</summary>
    public string TaxNumber { get; private set; } = string.Empty;

    public static Company Create(Guid shipperId, string name, string taxNumber)
    {
        var tax = (taxNumber ?? string.Empty).Trim();
        Guard.Against(!TenDigits().IsMatch(tax), "Vergi numarası 10 haneli olmalı.");
        return new Company(Guard.NotEmpty(shipperId, "İşveren"), Guard.NotBlank(name, "Firma unvanı", 200), tax);
    }

    [GeneratedRegex(@"^\d{10}$")]
    private static partial Regex TenDigits();
}
