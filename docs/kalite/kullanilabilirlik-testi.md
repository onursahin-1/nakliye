# NFR-05 kullanılabilirlik testi protokolü

- **Gereksinim:** NFR-05. Yeni bir şoför, uygulamayı ilk kez kullanırken uygun bir yükü **3 dakika içinde** bulup
  talep gönderebilmeli.
- **Yöntem:** Gerçek kullanıcıyla gözlem (moderatörlü, sesli düşünme). Telefonda Expo Go + kronometre.
- **Durum:** Planlı. Bu belge oturumların nasıl yapılacağını ve sonuçların nereye yazılacağını tanımlar.
  Sonuçlar oturumlardan sonra Bölüm 6'ya işlenir.

## 1. Katılımcılar

| # | Profil | Neden |
| --- | --- | --- |
| K1–K3 | Gerçek ya da emekli tır şoförü, akıllı telefon kullanan (ekip yakınları) | Hedef kullanıcı |
| K4–K5 | Ekip dışı öğrenci (uygulamayı hiç görmemiş) | Teknik olmayan ilk kullanım |

5 katılımcı. Nielsen'e göre bu sayı, sorunların büyük kısmını bulmaya yeter [1]. Katılımcılar ekipten değil ve
uygulamayı daha önce görmemiş olmalı.

## 2. Hazırlık

- Sunucu `docker compose up`, uygulama Expo Go'da.
- Her katılımcı için önceden açılmış ve **onaylanmış** bir şoför hesabı. Kayıt ve belge onayı bu testin kapsamında
  değil (UC-07/08 ayrı).
- Aracı ve tercihleri kayıtlı: tenteli dorse, 26 t, kuru gıda ve paletli yük, Marmara ve İç Anadolu.
- Yük pazarında 20 ilan:
  - 4'ü şoföre uyuyor, başlangıç noktası Bursa Nilüfer.
  - 16'sı uymuyor (dorse, bölge, tarih).
- Telefon konumu Bursa olarak ayarlı (ya da konum izni reddedilip il/ilçe seçtirilir; görev 2b).

## 3. Görevler

| Görev | Katılımcıya söylenen | Başarı ölçütü | Süre sınırı |
| --- | --- | --- | --- |
| G1 | "Bursa'dan Ankara'ya, önümüzdeki hafta taşıyabileceğin bir yük bul ve işi almak için talep gönder." | Uyan bir ilana talep gönderildi | **3 dk (NFR-05)** |
| G2 | "Gönderdiğin talebi bul ve geri çek." | "Taleplerim"de talep geri çekildi | 1 dk |
| G3 | "Bu ilan neden sana uygun? Bana göster." | "Neden sana uygun" bölümü bulundu | 1 dk |
| G4 | (Talep onaylanmış iş hazırlanır) "Yükü aldın. Uygulamada bunu işaretle." | "Yüklendi" + fotoğraf | 2 dk |

Moderatör yol göstermez. Katılımcı takılırsa 30 saniye bekler ve yalnızca "Ne arıyorsun?" diye sorar.

## 4. Ölçümler

- **Görev süresi:** Katılımcı "başla"yı duyduğu andan başarı ölçütüne kadar geçen süre (kronometre).
- **Başarı:** Tamamladı / yardımla tamamladı / tamamlayamadı.
- **Hata:** Yanlış ekrana girme, geri dönme; her biri sayılır.
- **SUS (System Usability Scale):** Görevlerden sonra 10 soruluk Türkçe anket [2]. 68 üstü ortalamanın üstü kabul
  edilir.
- **Notlar:** Katılımcının sesli düşündükleri, takıldığı yer.

## 5. Geçme ölçütü

- NFR-05 karşılanmış sayılır, eğer:
  - 5 katılımcıdan en az 4'ü G1'i yardımsız ve 3 dakikanın altında tamamlarsa,
  - **ve** G1 sürelerinin medyanı 3 dakikanın altındaysa.
- Karşılanmazsa takılınan adım "Bulgular"a yazılır, düzeltme backlog'a eklenir ve test düzeltmeden sonra tekrarlanır.

## 6. Sonuçlar

| Katılımcı | G1 süre | G1 sonuç | G2 | G3 | G4 | Hata sayısı | SUS |
| --- | --- | --- | --- | --- | --- | --- | --- |
| K1 | | | | | | | |
| K2 | | | | | | | |
| K3 | | | | | | | |
| K4 | | | | | | | |
| K5 | | | | | | | |
| **Medyan** | | | | | | | |

**Bulgular ve yapılan düzeltmeler:**

- [ ]

## Kaynaklar

1. J. Nielsen, "Why You Only Need to Test with 5 Users," Nielsen Norman Group, 2000.
2. J. Brooke, "SUS: A 'quick and dirty' usability scale," *Usability Evaluation in Industry*, Taylor & Francis, 1996.
