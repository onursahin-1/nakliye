"""
Faz 4 (iii): modül bazında McCabe (cyclomatic) karmaşıklık raporu.

Kullanım (repo kökünden):
    pip install lizard==1.26.1
    python tools/metrics/mccabe.py > docs/kalite/mccabe-olcum.md

Ölçüm aracı lizard (https://github.com/terryyin/lizard): C#, TypeScript ve TSX'i aynı kurallarla sayar.
McCabe sayısı = 1 + karar noktası (if, else if, for, foreach, while, case, catch, &&, ||, ?:, ??).
Testler, EF migration'ları (üretilmiş kod) ve test yardımcıları ölçüme girmez.
"""

from __future__ import annotations

import csv
import io
import statistics
import subprocess
import sys
from collections import defaultdict
from dataclasses import dataclass

SOURCES = ["backend/src", "mobile/src", "admin/src"]
EXCLUDES = ["*/Migrations/*", "*/__tests__/*", "*.test.*", "*/test/*"]
THRESHOLD = 10  # NFR-06: fonksiyon başına en fazla 10 (CI'da CA1502 ve ESLint complexity).
BANDS = [(1, 4, "1–4"), (5, 7, "5–7"), (8, 10, "8–10"), (11, 10_000, "> 10")]


@dataclass
class Fn:
    module: str
    name: str
    file: str
    line: int
    nloc: int
    ccn: int


def module_of(path: str) -> str:
    parts = path.split("/")
    if parts[0] == "backend":
        # backend/src/Nakliye.Application/Market/... → Application · Market
        layer = parts[2].removeprefix("Nakliye.")
        sub = parts[3] if len(parts) > 4 else "(kök)"
        return f"Backend · {layer} · {sub}"
    app = "Mobil" if parts[0] == "mobile" else "Panel"
    if parts[2] == "features" and len(parts) > 4:
        return f"{app} · {parts[3]}"
    return f"{app} · {parts[2]}"


def measure() -> list[Fn]:
    args = [sys.executable, "-m", "lizard", "-l", "csharp", "-l", "typescript", "-l", "tsx", "--csv"]
    for pattern in EXCLUDES:
        args += ["-x", pattern]
    out = subprocess.run(args + SOURCES, capture_output=True, text=True, check=True).stdout
    rows = csv.reader(io.StringIO(out))
    return [Fn(module_of(r[6]), r[7], r[6], int(r[9]), int(r[0]), int(r[1])) for r in rows]


def band_counts(fns: list[Fn]) -> list[int]:
    return [sum(lo <= f.ccn <= hi for f in fns) for lo, hi, _ in BANDS]


def main() -> None:
    fns = measure()
    by_module: dict[str, list[Fn]] = defaultdict(list)
    for fn in fns:
        by_module[fn.module].append(fn)

    print("# McCabe ölçümü (otomatik üretildi)\n")
    print(f"Araç: lizard · Eşik: {THRESHOLD} · Ölçülen fonksiyon: {len(fns)} · Toplam NLOC: {sum(f.nloc for f in fns)}\n")
    print("| Bant | " + " | ".join(label for *_, label in BANDS) + " |")
    print("| --- | " + " | ".join("---:" for _ in BANDS) + " |")
    print("| Fonksiyon sayısı | " + " | ".join(str(c) for c in band_counts(fns)) + " |\n")

    print("## Modül bazında\n")
    print("| Modül | Fonksiyon | NLOC | Ort. CCN | Medyan | En yüksek | 8–10 | > 10 |")
    print("| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |")
    for module in sorted(by_module):
        items = by_module[module]
        ccns = [f.ccn for f in items]
        bands = band_counts(items)
        print(
            f"| {module} | {len(items)} | {sum(f.nloc for f in items)} | {statistics.mean(ccns):.2f} | "
            f"{statistics.median(ccns):g} | {max(ccns)} | {bands[2]} | {bands[3]} |"
        )

    print("\n## En karmaşık 15 fonksiyon\n")
    print("| CCN | NLOC | Fonksiyon | Dosya |")
    print("| ---: | ---: | --- | --- |")
    for fn in sorted(fns, key=lambda f: (-f.ccn, -f.nloc))[:15]:
        print(f"| {fn.ccn} | {fn.nloc} | `{fn.name}` | `{fn.file}:{fn.line}` |")


if __name__ == "__main__":
    main()
