namespace Nakliye.Infrastructure.Notifications;

/// <summary>"Notifications:Push" ayarları.</summary>
public sealed class PushOptions
{
    public const string SectionName = "Notifications:Push";

    /// <summary>"Log": bildirimleri log'a yazar (geliştirme, test). "Expo": Expo Push Service'e gönderir.</summary>
    public string Provider { get; set; } = "Log";

    /// <summary>Expo hesabında "enhanced security" açıksa erişim anahtarı; ortam değişkeninden verilir.</summary>
    public string? ExpoAccessToken { get; set; }

    /// <summary>Gönderim kuyruğunun kaç saniyede bir taranacağı.</summary>
    public int IntervalSeconds { get; set; } = 5;

    /// <summary>Arka plan gönderimi kapatılabilir (ör. entegrasyon testleri kuyruğu kendisi boşaltır).</summary>
    public bool DispatchInBackground { get; set; } = true;

    public bool UsesExpo => string.Equals(Provider, "Expo", StringComparison.OrdinalIgnoreCase);
}
