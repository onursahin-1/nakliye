# DIR kaydı: SignalR ile anlık olay kanalı

- **Tarih:** 9 Aralık 2026
- **YZ aracı:** Claude (Anthropic), model Claude Opus 5.5, ajan modunda
- **Kullanan:** Meryem CAN
- **Dal:** `feature/UC-13-signalr-anlik-bildirim`

## Ne için kullanıldı?

Faz 1 mimarisinde gerçek zamanlı güncelleme için SignalR öngörülmüştü; uygulama şimdiye kadar listeleri 30 saniyede
bir yokluyordu (devir notu, madde 1). Bu çalışmayla sunucu, kayıt veritabanına yazıldıktan sonra ilgili kullanıcıya
"verin değişti" sinyali gönderir; uygulama sinyali alınca ilgili listeyi hemen yeniden ister.

| Dosya | Yapılan |
| --- | --- |
| `Application/Abstractions/RealtimeAbstractions.cs` | `IRealtimeSignal` ve içeriksiz olay kaydı (kullanıcı, tür, iş kimliği) |
| `Infrastructure/Realtime/RealtimeSignalInterceptor.cs` | EF Core kayıt kesicisi: yeni bildirim sahibine, yeni mesaj alıcısına sinyal. İşlem (transaction) içindeyse commit'ten sonra gider, geri alınırsa gitmez. Sinyal hatası isteği bozmaz, log'a yazılır |
| `Api/Realtime/*`, `Program.cs` | `/hubs/olaylar` hub'ı (`[Authorize]`), kullanıcı kimliği token'daki `sub`; WebSocket için token yalnızca bu yolda `access_token` sorgu parametresinden okunur |
| `mobile/src/features/realtime/*` | Ek paket olmadan düz WebSocket ile SignalR JSON protokolü (el sıkışma, ping, kapatma); kopunca 1–30 sn artan aralıkla yeniden bağlanma; sinyale göre TanStack Query önbelleğini yenileme |
| `notifications/api.ts`, `matching/useMatching.ts`, `messaging/api.ts` | Kanal açıkken yoklama 2 dakikaya iner (yedek); kapalıyken eskisi gibi 30 sn / 10 sn |
| `tests/…/MatchingEndpointsTests.Realtime.cs`, `mobile/src/features/realtime/__tests__/` | TC-75 |

## Kararlar

- **Sinyal içerik taşımaz** (NFR-03): yalnızca `{ kind: "notification" | "message", jobId }`. Ayrıntı her zamanki
  uçlardan, kullanıcının kendi yetkisiyle alınır (R2).
- **Mobilde `@microsoft/signalr` paketi kullanılmadı:** paket `ws`, `node-fetch`, `eventsource` gibi Node bağımlılıkları
  getiriyor; K8 bağımlılık denetimini (8 Aralık'ta `ws` açığı) yeniden riske atmamak için protokolün gereken küçük kısmı
  (`protocol.ts`, ~70 satır) yazıldı ve birim testiyle doğrulandı. İstemci yalnızca dinler, sunucuya çağrı yapmaz.
- **Yoklama kaldırılmadı:** sinyal kaçarsa (uygulama arka planda, ağ değişti) veri en geç 2 dakikada güncellenir.
- **Yönetici paneli değişmedi.**
- Bağlantı açılırken askıdaki hesap reddedilir (mevcut token denetimi); açık bağlantı token süresi dolunca kesilmez,
  sinyal içerik taşımadığı için bu bir veri sızıntısı oluşturmaz.

## Doğrulama

- Mobil: `tsc`, `expo lint` temiz; Jest 54 dosya, 340 test geçti (15'i yeni). İlk test turunda iki hata bulundu ve
  düzeltildi: sinyal geri çağrısına fazladan argüman gitmesi ve hata olayının `close()` içinde sonsuz döngüye girmesi.
- Backend: bulut ortamında .NET yok; derleme ve testler CI'da çalıştı. İlk CI turunda `Program.cs` McCabe sınırını (CA1502, 10) 11 ile aştı; token okuma `HubAccessToken` sınıfına taşındı.
- SonarCloud backend kapısı ilk turda "yeni kod kapsamı %0" ile kırmızıydı: Sonar kapsamı yalnızca Domain/Application
  birim testlerinden okuyor ve yeni `RealtimeEvent` kaydının birim testi yoktu. `RealtimeEventTests` (2 test) eklendi.
- Batuhan KÖKSAL'ın bildirimiyle: Wi-Fi'dan mobil veriye geçişte eski soket kapanma olayı vermeden susuyor, uygulama
  bağlantıyı açık sanıyordu. İstemciye sessizlik denetimi eklendi: sunucudan 30 sn ileti gelmezse (sunucu 15 sn'de bir
  ping atar) bağlantı bırakılıp yeniden kuruluyor. 3 yeni test (sessiz bağlantı, ping'le canlı kalma, yanıtsız deneme).

### Gerçek cihaz testi (9 Aralık 2026)

MacBook Pro’da (M4 Pro, macOS) web uygulamasında şoför, iPhone 13’te Expo Go üzerinden işveren hesabıyla aynı iş üzerinde dört adım denendi.

| Adım | Gözlem | Sonuç |
| --- | --- | --- |
| Şoförün iş talebi | İşverenin telefonunda bildirim ve kırmızı nokta anında göründü. | Geçti |
| Talep onayı ve eşleşme | İşveren talebi onaylayınca şoföre bildirim anında geldi. İşin durumunda “Eşleşti” yazıyordu. | Geçti |
| Çift yönlü mesajlaşma | Her iki hesaptan gönderilen mesajlar karşı ekranda anında göründü. | Geçti |
| Wi-Fi kesintisi sonrası mesaj | Wi-Fi tekrar açıldıktan sonra Mac’ten gönderilen mesaj telefonda 1–2 saniyede göründü. 30 saniyelik hedef karşılandı. | Geçti |

1–2 saniye, mesajın gönderilmesinden ekranda görünmesine kadar gözlenen süredir. SignalR bağlantısının yeniden kurulma süresi ayrıca ölçülmedi.

Meryem CAN’ın bildirdiği test sonuçları YZ desteğiyle belgelendi.

**Bağımsız tekrar:** Onur ŞAHİN aynı gün yaklaşık bir saat sonra aynı adımları iPhone 17 Pro (Expo Go) ve Monster dizüstü bilgisayarda (web) tekrarladı; sonuçlar aynıydı, dört adım da geçti (Meryem CAN'ın beyanı, 12 Aralık 2026).

- **İnceleyen:** Onur ŞAHİN (PR #38'i 9 Aralık 2026'da onayladı)

## DIR puanı (Paket 18)

Bu kayıt, Meryem'in Aralık çalışmalarından **Paket 18 · SignalR anlık olay kanalı** paketinin parçasıdır: SignalR (PR #38), DIR inceleyen düzeltmesi (PR #43).
Puanlar 12 Aralık 2026'da repodaki kayıtlara göre önerildi ve Meryem CAN tarafından onaylandı.

| Boyut | Puan | Gerekçe |
| --- | --- | --- |
| İşi tanımlama (D) | 4/5 | Yoklama yerine anlık bildirimin yapılmasına, kapsamına ve gerçek cihaz testine Meryem karar verdi. |
| Yönlendirme (I) | 4/5 | Çok turlu: CA1502 eşiği aşılınca kod `HubAccessToken`'a taşındı, SonarCloud kapsamı için `RealtimeEventTests` eklendi, Batuhan'ın Wi-Fi'dan mobil veriye geçiş düzeltmesi alındı. |
| Kontrol (R) | 5/5 | Gerçek cihaz testi iki kişi tarafından bağımsız olarak, dört farklı cihazda yapıldı: Meryem iPhone 13 ve MacBook Pro'da, Onur iPhone 17 Pro ve Monster dizüstü bilgisayarda; iki testte de 4/4 geçti. Onur ayrıca PR #38'e neyi kontrol ettiğini yazdı (token'lı hub bağlantısı, talep ve eşleşme sonrası sinyal testi, CI'da backend, SonarCloud, ZAP ve TC-50). |

**DIR 64/100 (Bant 4).** 0,8 × 4 × 4 × 5 = 64,0; ders rehberine göre aşağı yuvarlanan skor 64'tür.
