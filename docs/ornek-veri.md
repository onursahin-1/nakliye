# Örnek veri (elle test için)

Şoför, işveren ve yönetici ekranlarının hepsini dolu görmek için sunucuya örnek veri yüklenebilir: 20 hesap, 47 ilan,
26 iş; talepler, teklifler, emanet ödemeleri, itirazlar, puanlar, mesajlar, bildirimler, belgeler ve yük tercihleri.
Kayıtlar uygulamanın kendi kurallarıyla (alan nesnelerinin fabrika metotları, `Notifier` bildirim metinleri) yazılır;
belge ve fotoğraflar dosya deposuna şifreli olarak konur (yer tutucu PNG görseller).

Kod: [`backend/src/Nakliye.Infrastructure/DemoData/`](../backend/src/Nakliye.Infrastructure/DemoData) ·
Test: `backend/tests/Nakliye.IntegrationTests/DemoDataTests.cs`

## Yükleme

Yalnızca **Development** ortamında ve bayrak açıkken çalışır; başka ortamda bayrak açık olsa da hiçbir şey yazmaz
(API log'una uyarı düşer). Bir kez yüklenir: `+905551000001` numaralı hesap varsa atlanır.

**Docker ile:** `.env` dosyasına `SEED_DEMO_DATA=true` yazıp aşağıdakileri çalıştırın.

> **Dikkat:** `docker compose down -v` mevcut veritabanını ve dosya deposunu (yüklenen belgeler, fotoğraflar)
> **tamamen siler**. Elinizdeki test verisini kaybetmek istemiyorsanız çalıştırmayın.


```bash
docker compose down -v          # veritabanını ve dosya deposunu sıfırlar (örnek veri boş veritabanına yüklenmeli)
docker compose up -d --build
docker compose logs api | grep "Örnek veri"
# Örnek veri yüklendi: 20 kullanıcı, 47 ilan, 26 iş. ...
```

**`dotnet run` ile:** `DemoData__Enabled=true dotnet run --project backend/src/Nakliye.Api`
(PowerShell: `$env:DemoData__Enabled="true"; dotnet run --project backend/src/Nakliye.Api`).

Örnek veriyi tazelemek için yine `docker compose down -v` (yukarıdaki uyarıya bakın; bütün veri silinir) ve `up`. Bütün tarihler **yükleme anına göredir**:

- Bekleyen talepler ve teklifler gerçek kuraldaki gibi **2 saat içinde** düşer (Hasan'ın teklifi, Ayşe'nin ilanına
  gelen talepler, Ali'nin talebi). Talep/teklif onaylama denenecekse yükledikten sonra 1–2 saat içinde deneyin ya da
  veriyi tazeleyin.
- Teslim edilen iş yüklemeden 5 saat önce, açık itiraz 30 saat önce oluşturulur. 48 saatlik sürelerden yükleme anında
  teslim onayı için yaklaşık **43 saat**, itiraz yanıtı için yaklaşık **18 saat** kalır.
- Mesafeler OSRM'siz, kuş uçuşu × 1,25 ile hesaplanmıştır.

## Giriş

Uygulamada ya da panelde numarayı yazıp kodu isteyin; Development'ta kod ekranda görünür ("Geliştirme kodu").
Aynı numaraya 60 saniyede bir kod istenebilir. Numaralar kodda `DemoPhones` sınıfında.

### Yönetici paneli

| Numara | Kim | Notlar |
| --- | --- | --- |
| 555 000 00 00 | Sistem Yöneticisi | `.env` → `ADMIN_PHONE` varsayılanı; kararların hepsi bu hesapla verilmiş |
| 555 000 00 01 | Zeynep Yılmaz | İkinci yönetici (60 gün önce eklendi) |

Panelde görülecekler:

- **Başvurular (4):** Serkan Aksoy (yeni şoför başvurusu, 3 belge), Kemal Doğan (yeniden gönderim, karar geçmişinde
  reddedilen ehliyet), Burak Öztürk (işveren, vergi levhası), Emre Polat (aktif şoförün yeni ADR belgesi, "Belge güncelleme").
- **Kullanıcılar:** her durum var: aktif, onay bekliyor (gönderilmiş ve gönderilmemiş), reddedildi, askıda (gerekçeli).
  Puan ortalamaları, son giriş, emanetteki tutar dolu. Kapatılmış hesap (Murat Bulut) listede görünmez; işi Mehmet'in geçmişinde kalır.
- **İtirazlar (2 açık):** Adana → İstanbul (şoför fotoğrafla yanıt verdi, **karar verilebilir**), Bursa → Ankara (şoförün
  yanıtı bekleniyor, yükleme anında yaklaşık 18 saat kaldı). Bugün verilmiş 1 itiraz kararı ve 1 başvuru kararı özet kutusunda.
- **Puanlar:** Emre Polat'ın Ayşe Demir'e yazdığı uygunsuz yorum gizlenmiş (yeniden yayınlanabilir).

### İşverenler

| Numara | Kim / firma | Durum ve ekranlarda ne var |
| --- | --- | --- |
| 555 100 00 01 | Ayşe Demir · Demir Gıda | **Ana işveren.** İlanlarım: yayında (talepli, teklifli, düzenlenmiş), eşleşmiş, iptal, süresi dolmuş. İstanbul → Ankara ilanında 2 bekleyen talep (Hasan, Emre). İşler: eşleşti (Emre), yolda + gecikme bildirimi (Hasan, okunmamış mesaj), **teslim edildi, onay bekliyor** (Mustafa), itirazda (Ali yanıt verdi), tamamlanmış ve puanlanmış işler. Bildirimlerde okunmamışlar var. |
| 555 100 00 02 | Mehmet Kaya · Kaya Yapı | Şoför İbrahim **yükleme noktasında** (teklifle eşleşti); **açtığı itiraz** Hasan'ın yanıtını bekliyor; reddedilen teklif (İbrahim), reddettiği talep (Emre); dün tamamlanan ve **henüz puanlanmamış** iş (Emre); kısmi ödemeyle sonuçlanmış itiraz. |
| 555 100 00 03 | Elif Arslan · Arslan Kimya | Ali'nin tankeri **yüklendi** (ADR 8); ADR'li tanker ilanında Ali'nin bekleyen talebi; otomatik onaylanmış teslim; geri çekilmiş şoför itirazı. |
| 555 100 00 04 | Burak Öztürk · Öztürk Lojistik | Onay bekliyor, belgeleri incelemede |
| 555 100 00 05 | Selin Aydın | Yeni kayıt, firma ve belge yok (başvuru akışını baştan denemek için) |
| 555 100 00 06 | Cem Yurt · Yurt Tekstil | Reddedildi: vergi levhası gerekçesiyle; yeniden yükleyip gönderebilir |
| 555 100 00 07 | Gökhan Ersoy · Ersoy Ticaret | Askıda: girişte gerekçe görünür |

### Şoförler

| Numara | Kim · araç | Durum ve ekranlarda ne var |
| --- | --- | --- |
| 555 200 00 01 | Hasan Çelik · 16 MK 482 tenteli | **Ana şoför.** Yolda olan iş (gecikme bildirilmiş, dönüş yükü bildirimi Ankara → Kayseri), açık itiraza **yanıt verilebilir**, Ayşe'den **bekleyen teklif** (Bursa → İzmir), İstanbul → Ankara ilanına bekleyen talep, iptal edilmiş ilana talep; tamamlanmış ve puanlanmış işler (ortalama ≈ 4,8). Yük ara: tercihlerine uyan çok sayıda ilan. |
| 555 200 00 02 | Mustafa Yıldız · 34 ABC 123 frigorifik | **Teslim etti, işveren onayı bekliyor**; otomatik onaylanmış iş (yalnızca işveren puanladı, kendisi puan verebilir); bugün lehine sonuçlanan itiraz; süresi dolan ve ilan değiştiği için kapanan talepler; uygun yeni ilan bildirimi. |
| 555 200 00 03 | Ali Koç · 06 TK 3344 tanker | ADR 3 ve 8 belgeli. **Yüklendi** durumunda iş (yola çıkmayı denemek için); itiraza yanıt vermiş iş; geri çektiği itiraz; Kocaeli → Mersin ADR ilanına bekleyen talep. |
| 555 200 00 04 | İbrahim Aydın · 35 FL 220 açık kasa | **Yükleme noktasında** (yükleme fotoğrafı yükleyebilir); ADR belgesinin **süresi dolmuş**; reddettiği teklif; kısmi ödemeyle sonuçlanan itiraz. |
| 555 200 00 05 | Emre Polat · 41 EP 707 tenteli | **Eşleşti**, yükleme yarın; yeni ADR belgesi onay bekliyor; İstanbul → Ankara ilanına bekleyen talep; geri çektiği ve reddedilen talepler; işverene iadeyle sonuçlanan itiraz; dün tamamlanan, puanlanmamış iş. |
| 555 200 00 06 | Serkan Aksoy | Onay bekliyor (belgeler incelemede); araç ve tercihleri girilmiş |
| 555 200 00 07 | Kemal Doğan | Ehliyeti reddedilmiş, yenisini yükleyip yeniden göndermiş |
| 555 200 00 08 | Oğuz Kılıç | Reddedildi: SRC belgesi gerekçesiyle (ehliyet onaylı) |
| 555 200 00 09 | Volkan Ateş | Askıda: girişte gerekçe görünür |
| 555 200 00 10 | (Murat Bulut) | Hesabı kapatılmış; numara boşta, yeniden kayıt denenebilir |
| 555 200 00 11 | Tolga Er | Kayıtlı, yalnızca ehliyet yüklenmiş, başvuru gönderilmemiş |
