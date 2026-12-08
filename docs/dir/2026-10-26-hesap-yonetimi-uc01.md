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
- [Ekibin gözden geçirdiği ve değiştirdiği noktaları buraya yazın.]
- Tüm testler yerelde çalıştırıldı: backend 267 (birim 207, entegrasyon 56, mimari 4), mobil 129, yönetici paneli 58 test;
  panel gerçek API ile tarayıcıda denendi.

## DIR alanları

[Dersteki DIR şablonunun alanlarını ve skorunu buraya ekleyin.]
