using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.EntityFrameworkCore;
using Nakliye.Infrastructure;
using Nakliye.Infrastructure.Persistence;
using Scalar.AspNetCore;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddInfrastructure(builder.Configuration);
builder.Services.AddProblemDetails();
builder.Services.AddOpenApi();

// Tarayıcıdan gelen istekler (yönetici paneli, Expo web) için izinli adresler.
var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
builder.Services.AddCors(options => options.AddDefaultPolicy(policy =>
    policy.WithOrigins(allowedOrigins).AllowAnyHeader().AllowAnyMethod()));

var app = builder.Build();

if (app.Configuration.GetValue<bool>("Database:ApplyMigrationsOnStartup"))
{
    using var scope = app.Services.CreateScope();
    await scope.ServiceProvider.GetRequiredService<AppDbContext>().Database.MigrateAsync();
}

app.UseExceptionHandler();
app.UseCors();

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

await app.RunAsync();

// Entegrasyon testlerindeki WebApplicationFactory<Program> için.
public partial class Program;
