using System.Collections.Concurrent;
using DotNet.Testcontainers.Builders;
using DotNet.Testcontainers.Containers;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Nakliye.Application.Abstractions;
using Testcontainers.PostgreSql;

namespace Nakliye.IntegrationTests;

/// <summary>
/// API'yi gerçek bir PostgreSQL + PostGIS ve S3 uyumlu dosya deposu (SeaweedFS) konteyneriyle ayağa kaldırır.
/// Çalışması için makinede Docker açık olmalı.
/// </summary>
public sealed class ApiFactory : WebApplicationFactory<Program>, IAsyncLifetime
{
    public const string TestEncryptionKey = "dGVzdC1maWxlLWtleS0wMTIzNDU2Nzg5YWJjZGVmZ2g=";

    /// <summary>Açılışta yönetici olarak oluşturulan numara (Admin:Phones).</summary>
    public const string AdminPhone = "+905550000099";

    private const int S3Port = 8333;

    private readonly PostgreSqlContainer _database = new PostgreSqlBuilder("postgis/postgis:17-3.5-alpine")
        .WithDatabase("nakliye_test")
        .WithUsername("nakliye")
        .WithPassword("nakliye_test")
        .Build();

    private readonly IContainer _storage = new ContainerBuilder("chrislusf/seaweedfs:4.48")
        .WithResourceMapping(new FileInfo(Path.Combine(RepoRoot(), "tools", "seaweedfs", "s3.json")), "/etc/seaweedfs/")
        .WithCommand("server", "-dir=/data", "-s3", $"-s3.port={S3Port}", "-s3.config=/etc/seaweedfs/s3.json", "-volume.max=100", "-master.volumeSizeLimitMB=1024")
        .WithPortBinding(S3Port, assignRandomHostPort: true)
        .WithWaitStrategy(Wait.ForUnixContainer().UntilHttpRequestIsSucceeded(request => request
            .ForPort(S3Port)
            .ForPath("/")
            .ForStatusCodeMatching(status => (int)status < 500)))
        .Build();

    /// <summary>SMS yerine kodları burada toplar; testler kodu buradan okur.</summary>
    public CapturingSmsSender Sms { get; } = new();

    /// <summary>Telefona gidecek anlık bildirimleri toplar (FR-16).</summary>
    public CapturingPushSender Push { get; } = new();

    public string StorageUrl => $"http://{_storage.Hostname}:{_storage.GetMappedPublicPort(S3Port)}";

    public async Task InitializeAsync() => await Task.WhenAll(_database.StartAsync(), _storage.StartAsync());

    async Task IAsyncLifetime.DisposeAsync()
    {
        await _database.DisposeAsync();
        await _storage.DisposeAsync();
        await base.DisposeAsync();
    }

    /// <summary>Depo kimliği docker-compose ile aynı dosyadan okunur.</summary>
    private static string RepoRoot()
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        while (dir is not null && !File.Exists(Path.Combine(dir.FullName, "docker-compose.yml")))
        {
            dir = dir.Parent;
        }

        return dir?.FullName ?? throw new InvalidOperationException("Repo kökü (docker-compose.yml) bulunamadı.");
    }

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");
        builder.UseSetting("ConnectionStrings:Database", _database.GetConnectionString());
        builder.UseSetting("Database:ApplyMigrationsOnStartup", "true");
        builder.UseSetting("Auth:SigningKey", "test-signing-key-0123456789abcdef0123456789");
        builder.UseSetting("Auth:HashKey", "test-hash-key-0123456789abcdef0123456789");
        builder.UseSetting("Auth:OtpRequestsPerMinute", "1000");
        builder.UseSetting("Storage:ServiceUrl", StorageUrl);
        builder.UseSetting("Storage:EncryptionKey", TestEncryptionKey);
        builder.UseSetting("Admin:Phones:0", AdminPhone);

        // Gönderim kuyruğunu testler kendisi boşaltır (zamanlamaya bağlı kalmasın).
        builder.UseSetting("Notifications:Push:DispatchInBackground", "false");
        builder.UseSetting("Deadlines:SweepInBackground", "false");

        // Test sunucusu HTTP üzerinden çağrılır; HTTPS yönlendirmesi ayrı testte denetlenir (SecurityHeadersTests).
        builder.UseSetting("Security:RequireHttps", "false");

        // Testler dış servise (OSRM) bağlı kalmasın; mesafe kuş uçuşu tahminle hesaplanır.
        builder.UseSetting("Routing:Provider", "StraightLine");
        builder.ConfigureTestServices(services =>
        {
            services.AddSingleton<ISmsSender>(Sms);
            services.AddSingleton<IPushSender>(Push);
        });
    }
}

public sealed class CapturingPushSender : IPushSender
{
    private readonly ConcurrentQueue<PushMessage> _sent = new();

    public IReadOnlyList<PushMessage> Sent => [.. _sent];

    public Task<PushSendResult> SendAsync(IReadOnlyList<PushMessage> messages, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(messages);
        foreach (var message in messages)
        {
            _sent.Enqueue(message);
        }

        return Task.FromResult(new PushSendResult([]));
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
