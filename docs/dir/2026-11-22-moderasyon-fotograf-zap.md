# DIR kaydı: UC-06 5a yorum moderasyonu, mobilde fotoğraf görüntüleme, OWASP ZAP güvenlik taraması

- **Tarih:** 22 Kasım 2026
- **YZ aracı:** Claude (Anthropic), model Claude Opus 5.5, ajan modunda
- **Kullanan:** Berat Kaan TUNALI (inceleme bekliyor)
- **Dal:** `feature/moderasyon-ve-fotograflar` (`feature/FR-06-osrm-ve-nfr` üzerine) · PR #18

## Ne için kullanıldı?

Kişi "devam ettir, bana sorma" dedi. Claude, önceki DIR kayıtlarında "sonraki iş" olarak bırakılan açıkları ve test
raporundaki "yapılmayanlar" bölümünü tarayıp üç iş seçti:

- **UC-06 5a:** Yorum gizleme ucu backend'de vardı ama panelde ekranı yoktu. Panelde kullanıcı sayfasına "Aldığı puanlar
  ve yorumlar" bölümü eklendi; yorum gizlenip yeniden yayınlanabiliyor.
- **UC-12, UC-13:** Mobilde teslim, itiraz ve mesaj fotoğrafları yalnızca "fotoğraflı" diye yazıyordu. Artık açılıyor.
  İstek oturum token'ıyla gidiyor; sunucu `no-store` döndüğü için fotoğraf cihazda önbelleğe yazılmıyor.
- **Faz 4 güvenlik testi:** Test raporunda "sızma testi yapılmadı" yazıyordu. Oturum açmış kullanıcı olarak OWASP ZAP
  API taraması CI'a eklendi. Tarama 120 kuraldan birinde düşük riskli bir başlık sorunu buldu; düzeltildi.

## Kararlar (ekip onayı gerekiyor)

| Konu | Karar | Gerekçe |
| --- | --- | --- |
| Puanlayanın adı | Yalnızca yönetici görür | Şikâyeti değerlendirmek için gerekli; profilde hâlâ gizli (NFR-03) |
| Gizlenen yorum | Geri açılabilir | Yanlış gizleme geri alınabilsin |
| Moderasyon kaydı | Hesap geçmişine yazılmıyor | Sonraki iş: R5 denetim kaydına eklenebilir |
| ZAP kapısı | Enjeksiyon, XSS, dizin geçişi ve XXE FAIL; diğer her uyarı da işi kırmızı yapar | Yeni bir uyarı gözden kaçmasın |
| Tarama kimliği | Yalnızca şoför | İşveren ve yönetici uçları için ikinci tarama sonraki iş |

## Doğrulama

- **CI (PR #18):** Birim 380, entegrasyon 90, mimari 4. Mobil 270, panel 72. Lint, tip ve 44 px denetimi temiz.
- **ZAP:** İlk çalışmada 119/120 (CORP başlığı). Düzeltmeden sonra 120/120, 699 URL.
- **İnceleme:** ZAP raporu insan tarafından incelenmedi; ZAP'ın "geçti" demesi açık olmadığını kanıtlamaz (C4).
- Telefonda fotoğraf açma ve panelde moderasyonun elle denenmesi: [ ]
- İnceleyen: [ ]
