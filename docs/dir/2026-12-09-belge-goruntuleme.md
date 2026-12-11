# DIR kaydı: Kullanıcının kendi belgesini görüntülemesi ve belge durumlarının netleşmesi

- **Tarih:** 9 Aralık 2026
- **YZ aracı:** Claude (Anthropic), model Claude Opus 5.5, ajan modunda
- **Kullanan:** Onur ŞAHİN
- **Dal:** `fix/UC-07-belge-goruntuleme`

## Ne için kullanıldı?

Onur, işveren hesabıyla onaylanmış vergi levhasını açmaya çalıştı ve açamadı. Sunucuda kullanıcının kendi dosyasını
döndüren uç (`GET /me/documents/{id}/files/{index}`) vardı ama mobil uygulama onu hiç çağırmıyordu. YZ sorunu buldu,
düzeltmeyi ve testlerini yazdı. İncelerken bulunan iki küçük sorun da aynı PR'da düzeltildi.

| Dosya | İçerik |
| --- | --- |
| `mobile/src/features/onboarding/documentFile.ts` | Dosyayı açar: web'de yeni sekme, telefonda geçici dosya + sistem önizlemesi |
| `mobile/src/api/client.ts`, `onboarding/api.ts` | İkili dosya isteği (`apiGetFile`, `onboardingApi.readFile`) |
| `mobile/src/features/onboarding/DocumentCard.tsx` | "Görüntüle" bağlantıları, yükleme/karar tarihi, bekleyen belgenin etiketi |
| `mobile/src/features/onboarding/ApplicationStatusScreen.tsx` | Başvuru durumunda da tarih ve görüntüleme |
| `mobile/src/features/home/AccountScreen.tsx` | "Belgelerim" bağlantısı hesabın her aşamasında |
| `backend/src/Nakliye.Application/Onboarding/OnboardingContracts.cs` | `DocumentInfo.ReviewedAt` (onay/ret zamanı) |

## Kararlar

| Konu | Karar | Gerekçe |
| --- | --- | --- |
| Telefonda PDF nasıl açılır | `expo-file-system` `File.preview()` | Yeni paket gerekmiyor; iOS Quick Look, Android'de uygun uygulama açılır |
| Web'de açılır pencere | Sekme tıklamayla aynı anda açılır, dosya gelince adresi verilir | Beklemeden sonra açılan pencereyi tarayıcılar engelliyor |
| Bekleyen belgenin etiketi | Düzenlenebilirken "Yüklendi", değilse "İnceleniyor"; ikisi de mavi | Önceden yeşil "Yüklendi" onaylıdan ayırt edilmiyordu |
| Belgelerim bağlantısı | Aktif: `/belgelerim`; incelemede/reddedilmiş: `/basvuru`; gönderilmemiş: `/belgeler`; askıda: yok | Önceden yalnızca aktif hesapta vardı |

## Doğrulama

- Mobil: `tsc --noEmit`, `expo lint` ve 325 Jest testi geçti. Yeni testler: onaylı belgenin tarihleri ve açılması
  (telefon ve web), açılamayan dosyanın hatası, her hesap aşamasında Belgelerim bağlantısı.
- Backend: çalışma ortamında .NET olmadığı için derlenemedi; `OnboardingServiceTests`'e `ReviewedAt` denetimi eklendi,
  doğrulama CI'da.
- Gerçek telefonda ve tarayıcıda elle denenmedi.
- **İnceleyen:** Meryem CAN (PR #37'yi 9 Aralık 2026'da GitHub'da onayladı)

## DIR puanı (Paket 14)

Bu kayıt, Onur'un 9 Aralık arayüz ve belge düzeltmelerini kapsayan **Paket 14**'ün parçasıdır: belge görüntüleme
(PR #37), sekme geçişi (PR #39), basma efekti ve animasyonlar (PR #40). Puanlar ve gerekçeler Onur'un 12 Aralık 2026
teyididir.

| Boyut | Puan | Onur'un gerekçesi |
| --- | --- | --- |
| İşi tanımlama (D) | 4/5 | Sorunları telefonda kendim buldum (açılmayan vergi levhası, kayan sekme geçişi) ve yönü ben seçtim: basma efektinde tasarım tuvalindeki üç yönden B · Canlı'yı ve altı animasyonun hepsini. |
| Yönlendirme (I) | 4/5 | Çok turlu çalıştım; Meryem'in PR #40 incelemesinde bulduğu saydamlık sorunu ve çakışma düzeltildi. |
| Kontrol (R) | 4/5 | Testler ve CI geçti; üç PR'ı da Meryem onayladı, #39 ve #40'ta neyi kontrol ettiğini yazarak. Animasyonların görünümü telefonda ayrıca elle denenmedi. |

**DIR 51/100 (Bant 3).** 0,8 × 4 × 4 × 4 = 51,2; ders rehberine göre aşağı yuvarlanan skor 51'dir.
