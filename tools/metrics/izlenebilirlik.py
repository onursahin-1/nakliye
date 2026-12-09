"""
FR/NFR → use case → test izlenebilirlik tablosu.

Kullanım (repo kökünden):
    python tools/metrics/izlenebilirlik.py > docs/kalite/izlenebilirlik.md

Gereksinim–use case eşlemesi Faz 1 Çıktıları belgesinden (3.1 ve 4. bölüm) alınıp aşağıya yazıldı; test durumları
docs/kalite/test-raporu.md'deki izlenebilirlik matrisinden okunur. Yeni TC eklenince betiği yeniden çalıştırın.
"""

from __future__ import annotations

import re
from pathlib import Path

REPORT = Path("docs/kalite/test-raporu.md")

# Faz 1, 3.1: gereksinim, öncelik, use case'ler.
FR = {
    "FR-01": ("Telefon + OTP ile kayıt, rol seçimi", "M", ["UC-07"]),
    "FR-02": ("Şoför belgeleri; onaysız iş talep edemez", "M", ["UC-07", "UC-08"]),
    "FR-03": ("İşveren firma hesabı; onaysız ilan veremez", "M", ["UC-07", "UC-08"]),
    "FR-04": ("Şoför araç, ADR, yük türü, mesafe, bölge tercihleri", "M", ["UC-01"]),
    "FR-05": ("İlan oluşturma", "M", ["UC-02"]),
    "FR-06": ("Güzergah mesafesi ve önerilen fiyat", "S", ["UC-02"]),
    "FR-07": ("Başlangıç/varış, yarıçap, tarih ile arama ve sıralama", "M", ["UC-03"]),
    "FR-08": ("Belge/araçla uyuşmayan ilan gösterilmez, kabul edilemez", "M", ["UC-01", "UC-03", "UC-04"]),
    "FR-09": ("Talep, işveren onayı, ilan kapanır", "M", ["UC-04"]),
    "FR-10": ("Uygun şoförler ve teklif", "S", ["UC-04", "UC-10"]),
    "FR-11": ("Emanet ve teslim sonrası ödeme (simüle)", "M", ["UC-05"]),
    "FR-12": ("İtiraz; karar verilene kadar ödeme bekler", "S", ["UC-05", "UC-14"]),
    "FR-13": ("Karşılıklı puan ve yorum, profilde açık", "M", ["UC-06", "UC-15"]),
    "FR-14": ("İş başına bir puan, yalnız tamamlanan iş", "M", ["UC-06"]),
    "FR-15": ("Dönüş yükü önerisi", "C", ["UC-03", "UC-11"]),
    "FR-16": ("Anlık bildirim (yeni ilan, onay, ödeme)", "S", ["UC-02", "UC-04", "UC-05"]),
    "FR-17": ("Eşleşme öncesi ilan düzenleme/iptal, bildirim", "S", ["UC-09"]),
    "FR-18": ("İş durumu iki tarafa güncel görünür", "S", ["UC-05", "UC-12"]),
    "FR-19": ("Uygulama içi mesajlaşma", "C", ["UC-13"]),
    "FR-20": ("Yönetici hesap yönetimi", "M", ["UC-08"]),
}

# Faz 1, 4: use case kataloğundaki "Gereksinim" sütunu.
UC_FR = {
    "UC-01": ["FR-04", "FR-08"], "UC-02": ["FR-05", "FR-06"], "UC-03": ["FR-07", "FR-08"],
    "UC-04": ["FR-09", "FR-10"], "UC-05": ["FR-11", "FR-12"], "UC-06": ["FR-13", "FR-14"],
    "UC-07": ["FR-01", "FR-02", "FR-03"], "UC-08": ["FR-02", "FR-03", "FR-20"], "UC-09": ["FR-17"],
    "UC-10": ["FR-10"], "UC-11": ["FR-15"], "UC-12": ["FR-18"], "UC-13": ["FR-19"], "UC-14": ["FR-12"],
    "UC-15": ["FR-13"],
}

# Adlar ve ISO/IEC 25010:2023 karşılıkları 9 Aralık Paket 2 gözden geçirmesinde güncellendi (docs/kalite/nfr-irdelemesi.md).
NFR = {
    "NFR-01": ("Performans: arama p95 < 2 sn (10.000 ilan, 50 eşzamanlı kullanıcı, CI'da ubuntu-latest)", ""),
    "NFR-02": ("Güvenlik: TLS, OTP + JWT (erişim token'ı 15 dk), 3 hatalı kodda 10 dk kilit, her uçta rol bazlı yetki", ""),
    "NFR-03": ("KVKK: belgeler şifreli, telefon eşleşmeden önce gizli", ""),
    "NFR-04": ("Güvenilirlik: tek ödeme, tek eşleşme (transaction); hata anında işlem geri alınır, veri kaybolmaz", ""),
    "NFR-05": ("Etkileşim yeteneği: 3 dk içinde iş bulma; 44 px dokunma hedefi; etkileşimli öğelerde erişilebilirlik etiketi", ""),
    "NFR-06": ("Bakım: McCabe ≤ 10, backend kapsam ≥ %70",
               "CI kapıları: CA1502 ve ESLint `complexity` (McCabe), K7 (kapsam); [McCabe raporu](mccabe-raporu.md)"),
    "NFR-07": ("Esneklik: Android 10+ ve iOS 16+; sunucu tek komutla (Docker Compose) kurulur",
               "sunucu kurulumu: `e2e.yml` ve `perf.yml` her çalışmada `docker compose up` ile"),
    "NFR-08": ("Esneklik (değiştirilebilirlik): harita, bildirim, ödeme arayüz arkasında", ""),
    "NFR-09": ("Emniyet: geçerli ADR belgesi olmayan şoför tehlikeli maddeli ilana talep gönderemez",
               "TC-08 (`TC08_DriverWithoutAdr_DoesNotGetAnAdrListing`; testin adı listeye atıf yapar, asıl denetimi talebin 400 ile reddedilmesi), FR-08 kuralı"),
}
# Otomatik testle tam karşılanmayanlar: NFR-04'te ödeme servisi hatası test edilmiyor; NFR-05'in 3 dakika hedefi
# kullanıcı testi ister; NFR-07'de sunucu kurulumu CI'da doğrulanıyor ama cihaz testi yapılmadı.
PARTIAL = {"NFR-04": "◐", "NFR-05": "◐", "NFR-07": "◐"}


def test_rows() -> list[tuple[str, str]]:
    rows: list[tuple[str, str]] = []
    for line in REPORT.read_text(encoding="utf-8").splitlines():
        if re.match(r"\| \**TC-", line):
            cells = [c.strip() for c in line.strip().strip("|").split("|")]
            tc = cells[0].replace("*", "")
            if all(tc != seen for seen, _ in rows):
                rows.append((tc, cells[1]))
    return rows


def mentions(ref: str, req: str) -> bool:
    return re.search(rf"(?<![A-Z]){re.escape(req)}(?!\d)", ref) is not None


def main() -> None:
    rows = test_rows()
    print("""# İzlenebilirlik: gereksinim → use case → test

Bu tablo Faz 1 gereksinimlerini (FR-01–FR-20, NFR-01–NFR-08) ve 9 Aralık'ta eklenen NFR-09'u use case'lere ve
[test raporundaki](test-raporu.md) test durumlarına bağlar. Gereksinim–use case eşlemesi Faz 1 Çıktıları belgesinin
3.1 tablosundan alındı. Test sütunları test raporunun 2. bölümündeki matristen `tools/metrics/izlenebilirlik.py` ile
üretildi. NFR'lerin ISO/IEC 25010:2023 karşılıkları ve Faz 2 iyileştirme önerilerine verilen kararlar:
[NFR irdelemesi](nfr-irdelemesi.md).

- **Doğrudan:** Test raporunda gereksinim ID'siyle anılan TC'ler.
- **Use case üzerinden:** Gereksinimin use case'lerini sınayan diğer TC'ler.
- **Durum:** ✓ otomatik test geçiyor · ◐ kısmen (bir kısmı test ediliyor ya da protokol hazır, uygulanmadı) · ✗ test yok

## Fonksiyonel gereksinimler

| FR | Gereksinim | Öncelik | Use case | Doğrudan | Use case üzerinden | Durum |
| --- | --- | :---: | --- | --- | --- | :---: |""")
    for fr, (name, priority, ucs) in FR.items():
        direct = [tc for tc, ref in rows if mentions(ref, fr)]
        via = [tc for tc, ref in rows if tc not in direct and set(re.findall(r"UC-\d\d", ref)) & set(ucs)]
        status = "✓" if direct or via else "✗"
        print(f"| {fr} | {name} | {priority} | {', '.join(ucs)} | {', '.join(direct) or '—'} | {', '.join(via) or '—'} | {status} |")

    print("""
## Fonksiyonel olmayan gereksinimler

| NFR | Gereksinim | Test | Durum |
| --- | --- | --- | :---: |""")
    for nfr, (name, extra) in NFR.items():
        cell = ", ".join(tc for tc, ref in rows if mentions(ref, nfr))
        if extra:
            cell = f"{cell}; {extra}" if cell else extra
        status = PARTIAL.get(nfr, "✓" if cell else "✗")
        print(f"| {nfr} | {name} | {cell or '—'} | {status} |")

    print("""
## Faz 1 belgesindeki tutarsızlıklar

Faz 1'deki gereksinim tablosu (3.1) ile use case kataloğu (4) birbirini her yerde karşılamıyor. Hangisinin doğru
olduğuna ürün sahibi karar vermeli; bu belge gereksinim tablosunu esas aldı.

| FR | Use case | Tutarsızlık |
| --- | --- | --- |""")
    for fr, (_, _, ucs) in FR.items():
        for uc in ucs:
            if fr not in UC_FR[uc]:
                print(f"| {fr} | {uc} | Gereksinim tablosunda {uc} var; {uc} katalog satırında {fr} yok |")
    print("""| — | — | Bölüm 3'ün girişi "19 fonksiyonel gereksinim" diyor, tabloda 20 FR var |

## Açık kalanlar

- **NFR-01:** Yük testi yalnızca arama ucunu ölçüyor. İlan detayı ve talep onayı için yanıt süresi hedefi planlandı,
  ölçülmedi.
- **NFR-04:** Depolama hatası (`Upload_WhenStorageFails_KeepsPreviousDocumentAndLeavesNoOrphans`) ve bağlantı kopması
  (TC-74) test ediliyor. Ödeme servisinin hata verdiği durumu sınayan test yok.
- **NFR-05:** 44 px dokunma hedefi otomatik test ediliyor (TC-59). "İlk kez kullanan şoför 3 dakikada iş bulur" hedefi
  gerçek kullanıcıyla ölçülmedi (TC-49, [protokol](kullanilabilirlik-testi.md)). Erişilebilirlik etiketleri mobilde
  kullanılıyor ama bir lint kuralıyla zorunlu tutulmuyor.
- **NFR-07:** Uygulama Android 10+ ve iOS 16+ cihazlarda denenmedi. Testler web derlemesi ve Jest ile çalışıyor;
  telefonda elle protokol [hazır](uctan-uca-testi.md), sonuç tablosu boş. Sunucunun tek komutla kurulması CI'da her
  uçtan uca ve yük testi çalışmasında doğrulanıyor.
- **TC-50** (uçtan uca, 7 senaryo) bütün çekirdek akışı kapsadığı için tabloda ayrıca yazılmadı.""")


if __name__ == "__main__":
    main()
