# SonarCloud statik analiz ve kalite kapısı

Faz 1 bitti tanımında "Yeni kodun birim testi var ve SonarCloud kalite kapısı geçti" maddesi vardı, ama repoda SonarCloud
kurulu değildi. 8 Aralık 2026'da [iş akışı](../../.github/workflows/sonar.yml) eklendi; çalışması için repo sahibinin
aşağıdaki kurulumu bir kez yapması gerekiyor. Kurulum yapılana kadar iş akışı adımları atlar ve CI'ı kırmaz.

## Neden mümkün?

SonarQube Cloud'un ücretsiz planı özel repolarda 50 bin satıra kadar analiz yapıyor. Repodaki C# ve TypeScript kodu
(boş satır ve yorumlar hariç, migration dosyaları hariç) yaklaşık 37 bin satır.

## Ne analiz ediliyor?

| SonarCloud projesi | Kapsam | Kapsam raporu |
| --- | --- | --- |
| `<org>_nakliye-backend` | `backend/` (C#, .NET tarayıcısı) | Birim testlerinden OpenCover; yalnızca Domain + Application (K7 ile aynı) |
| `<org>_nakliye-web` | `mobile/src`, `admin/src` (TypeScript) | Mobil Jest lcov; panel kapsamdan muaf (kapsam aracı kurulu değil) |

## Kurulum

Organizasyon `onursahin-1`, 8 Aralık 2026'da Onur ŞAHİN açtı; SonarCloud GitHub uygulaması yalnızca `nakliye` reposuna
kurulu. Meryem CAN organizasyonda yönetici.

1. Organizasyon (repo sahibi yapar): [sonarcloud.io](https://sonarcloud.io) → GitHub ile giriş → **Create new organization**
   → hesap `onursahin-1`, *Only select repositories* → `nakliye`.
2. Projeler: `nakliye` reposu **monorepo** olarak iki projeyle içe aktarılır: `onursahin-1_nakliye-backend` ve
   `onursahin-1_nakliye-web`. Her ikisinde **Administration → Analysis Method** altında *Automatic Analysis* kapatılır
   (analizi GitHub Actions yapar).
3. **My Account → Security** altında token üretilir.
4. GitHub'da repo **Settings → Secrets and variables → Actions**:
   - *Secrets*: `SONAR_TOKEN` = token
   - *Variables*: `SONAR_ORGANIZATION` = `onursahin-1`
5. PR'da **SonarCloud** iş akışı iki işi çalıştırır; sonuç PR'a yorum olarak düşer.

## Kalite kapısı

Free planda özel kalite kapısı tanımlanamıyor; yalnızca hazır **Sonar way** kullanılabiliyor. Sonar way yeni kodda
%80 kapsam, yeni hata/güvenlik açığı olmaması, incelenmiş güvenlik noktaları ve %3'ten az tekrar ister.

**Karar (8 Aralık 2026, Meryem CAN ve Onur ŞAHİN):** Birleştirmeyi engelleyen kapsam eşiği CI'daki K7 (%70) olarak
kalır. SonarCloud kapısının kapsam koşulu bilgi amaçlıdır; PR'ı engellemez. Diğer koşullar (hata, güvenlik açığı,
güvenlik noktası, tekrar) PR incelemesinde kontrol edilir. İş akışı kapı sonucunu beklemez
(`sonar.qualitygate.wait` varsayılanı `false`), bu yüzden iş akışındaki Sonar adımı yalnızca analiz çalışmazsa
kırmızı olur. Ancak SonarCloud PR'a kendi "SonarCloud Code Analysis" kontrolünü de ekler ve kapı geçmezse bu kontrol
kırmızı görünür.

**Kapsamın ölçüldüğü yer:** Backend kapsamı yalnızca birim testlerinden (Domain ve Application) okunur; `Nakliye.Api`
ve `Nakliye.Infrastructure` kapsam hesabından çıkarılmıştır, çünkü bu katmanlar entegrasyon testleriyle doğrulanır.
Bu yüzden Application katmanına eklenen her yeni tür (kayıt, servis) birim testi olmadan gelirse yeni kod kapsamı
%0 görünür ve kontrol kırmızı olur. PR 38'de (SignalR) `RealtimeEvent` kaydı için `RealtimeEventTests` bu nedenle
eklendi.
