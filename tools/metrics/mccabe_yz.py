"""
McCabe karmaşıklığı: DIR'de yapay zekâ kullanımı beyan edilmiş commit'lerden gelen kod ile beyan edilmemiş kod.

Kullanım (repo kökünden):
    pip install lizard==1.26.1
    python tools/metrics/mccabe_yz.py > docs/kalite/mccabe-yz-karsilastirma.md

Yöntem:
1. Fonksiyonlar `mccabe.py` ile aynı araç, kaynak ve dışlama kurallarıyla ölçülür (lizard; testler ve migration'lar yok).
2. Her fonksiyonun satırları `git blame` ile commit'lere bağlanır; satırlarının çoğunu son değiştiren commit fonksiyonun
   commit'idir.
3. Commit "YZ beyanlı" sayılır, eğer `docs/dir/README.md` tablosunda aynı kişinin, commit tarihinden en fazla
   `DAY_WINDOW` gün uzaklıkta bir DIR satırı varsa. Bu bir yaklaşıktır: DIR kayıtları commit değil iş bazında tutuluyor.

   Araç sütununda "beyan" geçen satırlar (geriye dönük, aracı henüz yazılmamış kayıtlar) ayrı grupta sayılır.

Sınır: ölçülen şey "kim yazdı" değil "beyan var mı". YZ'siz yazılmış kodun ayrı bir grubu ancak DIR kaydı olmayan
commit'ler varsa oluşur; beyan edilmeden YZ ile yazılmış kod da o grupta görünür.
"""

from __future__ import annotations

import re
import statistics
import subprocess
import sys
import unicodedata
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from mccabe import THRESHOLD, Fn, measure  # noqa: E402

DIR_INDEX = Path("docs/dir/README.md")
DAY_WINDOW = 1
GROUPS = ("YZ beyanlı", "Kayıt var, araç beyanı bekliyor", "DIR kaydı yok")
# Git yazar adı DIR'deki adla aynı değilse buraya eklenir (küçük harf, Türkçe harfler sadeleşmiş).
ALIASES = {"ebu": "ebubekir", "kazim": "mert"}


def person(name: str) -> str:
    """Kişinin karşılaştırma anahtarı: ilk ad, küçük harf, Türkçe harfler sadeleşmiş."""
    plain = unicodedata.normalize("NFKD", name.replace("ı", "i").replace("İ", "I"))
    first = "".join(c for c in plain if not unicodedata.combining(c)).strip().lower().split()[0]
    return ALIASES.get(first, first)


def dir_rows() -> list[tuple[date, str, bool]]:
    """(tarih, kişi, araç beyan edilmiş mi). Araç sütununda "beyan" geçen satır geriye dönük, beyan bekleyen kayıttır."""
    rows = []
    for line in DIR_INDEX.read_text(encoding="utf-8").splitlines():
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        if len(cells) >= 4 and re.fullmatch(r"\d{4}-\d{2}-\d{2}", cells[0]):
            rows.append((date.fromisoformat(cells[0]), person(cells[3]), "beyan" not in cells[2].lower()))
    return rows


def commits() -> dict[str, tuple[date, str]]:
    out = subprocess.run(["git", "log", "--format=%H|%ad|%an", "--date=short"], capture_output=True, text=True, check=True).stdout
    result = {}
    for line in out.splitlines():
        sha, day, author = line.split("|", 2)
        result[sha] = (date.fromisoformat(day), person(author))
    return result


def group_of(when: date, who: str, rows: list[tuple[date, str, bool]]) -> str:
    near = [declared for r_when, r_who, declared in rows if who == r_who and abs((when - r_when).days) <= DAY_WINDOW]
    if any(near):
        return GROUPS[0]
    return GROUPS[1] if near else GROUPS[2]


def blame(path: str) -> list[str]:
    """Dosyanın her satırını son değiştiren commit (1'den başlayan satır numarasına göre, 0. eleman boş)."""
    out = subprocess.run(["git", "blame", "--porcelain", "--", path], capture_output=True, text=True, check=True).stdout
    owners = [""]
    for line in out.splitlines():
        match = re.match(r"^([0-9a-f]{40}) \d+ (\d+)", line)
        if match:
            owners.append(match.group(1))
    return owners


def end_lines() -> dict[tuple[str, int], int]:
    """lizard CSV'sinde bitiş satırı yok; aynı ölçümü bitiş satırıyla tekrar okur."""
    import csv
    import io

    from mccabe import EXCLUDES, SOURCES

    args = [sys.executable, "-m", "lizard", "-l", "csharp", "-l", "typescript", "-l", "tsx", "--csv"]
    for pattern in EXCLUDES:
        args += ["-x", pattern]
    out = subprocess.run(args + SOURCES, capture_output=True, text=True, check=True).stdout
    return {(r[6], int(r[9])): int(r[10]) for r in csv.reader(io.StringIO(out))}


def summary(fns: list[Fn]) -> str:
    if not fns:
        return "| 0 | — | — | — | — | — |"
    ccn = [f.ccn for f in fns]
    high = sum(8 <= c <= THRESHOLD for c in ccn)
    return f"| {len(fns)} | {sum(f.nloc for f in fns)} | {statistics.mean(ccn):.2f} | {statistics.median(ccn):g} | {max(ccn)} | {high} (%{100 * high / len(fns):.1f}) |"


def main() -> None:
    rows = dir_rows()
    history = commits()
    ends = end_lines()
    owners_of: dict[str, list[str]] = {}
    groups: dict[str, list[Fn]] = defaultdict(list)
    by_author: dict[tuple[str, str], list[Fn]] = defaultdict(list)

    for fn in measure():
        owners = owners_of.setdefault(fn.file, blame(fn.file))
        end = ends.get((fn.file, fn.line), fn.line)
        sha, _ = Counter(owners[fn.line : end + 1]).most_common(1)[0]
        if sha not in history:
            continue  # Henüz commit edilmemiş satırlar ölçüme girmez.
        when, who = history[sha]
        group = group_of(when, who, rows)
        groups[group].append(fn)
        by_author[(who, group)].append(fn)

    print("# McCabe: DIR kaydına göre YZ beyanlı ve beyansız kod (otomatik üretildi)\n")
    print(f"Araç: lizard · Eşik: {THRESHOLD} · Yöntem ve sınırlar: `tools/metrics/mccabe_yz.py` başındaki açıklama.\n")
    print("| Grup | Fonksiyon | NLOC | Ort. CCN | Medyan | En yüksek | 8–10 |")
    print("| --- | ---: | ---: | ---: | ---: | ---: | ---: |")
    for group in GROUPS:
        print(f"| {group} " + summary(groups[group]))
    if not groups[GROUPS[2]]:
        print(
            "\n**Okuma notu:** \"DIR kaydı yok\" grubu boş. Ölçülen kodun tamamı YZ kullanımı beyan edilmiş işlerden geliyor;"
            " repoda YZ'siz yazılmış bir karşılaştırma grubu yok. Bu yüzden bu tablo \"YZ kodu insan kodundan daha az/çok"
            " karmaşık\" sonucunu desteklemez; yalnızca YZ destekli kodun eşik (10) altında kaldığını gösterir."
        )
    print("\n## Kişi bazında\n")
    print("| Kişi | Grup | Fonksiyon | NLOC | Ort. CCN | Medyan | En yüksek | 8–10 |")
    print("| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |")
    for who, group in sorted(by_author):
        print(f"| {who} | {group} " + summary(by_author[(who, group)]))


if __name__ == "__main__":
    main()
