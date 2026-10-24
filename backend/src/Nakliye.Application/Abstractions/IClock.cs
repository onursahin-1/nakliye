namespace Nakliye.Application.Abstractions;

/// <summary>Şimdiki zaman. Testlerde sabit bir saatle değiştirilebilsin diye arayüz arkasında.</summary>
public interface IClock
{
    DateTimeOffset UtcNow { get; }
}
