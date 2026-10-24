using System.Collections.Concurrent;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Nakliye.Application.Abstractions;
using Testcontainers.PostgreSql;

namespace Nakliye.IntegrationTests;

/// <summary>
/// API'yi gerçek bir PostgreSQL + PostGIS konteyneriyle ayağa kaldırır.
/// Çalışması için makinede Docker açık olmalı.
/// </summary>
public sealed class ApiFactory : WebApplicationFactory<Program>, IAsyncLifetime
{
    private readonly PostgreSqlContainer _database = new PostgreSqlBuilder("postgis/postgis:17-3.5-alpine")
        .WithDatabase("nakliye_test")
        .WithUsername("nakliye")
        .WithPassword("nakliye_test")
        .Build();

    /// <summary>SMS yerine kodları burada toplar; testler kodu buradan okur.</summary>
    public CapturingSmsSender Sms { get; } = new();

    public string ConnectionString => _database.GetConnectionString();

    public async Task InitializeAsync() => await _database.StartAsync();

    async Task IAsyncLifetime.DisposeAsync()
    {
        await _database.DisposeAsync();
        await base.DisposeAsync();
    }

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");
        builder.UseSetting("ConnectionStrings:Database", _database.GetConnectionString());
        builder.UseSetting("Database:ApplyMigrationsOnStartup", "true");
        builder.UseSetting("Auth:SigningKey", "test-signing-key-0123456789abcdef0123456789");
        builder.UseSetting("Auth:HashKey", "test-hash-key-0123456789abcdef0123456789");
        builder.UseSetting("Auth:OtpRequestsPerMinute", "1000");
        builder.ConfigureTestServices(services => services.AddSingleton<ISmsSender>(Sms));
    }
}

public sealed class CapturingSmsSender : ISmsSender
{
    private readonly ConcurrentDictionary<string, string> _lastCodes = new();

    public string LastCodeFor(string phone) => _lastCodes[phone];

    public Task SendOtpAsync(string phone, string code, CancellationToken cancellationToken)
    {
        _lastCodes[phone] = code;
        return Task.CompletedTask;
    }
}
