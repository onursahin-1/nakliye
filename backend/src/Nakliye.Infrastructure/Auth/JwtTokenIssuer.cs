using System.Buffers.Text;
using System.Globalization;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;
using Nakliye.Application.Abstractions;
using Nakliye.Domain.Users;

namespace Nakliye.Infrastructure.Auth;

public sealed class JwtTokenIssuer(AuthOptions options) : ITokenIssuer
{
    public const string RoleClaim = "role";
    public const string StatusClaim = "status";
    public const string PhoneClaim = "phone";

    private readonly JsonWebTokenHandler _handler = new();
    private readonly SigningCredentials _credentials = new(CreateKey(options), SecurityAlgorithms.HmacSha256);

    /// <summary>API'nin JwtBearer doğrulaması ve kayıt bileti okuma için ortak ayarlar.</summary>
    public static TokenValidationParameters CreateValidationParameters(AuthOptions options, string audience)
    {
        ArgumentNullException.ThrowIfNull(options);
        return new TokenValidationParameters
        {
            ValidIssuer = options.Issuer,
            ValidAudience = audience,
            IssuerSigningKey = CreateKey(options),
            ValidAlgorithms = [SecurityAlgorithms.HmacSha256],
            ClockSkew = TimeSpan.FromSeconds(30),
            NameClaimType = JwtRegisteredClaimNames.Sub,
            RoleClaimType = RoleClaim,
        };
    }

    public AccessToken IssueAccessToken(User user, DateTimeOffset now)
    {
        ArgumentNullException.ThrowIfNull(user);
        var expires = now.AddMinutes(options.AccessTokenMinutes);
        var claims = new Dictionary<string, object>
        {
            [JwtRegisteredClaimNames.Sub] = user.Id.ToString(),
            [RoleClaim] = ToClaimValue(user.Role),
            [StatusClaim] = ToClaimValue(user.Status),
        };

        return new AccessToken(Create(options.Audience, claims, now, expires), expires);
    }

    public string IssueRegistrationToken(string phone, DateTimeOffset now)
    {
        var claims = new Dictionary<string, object> { [PhoneClaim] = phone };
        return Create(options.Audience + AuthOptions.RegistrationAudienceSuffix, claims, now, now.AddMinutes(options.RegistrationTokenMinutes));
    }

    public async Task<string?> ReadRegistrationTokenAsync(string token)
    {
        if (string.IsNullOrWhiteSpace(token))
        {
            return null;
        }

        var parameters = CreateValidationParameters(options, options.Audience + AuthOptions.RegistrationAudienceSuffix);
        var result = await _handler.ValidateTokenAsync(token, parameters);
        return result.IsValid && result.Claims.TryGetValue(PhoneClaim, out var phone) ? phone as string : null;
    }

    public string CreateRefreshTokenValue() => Base64Url.EncodeToString(RandomNumberGenerator.GetBytes(32));

    /// <summary>"PendingApproval" → "pendingApproval": mobil ve JSON yanıtlarıyla aynı yazım.</summary>
    public static string ToClaimValue<TEnum>(TEnum value)
        where TEnum : struct, Enum
    {
        var name = value.ToString();
        return char.ToLower(name[0], CultureInfo.InvariantCulture) + name[1..];
    }

    private static SymmetricSecurityKey CreateKey(AuthOptions options) => new(Encoding.UTF8.GetBytes(options.SigningKey));

    private string Create(string audience, Dictionary<string, object> claims, DateTimeOffset now, DateTimeOffset expires) =>
        _handler.CreateToken(new SecurityTokenDescriptor
        {
            Issuer = options.Issuer,
            Audience = audience,
            Claims = claims,
            IssuedAt = now.UtcDateTime,
            NotBefore = now.UtcDateTime,
            Expires = expires.UtcDateTime,
            SigningCredentials = _credentials,
        });

    /// <summary>Doğrulanmış bir erişim token'ından kullanıcı kimliğini okur.</summary>
    public static Guid? ReadUserId(ClaimsPrincipal principal)
    {
        ArgumentNullException.ThrowIfNull(principal);
        return Guid.TryParse(principal.FindFirstValue(JwtRegisteredClaimNames.Sub), out var id) ? id : null;
    }
}
