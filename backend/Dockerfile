# --- derleme ---
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

# Önce yalnızca proje dosyaları: paket geri yükleme katmanı önbellekte kalır.
COPY Directory.Build.props Directory.Packages.props CodeMetricsConfig.txt .editorconfig ./
COPY src/Nakliye.Domain/Nakliye.Domain.csproj src/Nakliye.Domain/
COPY src/Nakliye.Application/Nakliye.Application.csproj src/Nakliye.Application/
COPY src/Nakliye.Infrastructure/Nakliye.Infrastructure.csproj src/Nakliye.Infrastructure/
COPY src/Nakliye.Api/Nakliye.Api.csproj src/Nakliye.Api/
RUN dotnet restore src/Nakliye.Api/Nakliye.Api.csproj

COPY src/ src/
RUN dotnet publish src/Nakliye.Api/Nakliye.Api.csproj -c Release -o /app --no-restore

# --- çalışma ---
FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app
COPY --from=build /app .
ENV ASPNETCORE_HTTP_PORTS=8080
EXPOSE 8080
USER $APP_UID
ENTRYPOINT ["dotnet", "Nakliye.Api.dll"]
