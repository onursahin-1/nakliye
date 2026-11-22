using System.Text.Json;
using System.Text.Json.Serialization;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.EntityFrameworkCore;
using Nakliye.Api.Endpoints;
using Nakliye.Api.Errors;
using Nakliye.Api.Security;
using Nakliye.Infrastructure;
using Nakliye.Infrastructure.Auth;
using Nakliye.Infrastructure.Persistence;
using Scalar.AspNetCore;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddInfrastructure(builder.Configuration, builder.Environment);
builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<AppExceptionHandler>();
builder.Services.AddOpenApi();

// Enum'lar JSON'da metin olarak gider: "driver", "pendingApproval".
builder.Services.ConfigureHttpJsonOptions(options =>
    options.SerializerOptions.Converters.Add(new JsonStringEnumConverter(JsonNamingPolicy.CamelCase, allowIntegerValues: false)));

// Erişim token'ı doğrulaması (R6). Kayıt bileti farklı hedef kitleyle imzalandığı için burada geçmez.
var authOptions = DependencyInjection.ReadAuthOptions(builder.Configuration);
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.MapInboundClaims = false;
        options.TokenValidationParameters = JwtTokenIssuer.CreateValidationParameters(authOptions, authOptions.Audience);

        // Askıya alınan veya silinen hesabın token'ı süresi dolmadan da reddedilir.
        options.Events = new JwtBearerEvents
        {
            OnTokenValidated = async context =>
            {
                var userId = context.Principal is null ? null : JwtTokenIssuer.ReadUserId(context.Principal);
                var check = context.HttpContext.RequestServices.GetRequiredService<AccountStatusCheck>();
                if (userId is null || !await check.CanUseApiAsync(userId.Value, context.HttpContext.RequestAborted))
                {
                    context.Fail("Hesap kullanıma kapalı.");
                }
            },
        };
    });
builder.Services.AddAuthorization(options =>
    options.AddPolicy(AdminEndpoints.AdminPolicy, policy => policy.RequireAuthenticatedUser().RequireRole("admin")));

// Kod isteme/doğrulama için IP başına dakikalık sınır (R7: SMS bombardımanı ve kaba kuvvet denemesi).
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy(AuthEndpoints.OtpRateLimitPolicy, context =>
        RateLimitPartition.GetFixedWindowLimiter(
            context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = authOptions.OtpRequestsPerMinute,
                Window = TimeSpan.FromMinutes(1),
                QueueLimit = 0,
            }));
});

// Tarayıcıdan gelen istekler (yönetici paneli, Expo web) için izinli adresler.
var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
builder.Services.AddCors(options => options.AddDefaultPolicy(policy =>
    policy.WithOrigins(allowedOrigins).AllowAnyHeader().AllowAnyMethod()));

// NFR-02: geliştirme dışında tüm trafik TLS ile (HTTP → HTTPS yönlendirme ve HSTS).
var requireHttps = builder.Configuration.GetValue("Security:RequireHttps", !builder.Environment.IsDevelopment());

// TLS'i bir ters vekil (reverse proxy) sonlandırıyorsa vekilin X-Forwarded-* başlıklarına güvenilir. Bu yalnızca ayarla
// açılır: vekil yokken bu başlıklara güvenmek, istemcinin IP'sini taklit edip kod isteme sınırını (R7) aşmasına izin verir.
var trustProxy = builder.Configuration.GetValue("Security:TrustForwardedHeaders", false);
builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    options.KnownIPNetworks.Clear();
    options.KnownProxies.Clear();
});
builder.Services.AddHsts(options =>
{
    options.MaxAge = TimeSpan.FromDays(365);
    options.IncludeSubDomains = true;
});

var app = builder.Build();

if (app.Configuration.GetValue<bool>("Database:ApplyMigrationsOnStartup"))
{
    using var scope = app.Services.CreateScope();
    await scope.ServiceProvider.GetRequiredService<AppDbContext>().Database.MigrateAsync();
}

// Ayardaki numaraları yönetici hesabı olarak oluşturur (UC-08).
await AdminSeeding.RunAsync(app.Services, app.Configuration, CancellationToken.None);

if (trustProxy)
{
    app.UseForwardedHeaders();
}

app.UseExceptionHandler();
app.UseMiddleware<SecurityHeadersMiddleware>();
if (requireHttps)
{
    app.UseHsts();
    app.UseHttpsRedirection();
}

app.UseCors();
app.UseAuthentication();
app.UseAuthorization();
app.UseRateLimiter();

if (app.Environment.IsDevelopment())
{
    // OpenAPI belgesi: /openapi/v1.json · etkileşimli arayüz: /scalar
    app.MapOpenApi();
    app.MapScalarApiReference();
}

// Uygulama ayakta mı (bağımlılıklara bakmaz).
app.MapHealthChecks("/health/live", new HealthCheckOptions { Predicate = _ => false });

// İstek almaya hazır mı (veritabanı bağlantısı dahil).
app.MapHealthChecks("/health/ready", new HealthCheckOptions
{
    Predicate = check => check.Tags.Contains(DependencyInjection.ReadyTag),
});

app.MapAuthEndpoints();
app.MapOnboardingEndpoints();
app.MapAdminEndpoints();
app.MapAdminAccountEndpoints();
app.MapPreferencesEndpoints();
app.MapListingEndpoints();
app.MapMarketEndpoints();
app.MapMatchingEndpoints();
app.MapDeliveryEndpoints();
app.MapRatingEndpoints();
app.MapDisputeEndpoints();
app.MapMessageEndpoints();
app.MapNotificationEndpoints();

await app.RunAsync();

// Entegrasyon testlerindeki WebApplicationFactory<Program> için.
public partial class Program;
