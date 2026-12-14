using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Hosting;
using Nakliye.Application.Abstractions;
using Nakliye.Application.Accounts;
using Nakliye.Application.Admin;
using Nakliye.Application.Auth;
using Nakliye.Application.Delivery;
using Nakliye.Application.Disputes;
using Nakliye.Application.Onboarding;
using Nakliye.Application.Listings;
using Nakliye.Application.Market;
using Nakliye.Application.Matching;
using Nakliye.Application.Messaging;
using Nakliye.Application.Notifications;
using Nakliye.Application.Preferences;
using Nakliye.Application.Profiles;
using Nakliye.Application.Ratings;
using Nakliye.Infrastructure.Auth;
using Nakliye.Infrastructure.Storage;
using Nakliye.Infrastructure.Notifications;
using Nakliye.Infrastructure.Payments;
using Nakliye.Infrastructure.Persistence;
using Nakliye.Infrastructure.Places;
using Nakliye.Infrastructure.Realtime;
using Nakliye.Infrastructure.Pricing;
using Nakliye.Infrastructure.Routing;
using Nakliye.Infrastructure.Scheduling;
using Nakliye.Infrastructure.Time;

namespace Nakliye.Infrastructure;

public static class DependencyInjection
{
    public const string ConnectionStringName = "Database";
    public const string ReadyTag = "ready";

    public static IServiceCollection AddInfrastructure(this IServiceCollection services, IConfiguration configuration, IHostEnvironment environment)
    {
        ArgumentNullException.ThrowIfNull(environment);

        var connectionString = configuration.GetConnectionString(ConnectionStringName)
            ?? throw new InvalidOperationException($"'ConnectionStrings:{ConnectionStringName}' ayarı eksik.");

        // Anlık sinyal kanalı: API kendi SignalR uygulamasını kaydeder; diğer yerlerde boş kanal kullanılır.
        services.TryAddSingleton<IRealtimeSignal, NullRealtimeSignal>();
        services.AddScoped<RealtimeSignalInterceptor>();
        services.AddDbContext<AppDbContext>((provider, options) => options
            .UseNpgsql(connectionString, npgsql => npgsql.UseNetTopologySuite())
            .AddInterceptors(provider.GetRequiredService<RealtimeSignalInterceptor>()));

        services.AddSingleton(TimeProvider.System);
        services.AddSingleton<IClock, SystemClock>();
        services.AddSingleton<IPaymentService, FakePaymentService>();

        services.AddScoped<IUserRepository, UserRepository>();
        services.AddScoped<IOtpChallengeRepository, OtpChallengeRepository>();
        services.AddScoped<IRefreshTokenRepository, RefreshTokenRepository>();
        services.AddScoped<IUnitOfWork, UnitOfWork>();
        services.AddScoped<IDocumentRepository, DocumentRepository>();
        services.AddScoped<ICompanyRepository, CompanyRepository>();
        services.AddScoped<IDocumentReviewRepository, DocumentReviewRepository>();
        services.AddScoped<IAccountRepository, AccountRepository>();
        services.AddScoped<IVehicleRepository, VehicleRepository>();
        services.AddScoped<AccountAdminService>();
        services.AddScoped<AccountStatusCheck>();
        services.AddScoped<OnboardingService>();
        services.AddScoped<PreferencesService>();
        services.AddScoped<IListingRepository, ListingRepository>();
        services.AddSingleton<IPlaceDirectory, EmbeddedPlaceDirectory>();
        AddRouting(services, configuration);
        services.AddSingleton((configuration.GetSection(PricingOptions.SectionName).Get<PricingOptions>() ?? new PricingOptions()).ToSettings());
        services.AddScoped<ListingService>();
        services.AddScoped<IMarketQuery, MarketQuery>();
        services.AddScoped<MarketService>();
        services.AddScoped<IJobRequestRepository, JobRequestRepository>();
        services.AddScoped<IJobRepository, JobRepository>();
        services.AddScoped<JobRequestService>();
        services.AddScoped<MatchService>();
        services.AddScoped<OfferService>();
        services.AddScoped<JobService>();
        services.AddScoped<DeliveryService>();
        services.AddScoped<IRatingRepository, RatingRepository>();
        services.AddScoped<RatingService>();
        services.AddScoped<ProfileService>();
        services.AddScoped<DisputeService>();
        services.AddScoped<IMessageRepository, MessageRepository>();
        services.AddScoped<MessageService>();
        services.AddScoped<AdminReviewService>();
        services.AddScoped<IAdminSummaryQuery, AdminSummaryQuery>();
        services.AddScoped<AdminSummaryService>();
        services.AddScoped<AdminProvisioning>();

        AddNotifications(services, configuration);

        var deadlines = configuration.GetSection(DeadlineOptions.SectionName).Get<DeadlineOptions>() ?? new DeadlineOptions();
        services.AddSingleton(deadlines);
        services.AddScoped<DeadlineSweeper>();
        if (deadlines.SweepInBackground)
        {
            services.AddHostedService<DeadlineWorker>();
        }

        AddStorage(services, configuration, environment);

        AddAuth(services, configuration, environment);

        services.AddHealthChecks()
            .AddDbContextCheck<AppDbContext>("database", tags: [ReadyTag])
            .AddCheck<StorageHealthCheck>("storage", tags: [ReadyTag]);

        return services;
    }

    /// <summary>"Auth" ayarlarını okur, doğrular ve UC-07 servislerini kaydeder.</summary>
    public static AuthOptions ReadAuthOptions(IConfiguration configuration)
    {
        var options = configuration.GetSection(AuthOptions.SectionName).Get<AuthOptions>() ?? new AuthOptions();
        options.Validate();
        return options;
    }

    /// <summary>FR-06: yol mesafesi. "Osrm" seçiliyse karayolu mesafesi, değilse kuş uçuşu × 1,25 (NFR-08).</summary>
    private static void AddRouting(IServiceCollection services, IConfiguration configuration)
    {
        var options = configuration.GetSection(RoutingOptions.SectionName).Get<RoutingOptions>() ?? new RoutingOptions();
        services.AddSingleton(options);
        if (options.UsesOsrm)
        {
            services.AddMemoryCache();
            services.AddHttpClient<IRouteDistance, OsrmRouteDistance>(client => client.Timeout = TimeSpan.FromSeconds(10));
        }
        else
        {
            services.AddSingleton<IRouteDistance, StraightLineRouteDistance>();
        }
    }

    /// <summary>FR-16: bildirim kutusu, gönderim kuyruğu ve sağlayıcı (NFR-08).</summary>
    private static void AddNotifications(IServiceCollection services, IConfiguration configuration)
    {
        var options = configuration.GetSection(PushOptions.SectionName).Get<PushOptions>() ?? new PushOptions();
        services.AddSingleton(options);
        services.AddScoped<INotificationRepository, NotificationRepository>();
        services.AddScoped<IPushDeviceRepository, PushDeviceRepository>();
        services.AddScoped<Notifier>();
        services.AddScoped<FittingDrivers>();
        services.AddScoped<NotificationService>();
        services.AddScoped<PushDispatcher>();
        if (options.UsesExpo)
        {
            services.AddHttpClient<IPushSender, ExpoPushSender>(client => client.Timeout = TimeSpan.FromSeconds(15));
        }
        else
        {
            services.AddSingleton<IPushSender, LoggingPushSender>();
        }

        if (options.DispatchInBackground)
        {
            services.AddHostedService<PushDispatchWorker>();
        }
    }

    private static void AddStorage(IServiceCollection services, IConfiguration configuration, IHostEnvironment environment)
    {
        var options = configuration.GetSection(StorageOptions.SectionName).Get<StorageOptions>() ?? new StorageOptions();
        options.ShowErrorDetails = environment.IsDevelopment();
        var key = options.ReadEncryptionKey();
        services.AddSingleton(options);
        services.AddSingleton<S3FileStorage>();
        services.AddSingleton<IFileStorage>(provider => new EncryptedFileStorage(provider.GetRequiredService<S3FileStorage>(), key));
    }

    private static void AddAuth(IServiceCollection services, IConfiguration configuration, IHostEnvironment environment)
    {
        var options = ReadAuthOptions(configuration);
        services.AddSingleton(options);
        services.AddSingleton(new AuthSettings(
            ResendCooldown: TimeSpan.FromSeconds(options.ResendCooldownSeconds),
            RefreshTokenLifetime: TimeSpan.FromDays(options.RefreshTokenDays),
            AdminSessionLifetime: TimeSpan.FromHours(options.AdminSessionHours),
            ExposeOtpCode: options.ExposeOtpInResponse && environment.IsDevelopment()));

        services.AddSingleton<ISecretHasher, HmacSecretHasher>();
        services.AddSingleton<ITokenIssuer, JwtTokenIssuer>();
        services.AddSingleton<IOtpCodeGenerator, RandomOtpCodeGenerator>();
        services.AddSingleton<ISmsSender, LoggingSmsSender>();
        services.AddScoped<AuthService>();
    }
}
