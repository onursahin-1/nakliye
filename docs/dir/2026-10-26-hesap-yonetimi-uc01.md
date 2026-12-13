# DIR kaydı: Hesap yönetimi ve UC-01 yük tercihleri

- **Tarih:** 26 Ekim 2026
- **Faz / sprint:** Sprint 2
- **YZ aracı:** Claude (Anthropic), https://claude.ai
- **Kullanan:** Onur ŞAHİN

## Ne için kullanıldı?

- Ekran taslakları: panelde kullanıcı listesi ve kullanıcı hesabı (aktif / askıda / kapatılmış), mobilde "Yük tercihlerim"
  (araç, yük türleri, ADR, mesafe, bölgeler; ADR kilitli/inceleniyor/onay bekliyor hâlleri).
- Ekibin onayladığı kararlar:
  - hesap yalnızca yönetici tarafından eklenir (yeni yönetici); şoför/işveren hesabı uygulamadan açılır
  - hesap silme = kapatma + kişisel verilerin silinmesi; iş ve ödeme kayıtları kalır, numara yeniden kayıt olabilir
  - askıya alma ve yeniden açma gerekçeyle yapılır
  - aktif hesap eksik, reddedilmiş ya da süresi dolmuş belgesini sonradan yükleyebilir; hesap açık kalır (UC-01 4a)
  - onay bekleyen şoför de tercihlerini kaydedebilir (UC-01 ön koşulu değişti)
  - şoför başına tek araç; dorse–yük uyum tablosu; yeni yük türü "Dökme sıvı"; ADR'nin 9 sınıfı;
    mesafe kademeleri yerine "tek seferde en fazla" mesafe; "gece sürüşü" çıkarıldı; 7 coğrafi bölge
- Backend:
  - `User.Suspend/Reactivate/Anonymize`, hesap olayları (`account_events`), `AccountAdminService` ve `/admin/users`, `/admin/admins` uçları
  - her istekte hesap durumu kontrolü: askıya alınan ya da kapatılan kullanıcının elindeki token hemen geçersiz olur
  - `TrailerCompatibility`, `Vehicle`, `DriverProfile.UpdatePreferences`, `PreferencesService` ve `GET/PUT /me/preferences`
  - `OnboardingService.CanUpload`: aktif hesapta sonradan belge yükleme; kuyrukta "belge güncelleme" türü
- Yönetici paneli: Kullanıcılar sekmesi (arama, rol/durum filtresi), hesap sayfası (araç, belgeler, geçmiş),
  askıya al / yeniden aç / kapat diyalogları, yönetici ekleme
- Mobil: Yük tercihlerim ve Belgelerim ekranları, ana ekran bağlantıları
- Birim, entegrasyon ve bileşen testleri (TC-14, TC-15)

## Güvenlik kararları (risk analizi R2, R4, R5, R6)

| Risk | Uygulanan önlem | Test |
| --- | --- | --- |
| R2 Yetkisiz işlem | Hesap uçları `admin` rolü ister; askıdaki yönetici de işlem yapamaz; kimse kendini, son aktif yönetici de kendini askıya alamaz/kapatamaz | `NonAdmin_CannotManageAccounts`, `SuspendedAdmin_CannotManageAccounts`, `Admin_CannotSuspendOrDeleteSelf_ButCanManageOtherAdmins`, `UserList_SearchesAndFilters_AndIsClosedToOthers` |
| R6 Token çalınması / kötüye kullanım | Askıya alma ve kapatma oturumları siler; erişim token'ı da her istekte hesap durumuna bakıldığı için hemen geçersiz olur | `SuspendedUser_CannotSignIn_UntilReactivated`, `Suspend_ClosesSessions_RecordsReason_AndReactivateRestores` |
| R4 Kişisel veri | Kapatılan hesabın adı, numarası, belgeleri, şifreli dosyaları, araç ve firma bilgisi silinir; geçmişte yalnızca işlem kaydı kalır | `DeletedUser_LosesPersonalDataAndFiles_AndTheNumberCanRegisterAgain`, `Delete_AnonymizesUser_RemovesDocumentsAndFiles` |
| R5 Sahte belge / yetkisiz ADR | ADR sınıfı yalnızca onaylı ve süresi geçmemiş ADR belgesiyle kaydedilir; sonradan yüklenen belge de yönetici onayından geçer; uyumsuz dorse–yük kaydedilmez; aynı plaka iki şoföre ait olamaz | `AdrClasses_NeedAnApprovedValidAdrDocument`, `ActiveDriver_AddsAdrLater_AndCanChooseAdrClassesAfterApproval`, `InvalidChoices_AreRejected`, `SamePlate_CannotBelongToTwoDrivers` |
| Veri kaybı | Açık işi olan hesap kapatılamaz | `UserWithOpenJob_CannotBeDeleted` |

## Ekibin katkısı ve doğrulaması

- Taslaklar ve kararlar ekip tarafından onaylandı.
- Ekip kararlarıyla değişenler: onay bekleyen şoför de tercih kaydedebilsin diye UC-01'in ön koşulu değişti; mesafe
  kademeleri yerine "tek seferde en fazla" mesafe kullanıldı; "gece sürüşü" çıkarıldı; "Dökme sıvı" yük türü eklendi.
- Tüm testler yerelde çalıştırıldı: backend 267 (birim 207, entegrasyon 56, mimari 4), mobil 129, yönetici paneli 58 test;
  panel gerçek API ile tarayıcıda denendi.

## DIR alanları

Bu kayıt, 11 Kasım YZ kullanım beyanındaki **Paket 7**'nin parçasıdır ("Kod: kayıt, onay, tercihler, ilan ve yük
arama — UC-07, 08, 01, 02, 03"). Paketin altı kaydı (repo iskeleti, UC-07, UC-08, UC-01, UC-02, UC-03) tek puan alır.

**Paket 7 güncellemesi: 28 → 38 → 64.** 11 Kasım beyanında D 4 · I 3 · R 3 → DIR 28 (Bant 2) önerilmişti. 12 Aralık 2026'da
Onur'un teyidiyle I 3'ten 4'e çıktı: UC-02 ilan formu, Onur'un elle testinden sonra yeniden yaptırıldı (5 adım, tek arama
kutusu, saat çarkı, ilan detayı; UC-02 kaydındaki "Revizyon: ilan formu v2" bölümü). D ve R değişmedi.

| Boyut | Puan | Onur'un gerekçesi |
| --- | --- | --- |
| İşi tanımlama (D) | 4/5 | Kapsamı ve sırayı ben belirledim; kararları ekiple verdik, Claude seçenekleri ve gerekçelerini sundu. |
| Yönlendirme (I) | 4/5 | Çok turlu çalıştım; elle denemede çıkan sorunları düzelttirdim, UC-02 formunu kendi denememden sonra yeniden yaptırdım. |
| Kontrol (R) | 5/5 | Testler yerelde geçti, akışları web'de gerçek API ile denedim. 13 Aralık 2026'da use case sahibi Batuhan UC-03'ü inceleyip akışı denedi (PR #50); R, Onur'un kararıyla 3'ten 5'e çıktı. PR #1–#4 onaysız birleşmişti; diğer kayıtların incelemesi GitHub'da yok. |

**DIR 64/100 (Bant 4).** 0,8 × 4 × 4 × 5 = 64 (13 Aralık 2026, R 3 → 5; önceki: 38, Bant 3; 11 Kasım: 28, Bant 2).

- **İnceleyen:** Meryem CAN, 13 Aralık 2026; aşağıdaki inceleme. GitHub'da PR incelemesi yoktu; PR #2 onaysız birleşti (8 Aralık 2026), inceleme sonradan yapıldı. D, I, R puanları Onur'un.

## İnceleme: Meryem CAN (13 Aralık 2026)

İnceleme iki parçalı ve UC-02, UC-03 incelemeleriyle aynı yöntemle yapıldı. Kaydın kurallarını koddaki karşılıklarıyla
Claude (Opus 5.5, Claude Code) karşılaştırdı (`main` 4a49683); Meryem akışı yerelde (Mac, Docker Compose + mobilin web
derlemesi + yönetici paneli, Chrome) kendisi denedi. Deneme verisi yalnızca yerel veritabanındaydı (deneme şoförü
"Ahmet Deneme", +90 532 *** ** 01).

**Kayıttaki kurallar ve kod (Claude karşılaştırdı):**

| Kural | Sonuç |
| --- | --- |
| Askıya alınan kullanıcının oturumu hemen kapanır, yeniden açılınca girebilir | Var, testler `Suspend_ClosesSessions_RecordsReason_AndReactivateRestores`, `SuspendedUser_CannotSignIn_UntilReactivated` |
| Hesap silme: kişisel veri ve dosyalar silinir, numara yeniden kayıt olabilir | Var, test `DeletedUser_LosesPersonalDataAndFiles_AndTheNumberCanRegisterAgain` |
| Gerekçe sınırlı uzunlukta | Var (`User.MinReasonLength`–`MaxReasonLength`) |
| Açık işi olan hesap kapatılamaz | Var, test `UserWithOpenJob_CannotBeDeleted` |
| ADR sınıfı yalnızca onaylı ve geçerli ADR belgesiyle | Var, test `AdrClasses_NeedAnApprovedValidAdrDocument` |
| Uyumsuz dorse ve yük kaydedilmez; aynı plaka iki şoföre ait olamaz | Var, testler `InvalidChoices_AreRejected`, `SamePlate_CannotBelongToTwoDrivers` |
| Tercihlerin kaydı | Var (`DriverProfile.UpdatePreferences`, `PreferencesService`) |

**Uygulamada deneme (Meryem):**

| Adım | Sonuç |
| --- | --- |
| Yük tercihleri: plaka 34 ABC 123, tenteli dorse, 24 ton; mesafe sınırsız, bölge Marmara, kaydet | Soğuk zincir, gabari dışı ve dökme sıvı soluk, seçilemiyor; tercihler kaydedildi ✓ |
| ADR belgesi yokken ADR sınıfı seçme | ADR sınıfları kilitli ✓ |
| Panelde gerekçeyle askıya alma, sonra "Yeniden aç" ve yeni kodla giriş | Askıda oturum kapandı, yeniden girişte "Hesabın askıya alındı: Deneme: belge kontrolü için geçici askı."; yeniden açınca giriş yapıldı, ana sayfa açıldı ✓ |

Notlar: Kayıttaki `OnboardingService.CanUpload` adı kodda bir yöntem değil, `OnboardingContracts` içindeki `CanUpload`
alanı; davranış aynı. Yük türü seçiminde bir kez dokunuşun algılanmadığı görüldü; o sırada Chrome'un sayfa çevirisi açıktı,
çeviri kapatılınca tekrarlanmadı, hata sayılmadı.

Kodun ayrıntısını Meryem okumadı; karşılaştırmayı Claude yaptı. Kayıtta değişen yer yok.
