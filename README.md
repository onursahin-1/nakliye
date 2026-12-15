# Nakliye

Tır şoförlerini ve yük verenleri komisyoncu olmadan buluşturan mobil uygulama. Şoför bulunduğu ve gideceği yere uygun yükleri görür, işveren A→B ilanını verir ve uygun şoförleri bulur. Taraflar birbirini puanlar, ödeme teslim onayına kadar emanette tutulur.

*Yazılım Kalite Standartları dersi grup projesi.*

| Bölüm | Teknoloji | Klasör |
| --- | --- | --- |
| Mobil uygulama (şoför + işveren) | React Native + Expo, Expo Router, TanStack Query, Zustand | [`mobile/`](mobile) |
| Yönetici paneli | React + Vite, TanStack Query | [`admin/`](admin) |
| Backend API | ASP.NET Core Web API, .NET 10, Clean Architecture | [`backend/`](backend) |
| Veritabanı | PostgreSQL 17 + PostGIS 3.5 | Docker |
| Dosya deposu (S3 uyumlu) | SeaweedFS | Docker |

---

## 1. Kurulması gerekenler

| Araç | Neden | Kontrol komutu |
| --- | --- | --- |
| [Git](https://git-scm.com/downloads) | Kod deposu | `git --version` |
| [.NET 10 SDK](https://dotnet.microsoft.com/download/dotnet/10.0) | Backend | `dotnet --list-sdks` → `10.0.x` satırı olmalı |
| [Node.js 22 LTS veya üstü](https://nodejs.org) | Mobil uygulama ve yönetici paneli | `node --version` → `v22` veya üstü |
| [Docker Desktop](https://www.docker.com/products/docker-desktop/) | PostgreSQL, dosya deposu, pgAdmin; entegrasyon testleri | `docker --version` |
| Telefona **Expo Go** (App Store / Google Play) | Mobil uygulamayı telefonda açmak için | — |

Editör olarak **Visual Studio 2026** veya **VS Code** kullanılabilir. VS Code açılınca önerilen eklentileri (C# Dev Kit, ESLint, Expo Tools, Docker) yüklemeyi teklif eder.

İsteğe bağlı: telefonu olmayanlar için Android emülatörü için **Android Studio**, API'yi elle denemek için **Postman**. pgAdmin'i ayrıca kurmaya gerek yok, Docker ile geliyor.

> Windows'ta Docker Desktop kurulurken WSL 2'yi etkinleştirir. Kurulumdan sonra bilgisayarı yeniden başlatıp Docker Desktop'ı açık bırakın.

## 2. Hızlı başlangıç

### Sunucu tarafı (API + veritabanı + dosya deposu + pgAdmin)

```bash
git clone <repo-adresi>
cd nakliye
cp .env.example .env          # Windows PowerShell: Copy-Item .env.example .env
docker compose up -d --build
```

| Adres | Ne |
| --- | --- |
| http://localhost:8080/scalar | API arayüzü (OpenAPI) |
| http://localhost:8080/health/ready | `Healthy` yazıyorsa API ve veritabanı hazır |
| http://localhost:5050 | pgAdmin (veritabanı "Nakliye (Docker)" adıyla hazır gelir; parola: `.env` içindeki `POSTGRES_PASSWORD`) |

Durdurmak için `docker compose down`, veritabanını da sıfırlamak için `docker compose down -v`.

### Mobil uygulama

```bash
cd mobile
npm install
npx expo start
```

Terminalde çıkan QR kodu telefondaki **Expo Go** ile okutun. Telefon ve bilgisayar **aynı Wi-Fi ağında** olmalı.

Uygulama API'yi kendiliğinden bulur: Expo'yu çalıştıran bilgisayarın 8080 portuna gider. Bunun için API'nin açık olması (yukarıdaki `docker compose up`) yeterli; `.env` gerekmez. Başka bir sunucu kullanılacaksa `mobile/.env.example` dosyasına bakın.

#### Telefonda "Sunucuya ulaşılamıyor" görürseniz

Hata mesajının sonunda uygulamanın gittiği adres yazar, ör. `(http://192.168.1.20:8080)`.

1. Bilgisayarın tarayıcısında http://localhost:8080/health/ready açın. `Healthy` yazmıyorsa API, veritabanı veya dosya deposundan biri hazır değildir: Docker Desktop'ı açıp `docker compose up -d --build` çalıştırın, `docker compose ps` ile üçünün de `healthy`/`running` olduğuna bakın. Sebebi `docker compose logs --tail 50 api storage` gösterir. Dosya deposu açılışta 15–20 saniye sürebilir.
2. Telefonun Safari/Chrome'unda mesajdaki adresin sonuna `/health/ready` ekleyip açın. Bilgisayarda açılıp telefonda açılmıyorsa Windows güvenlik duvarı engelliyordur. PowerShell'i **yönetici olarak** açıp bir kez çalıştırın:

   ```powershell
   New-NetFirewallRule -DisplayName "Nakliye API (8080)" -Direction Inbound -Protocol TCP -LocalPort 8080 -Action Allow -Profile Private
   ```

   Wi-Fi ağınız Windows'ta "Ortak" görünüyorsa kural uygulanmaz: *Ayarlar → Ağ ve İnternet → Wi-Fi → (ağınız) → Özel ağ* seçin.
3. Telefon ve bilgisayar aynı Wi-Fi'de olmalı. Okul/şirket ağları cihazların birbirini görmesini engelleyebilir; telefonun kişisel erişim noktası denenebilir.

#### Giriş yapmak (SMS olmadan)

Ders projesinde gerçek SMS gönderilmez. Development ortamında 6 haneli kod iki yerde görünür:

- Kod ekranında, giriş kutusunun altında **"Geliştirme kodu: 123456"** satırı
- API'nin log'unda: `Sahte SMS → +90532***4567: doğrulama kodu 123456` (Docker'da: `docker compose logs -f api`)

Herhangi bir `5XX XXX XX XX` numarası yazılabilir. İlk girişte rol seçilir ve hesap **onay bekliyor** durumunda açılır.
Aynı numaraya 60 saniye içinde ikinci kod istenemez; 3 hatalı denemede numara 10 dakika kilitlenir.

Ana ekrandan:

- **Yük tercihlerim** (şoför; onay beklerken de): araç (plaka, dorse, kapasite), taşınan yük türleri, ADR sınıfları, tek seferde en fazla mesafe ve bölgeler. Dorse değişince o dorseyle taşınamayan yükler çıkarılır; ADR sınıfları ancak onaylı ve süresi geçmemiş ADR belgesiyle açılır.
- **Belgelerim** (aktif hesap): eksik, reddedilmiş ya da süresi dolmuş belge tek tek yüklenir; hesap açık kalır, belge yönetici onayına gider.
- **Yeni ilan oluştur** (onaylı işveren, UC-02): 5 adım. Güzergah (tek kutudan il/ilçe araması, açık adres, isteğe bağlı haritada iğne), zaman (kaydırmalı saat çarkı), yük, navlun ve kontrol. İlanlarım'daki karta dokununca ilan detayı açılır. Mesafe OSRM ile karayolu üzerinden ölçülür (`.env` → `ROUTING_PROVIDER=Osrm`, varsayılan); OSRM'e ulaşılamazsa kuş uçuşu × 1,25 ile yaklaşık hesaplanır ve "≈" ile gösterilir; önerilen fiyat aralığı ve %3 platform payı gösterilir. Km başı ücretler `backend/src/Nakliye.Api/appsettings.json` → `Pricing` bölümünden değiştirilir.

- **Yük ara** (onaylı şoför, UC-03): başlangıç telefonun konumundan (izin yoksa il/ilçe seçilir), isteğe bağlı varış, yarıçap ve yükleme tarihiyle yayındaki ilanlar aranır; liste ya da harita. "Tercihlerime uygun" açıkken yalnızca aracına ve tercihlerine uyan ilanlar görünür; kapatılınca uymayanlar nedeniyle birlikte listelenir. İlan detayında şoföre geçecek tutar, uygunluk maddeleri ve dönüş yükleri var; açık adres eşleşmeden önce gösterilmez. "İşi al" UC-04 ile açılacak.

- **Bildirimler** (FR-16): ana ekrandaki zilde okunmamış sayısı görünür. Yeni uygun ilan, talep, onay, teklif, yükleme/teslim, ödeme, puanlama, mesaj, itiraz ve başvuru kararı bildirim kutusuna düşer; dokununca ilgili ekran açılır. Telefona **anlık bildirim** için EAS proje kimliği (`app.json` → `expo.extra.eas.projectId`) ve geliştirme derlemesi gerekir; Expo Go'da yalnızca uygulama içi kutu çalışır. Sunucuda `.env` → `PUSH_PROVIDER=Expo` ile Expo Push Service'e gönderilir; varsayılan `Log` bildirimleri API log'una yazar (`Sahte push → …`).

Harita (react-native-maps) Expo Go'da ek ayar gerektirmez. Uygulama mağazaya derlenirken Android için Google Maps API anahtarı eklenmelidir.

### Yönetici paneli

```bash
cd admin
npm install
npm run dev                   # http://localhost:5173
```

Panelde başvurular incelenir ve belgeler onaylanır/reddedilir (UC-08). Yönetici hesabı uygulamadan açılamaz; sunucu açılırken ayardaki numaralar yönetici olarak oluşturulur:

- Docker ile: `.env` içindeki `ADMIN_PHONE` (varsayılan `+905550000000`). Kendi numaranı yazıp `docker compose up -d` ile API'yi yeniden başlat.
- `dotnet run` ile: `appsettings.Development.json` → `Admin:Phones`.
- Sunucuda: `Admin__Phones__0=+905XXXXXXXXX` ortam değişkeni (birden çok numara için `__1`, `__2` …).

Girişte numarayı yazıp kodu iste; Development ortamında kod ekranda da görünür. Yönetici oturumu 12 saat sonra kapanır, yenilemeyle uzamaz.
Yönetici numarası mobil uygulamaya giremez; şoför veya işveren olarak kayıtlı bir numara da yönetici yapılmaz (log'a uyarı düşer).

**Kullanıcılar** sekmesinde hesaplar aranır ve yönetilir:

- **Askıya al / yeniden aç:** gerekçe zorunlu. Askıya alınan kişinin açık oturumu hemen kapanır, girişte gerekçeyi görür; yeniden açılınca önceki durumuna döner.
- **Hesabı kapat:** gerekçe ve telefonun son 4 hanesi istenir. Ad, numara, belgeler ve dosyalar silinir; iş ve ödeme kayıtları kalır. Aynı numara yeniden kayıt olabilir. Açık işi olan hesap kapatılamaz.
- **Yönetici ekle:** yeni yönetici yalnızca panelden eklenir. Kişi kendini, son aktif yönetici de kendini askıya alamaz/kapatamaz.

Aktif bir hesabın sonradan yüklediği belge (ör. yeni ADR belgesi) kuyruğa **"Belge güncelleme"** olarak düşer; karar hesabın durumunu değiştirmez.

### Örnek veri (elle test)

Bütün ekranları dolu görmek için `.env` → `SEED_DEMO_DATA=true` yapın. **Dikkat:** aşağıdaki `docker compose down -v`
mevcut veritabanını ve dosya deposunu (yüklenen belgeler, fotoğraflar) **tamamen siler**; elinizdeki test verisini
kaybetmek istemiyorsanız çalıştırmayın. Ardından `docker compose down -v && docker compose up -d --build`
çalıştırın. Her durumdan hesap (onaylı, onay bekleyen, reddedilen, askıdaki şoför ve işverenler, iki yönetici), ilan, talep,
teklif, iş, emanet ödemesi, itiraz, puan, mesaj ve bildirim yüklenir. Yalnızca Development ortamında ve bir kez çalışır.
Giriş numaraları ve hangi hesapta neyin denenebileceği: [docs/ornek-veri.md](docs/ornek-veri.md).

### API'yi Docker yerine Visual Studio / `dotnet run` ile çalıştırmak

Hata ayıklarken API'yi doğrudan çalıştırmak daha rahattır. Veritabanı yine Docker'da kalır:

```bash
docker compose up -d db storage
dotnet run --project backend/src/Nakliye.Api   # http://localhost:8080
```

Development ortamında migration'lar açılışta otomatik uygulanır.

Mesafe hesabı `dotnet run` ile varsayılan olarak **kuş uçuşu × 1,25** yapılır (`appsettings.json` → `Routing:Provider` = `StraightLine`; testler ağa çıkmasın diye).
Docker'daki gibi OSRM ile karayolu mesafesi için `Routing__Provider=Osrm` ortam değişkeni verilir. Ayardaki OSRM adresi herkese açık demo sunucusudur;
yalnızca geliştirme ve deneme için uygundur, gerçek kullanımda kendi OSRM sunucunuz `Routing__OsrmBaseUrl` ile verilmelidir.

Kimlik doğrulama anahtarları (`Auth:SigningKey`, `Auth:HashKey`) geliştirme için `appsettings.Development.json`'da hazırdır.
Sunucuya kurarken bunlar ortam değişkeniyle verilir (`Auth__SigningKey`, `Auth__HashKey`, en az 32 karakter); boş bırakılırsa API açılmaz.

Belgeler dosya deposuna (geliştirmede Docker'daki SeaweedFS, `localhost:8333`) **şifreli** yazılır. Şifreleme anahtarı da geliştirme için hazırdır;
sunucuda `Storage__EncryptionKey` (32 baytlık base64) ortam değişkeniyle verilir. Anahtar kaybolursa depodaki belgeler okunamaz.
Depo erişim bilgisi `tools/seaweedfs/s3.json` dosyasındadır (yalnızca geliştirme için).

## 3. Testler

| Bölüm | Komut | Not |
| --- | --- | --- |
| Backend (birim + mimari + entegrasyon) | `cd backend && dotnet test` | Entegrasyon testleri gerçek PostGIS ve dosya deposu (SeaweedFS) konteynerleriyle çalışır; **Docker açık olmalı** |
| Mobil | `cd mobile && npm test` | Jest + React Native Testing Library |
| Yönetici paneli | `cd admin && npm test` | Vitest + Testing Library |
| Uçtan uca (TC-50) | `cd e2e && npx playwright test` | 7 senaryo; mobil ve panelin web derlemesi + gerçek sunucu. Kurulum: [e2e/README.md](e2e/README.md) |
| Yük testi (TC-11) | `.github/workflows/perf.yml` (elle başlatılır) | k6, 50 kullanıcı, 10.000 ilan |
| Lint ve tip kontrolü | `npm run lint`, `npm run typecheck` (mobile ve admin içinde) | |

Kapsam (coverage) raporu: `dotnet test --collect:"XPlat Code Coverage"`, `npm run test:ci` (mobile).

## 4. Kalite kapıları

Her pull request'te ve `main`'e her push'ta [GitHub Actions](.github/workflows/ci.yml) çalışır. Takım kuralı: biri kırmızıysa PR birleştirilmez.

| Kapı | Nasıl denetleniyor |
| --- | --- |
| Derleme uyarısız | .NET'te uyarılar hata sayılır (`TreatWarningsAsErrors`) |
| McCabe karmaşıklığı ≤ 10 (NFR-06) | Backend: CA1502 kuralı · Mobil ve panel: ESLint `complexity` kuralı |
| Katman kuralı | `Nakliye.ArchitectureTests` (NetArchTest): Domain hiçbir katmana, Application Infrastructure'a bağlanamaz |
| Testler | Birim, entegrasyon (PostGIS konteyneri), bileşen testleri |
| Kapsam ≥ %70 (K7) | Backend birim testlerinde coverlet eşiği; CI günlüğü en zayıf sınıfları ve testsiz servis satırlarını yazar |
| Her API ucu testli (TC-71) | [`tools/metrics/endpoint_coverage.py`](tools/metrics/endpoint_coverage.py): entegrasyon testinde hiç çağrılmayan uç varsa kırmızı |
| Bağımlılık güvenliği (K8) | `audit-ci` (mobil ve panel); izin listesi gerekçeli |
| Uçtan uca (TC-50) | [Playwright](.github/workflows/e2e.yml): backend, mobil, panel ya da e2e değişen her PR'da 7 senaryo |
| Dokunma hedefi ≥ 44 px (NFR-05) | Mobil `src/test/__tests__/touchTargets.test.ts`: her `Pressable`'ın yüksekliği, iç boşluğu ve `hitSlop`'u kaynak koddan hesaplanır |
| Güvenlik taraması (NFR-02) | [OWASP ZAP](.github/workflows/security.yml): backend değişen her PR'da, oturum açmış kullanıcı olarak tüm API uçlarına pasif + aktif tarama; enjeksiyon, XSS, dizin geçişi bulunursa kırmızı |
| Docker imajı | API imajı her PR'da derlenir |

## 5. Klasör yapısı

```
nakliye/
├─ backend/
│  ├─ src/
│  │  ├─ Nakliye.Api/              Uç noktalar, sağlık kontrolleri, OpenAPI
│  │  ├─ Nakliye.Application/      Use case işleyicileri, servis arayüzleri
│  │  ├─ Nakliye.Domain/           Varlıklar ve iş kuralları (ör. Job durum makinesi)
│  │  └─ Nakliye.Infrastructure/   EF Core + PostGIS, sahte ödeme, migration'lar
│  └─ tests/
│     ├─ Nakliye.UnitTests/
│     ├─ Nakliye.IntegrationTests/
│     └─ Nakliye.ArchitectureTests/
├─ mobile/
│  └─ src/
│     ├─ app/        Ekranlar (Expo Router) — ince tutulur
│     ├─ features/   Özellik modülleri: hook'lar ve bileşenler
│     ├─ api/        HTTP istemcisi, TanStack Query ayarları
│     └─ stores/     Zustand (oturum, rol, filtreler)
├─ admin/            Yönetici paneli
├─ e2e/              Uçtan uca testler (Playwright)
├─ docs/kalite/      Test raporu, McCabe, güvenlik taraması, test protokolleri
├─ docs/dir/         Yapay zekâ kullanım beyanları (DIR)
├─ tools/            pgAdmin ayarı, k6 yük testi, ZAP kuralları, kalite ölçüm betikleri
└─ docker-compose.yml
```

Çalışma kuralları, dal ve commit biçimi: [CONTRIBUTING.md](CONTRIBUTING.md).

Faz 4 sonundaki durum, önemli tasarım kararları ve sıradaki işler: [docs/DEVIR-NOTU.md](docs/DEVIR-NOTU.md).

## 6. Ekip

| Üye | Öğrenci no | Rol |
| --- | --- | --- |
| Meryem CAN | 230609010 | Proje Yöneticisi ve Scrum Master |
| Batuhan KÖKSAL | 230609036 | Ürün Sahibi ve Gereksinim Analisti |
| Onur ŞAHİN | 230609029 | Mobil Geliştirici |
| Ebubekir ÇAVDAR | 230609032 | Mobil Geliştirici |
| Berat Kaan TUNALI | 230609031 | Backend ve Veritabanı Geliştirici |
| Mert GÜVENDİK | 230609046 | Test, Kalite Güvence ve DevOps |
