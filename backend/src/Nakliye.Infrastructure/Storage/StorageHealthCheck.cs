using Microsoft.Extensions.Diagnostics.HealthChecks;

namespace Nakliye.Infrastructure.Storage;

/// <summary>/health/ready dosya deposuna da bakar: belge yükleme çalışmıyorsa API "hazır" sayılmaz.</summary>
internal sealed class StorageHealthCheck(S3FileStorage storage) : IHealthCheck
{
    public async Task<HealthCheckResult> CheckHealthAsync(HealthCheckContext context, CancellationToken cancellationToken = default) =>
        await storage.IsReachableAsync(cancellationToken)
            ? HealthCheckResult.Healthy()
            : HealthCheckResult.Unhealthy("Dosya deposuna ulaşılamıyor.");
}
