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

Bu kayıt, Onur'un 25–27 Ekim kod çalışmalarını kapsayan **Paket 13**'ün parçasıdır. Paketin altı kaydı
(repo iskeleti, UC-07, UC-08, UC-01, UC-02, UC-03) tek puan alır. Puanlar ve gerekçeler Onur'un 12 Aralık 2026 teyididir.

| Boyut | Puan | Onur'un gerekçesi |
| --- | --- | --- |
| İşi tanımlama (D) | 4/5 | Kapsamı ve sırayı ben belirledim; kararları ekiple verdik, Claude seçenekleri ve gerekçelerini sundu. |
| Yönlendirme (I) | 4/5 | Çok turlu çalıştım; elle denemede çıkan sorunları düzelttirdim, UC-02 formunu kendi denememden sonra yeniden yaptırdım. |
| Kontrol (R) | 3/5 | Testler yerelde geçti, akışları web'de gerçek API ile denedim; ama PR #1–#4 GitHub'da onaysız birleşti, use case sahiplerinin incelemesi kayda geçmedi. |

**DIR 38/100 (Bant 3).** 0,8 × 4 × 4 × 3 = 38,4; ders rehberine göre aşağı yuvarlanan skor 38'dir.

- **İnceleyen:** GitHub'da kayıtlı inceleme yok; PR #2 onaysız birleşti (8 Aralık 2026).
