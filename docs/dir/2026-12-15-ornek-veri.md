# DIR kaydı: Elle test için örnek veri (seed)

- **Tarih:** 15 Aralık 2026
- **YZ aracı:** Claude (Anthropic), model Claude Opus 5.5, ajan modunda
- **Kullanan:** Meryem CAN
- **Dal:** `claude/project-thread-d7yzl5`
- **Paket:** 24 (README, Faz 5 tablosu)

## Ne için kullanıldı?

Meryem, elle testlerden önce işveren, şoför ve yönetici ekranlarının hepsinin, ekleyebildiği her noktada dolu
görünmesini istedi. Bu, kodda sahte arayüz verisi olarak değil, gerçek sunucuya yüklenen bir örnek veri olarak yapıldı;
böylece testler gerçek API ve gerçek kurallarla yapılabiliyor.

| Dosya | Yapılan |
| --- | --- |
| `backend/src/Nakliye.Infrastructure/DemoData/DemoDataSeeding.cs` | Giriş noktası: `DemoData:Enabled` açık **ve** ortam Development ise bir kez çalışır; başka ortamda uyarı yazıp çıkar |
| `DemoData/DemoDataSeeder*.cs` | Hesaplar (her `UserStatus`), belgeler ve yönetici kararları, araç ve tercihler, ilanlar (her `ListingStatus`), talep ve teklifler (her `JobRequestStatus`), işler (iptal dışında her `JobStatus`), emanet/aktarım/iade, itirazlar (her durum ve karar), puanlar (gizlenmiş yorum dahil), mesajlar, bildirimler, son giriş kayıtları |
| `DemoData/DemoImages.cs` | Belge ve iş fotoğrafları için yer tutucu PNG üretici (dış kütüphane yok) |
| `DemoData/DemoPhones.cs` | Giriş numaraları |
| `backend/src/Nakliye.Api/Program.cs` | Yönetici oluşturulduktan sonra seed çağrısı |
| `docker-compose.yml`, `.env.example` | `SEED_DEMO_DATA` (varsayılan `false`) → `DemoData__Enabled` |
| `backend/tests/Nakliye.IntegrationTests/DemoDataTests.cs` | Development dışında yazmadığını, her durumu kapsadığını, dosyaların depoda okunduğunu ve ikinci çalıştırmada atlandığını denetler |
| `docs/ornek-veri.md`, `README.md` | Yükleme adımları, giriş numaraları, hangi hesapta neyin denenebileceği |

## Kararlar

| Konu | Karar | Gerekçe |
| --- | --- | --- |
| Nasıl yazılıyor | Alan nesnelerinin fabrika metotları, geçmiş tarihli "şimdi" ile; bildirimler uygulamadaki `Notifier` ile | Doğrudan SQL ile yazılsa iş kuralları atlanır, ekranlar gerçekte oluşamayacak veriyle denenirdi. Servisler saat ilerletilerek çağrılamadığı için (24 saatlik çevrimdışı sınırı, OSRM) servis yerine alan katmanı kullanıldı |
| Ne zaman çalışır | Yalnızca Development + bayrak; varsayılan kapalı | Uçtan uca testler (TC-50) ve sunucu ortamı etkilenmesin |
| Tarihler | Hepsi yükleme anına göre | Bekleyen talepler, 48 saatlik onay ve itiraz süreleri gerçek kurala uyuyor; bu yüzden bekleyen talepler 2 saatte düşer (belgede yazılı) |
| İptal edilmiş iş | Eklenmedi | Uygulamada işi iptal eden bir akış yok; olmayan bir durum ekranlarda yanıltıcı olurdu |
| Mesafe | Kuş uçuşu × 1,25 | Seed ağa çıkmasın, her çalıştırmada aynı sonucu versin |

## Doğrulama

- Yerelde PostGIS ve SeaweedFS Docker'da, API `dotnet run` ile Development'ta: "Örnek veri yüklendi: 20 kullanıcı,
  47 ilan, 26 iş". İşveren (Ayşe), şoför (Hasan) ve yönetici hesaplarıyla girilip API yanıtları kontrol edildi
  (ilanlar, talepler, işler, bildirimler, başvuru sırası, itirazlar, kullanıcı listesi, özet).
- Yönetici paneli gerçek sunucuyla açılıp başvuru inceleme, kullanıcı listesi ve itiraz ekranlarının görüntüsü alındı.
- `DemoDataTests` ve mimari testleri geçti; derleme uyarısız (McCabe ≤ 10).
- Mobil uygulama ekranları elle testte denenecek.

## Puan (öneri, paket sahibi onaylar)

| D | I | R | Skor | Bant |
| --- | --- | --- | --- | --- |
| 4 | 3 | 3 | 28 | Bant 2 |

- **D 4:** İstek kısaydı; depo kuralları ve alan modeli bağlam olarak okundu, hangi durumların kapsanacağı koddan çıkarıldı.
- **I 3:** Tek turda yapıldı; senaryolar ve kararlar YZ'nin önerisi, henüz bir insan tarafından değiştirilmedi.
- **R 3:** Otomatik test ve yerel deneme var; bağımsız inceleme ve mobilde elle deneme henüz yapılmadı.
