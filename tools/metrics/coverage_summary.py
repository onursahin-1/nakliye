"""
K7 kapsam özeti: coverlet'in cobertura çıktısından modül toplamları ve en çok kapsanmamış satırı olan sınıflar.
CI'da test adımından sonra çalışır; hangi kodun testsiz kaldığı log'da görünür.

Kullanım: python tools/metrics/coverage_summary.py backend/tests/Nakliye.UnitTests/TestResults/coverage/coverage.cobertura.xml
"""

from __future__ import annotations

import sys
import xml.etree.ElementTree as ET
from collections import defaultdict


def main(path: str, top: int = 15) -> None:
    root = ET.parse(path).getroot()
    print(f"Toplam: satır %{float(root.get('line-rate')) * 100:.1f} · dal %{float(root.get('branch-rate')) * 100:.1f}")
    classes: dict[str, list[int]] = defaultdict(lambda: [0, 0, 0, 0])
    for package in root.find("packages"):
        for cls in package.find("classes"):
            # Derleyicinin ürettiği iç sınıflar (async, lambda) ana sınıfa sayılır.
            name = cls.get("name").split("/")[0].split("<")[0]
            stats = classes[name]
            for line in cls.find("lines"):
                stats[0] += 1
                stats[1] += int(line.get("hits")) > 0
                if line.get("branch") == "True":
                    covered, total = line.get("condition-coverage", "0% (0/0)").split("(")[1].rstrip(")").split("/")
                    stats[2] += int(total)
                    stats[3] += int(covered)
    rows = sorted(((s[0] - s[1], name, s) for name, s in classes.items() if s[0] >= 10), reverse=True)[:top]
    print(f"\nEn çok kapsanmamış satırı olan {top} sınıf:")
    for missing, name, s in rows:
        print(f"  {missing:4d} satır eksik · satır %{s[1] / s[0] * 100:5.1f} · dal {s[3]}/{s[2]} · {name}")


if __name__ == "__main__":
    main(sys.argv[1])
