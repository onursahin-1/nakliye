using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Nakliye.Application.Abstractions;
using Nakliye.Infrastructure.Payments;
using Nakliye.Infrastructure.Persistence;
using Nakliye.Infrastructure.Time;

namespace Nakliye.Infrastructure;

public static class DependencyInjection
{
    public const string ConnectionStringName = "Database";
    public const string ReadyTag = "ready";

    public static IServiceCollection AddInfrastructure(this IServiceCollection services, IConfiguration configuration)
    {
        var connectionString = configuration.GetConnectionString(ConnectionStringName)
            ?? throw new InvalidOperationException($"'ConnectionStrings:{ConnectionStringName}' ayarı eksik.");

        services.AddDbContext<AppDbContext>(options =>
            options.UseNpgsql(connectionString, npgsql => npgsql.UseNetTopologySuite()));

        services.AddSingleton(TimeProvider.System);
        services.AddSingleton<IClock, SystemClock>();
        services.AddSingleton<IPaymentService, FakePaymentService>();

        services.AddHealthChecks()
            .AddDbContextCheck<AppDbContext>("database", tags: [ReadyTag]);

        return services;
    }
}
