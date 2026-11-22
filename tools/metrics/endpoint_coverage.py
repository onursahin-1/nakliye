"""
Uç kapsamı (TC-71): Api/Endpoints altındaki her uç, entegrasyon testlerinde en az bir kez çağrılıyor mu?
Hiç çağrılmayan uç varsa listeler ve 1 ile çıkar; CI'da yeni uç testsiz birleşemez.

Rota şablonları ({id:guid} vb.) testteki herhangi bir parça ya da {değişken} ile eşleşir.
Kullanım: python tools/metrics/endpoint_coverage.py backend
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

GROUP = re.compile(r'var (\w+) = app\.MapGroup\("([^"]+)"')
ROUTE = re.compile(r'(\w+)\.Map(Get|Post|Put|Delete|Patch)\("([^"]*)"')
SEGMENT = r'(\{[^}]*\}|[^"/?{}]+)'


def endpoints(source: str) -> list[tuple[str, str]]:
    groups = dict(GROUP.findall(source))
    found = []
    for owner, verb, path in ROUTE.findall(source):
        route = (groups.get(owner, "") + path).rstrip("/") or "/"
        found.append((verb.upper(), route))
    return found


def pattern(route: str) -> re.Pattern[str]:
    parts = [SEGMENT if part.startswith("{") else re.escape(part) for part in route.split("/")]
    # Testteki adres tırnakla ya da sorgu (?) ile biter; daha uzun bir rotanın öneki sayılmaz.
    return re.compile("/".join(parts) + r'(?=["?])')


def main(backend: str) -> int:
    root = Path(backend)
    tests = "\n".join(p.read_text(encoding="utf-8") for p in (root / "tests" / "Nakliye.IntegrationTests").glob("*.cs"))
    missing = []
    total = 0
    for file in sorted((root / "src" / "Nakliye.Api" / "Endpoints").glob("*.cs")):
        for verb, route in endpoints(file.read_text(encoding="utf-8")):
            total += 1
            if not pattern(route).search(tests):
                missing.append(f"  {verb} {route}  ({file.name})")
    print(f"Uç kapsamı: {total - len(missing)}/{total} uç entegrasyon testinde çağrılıyor.")
    if missing:
        print("Hiç çağrılmayan uçlar:")
        print("\n".join(missing))
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else "backend"))
