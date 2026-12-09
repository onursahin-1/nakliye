"""Nakliye logosu: sarı zemin üstünde kasasında "N" yazan koyu kamyon ve kesik çizgili yol.

Bütün çıktılar aynı 100x100 ölçekli çizimden üretilir:
  python tools/logo/make_logo.py
Üretilenler:
  mobile/assets/icon.png, splash-icon.png, android-icon-*.png, favicon.png
  admin/public/favicon.svg
SVG çizimi mobil (src/ui/Logo.tsx) ve panel (src/ui/Logo.tsx) bileşenlerinde de aynıdır.
"""

from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
YELLOW = (240, 177, 59, 255)  # #F0B13B
INK = (42, 45, 51, 255)  # #2A2D33
WHITE = (255, 255, 255, 255)
CLEAR = (0, 0, 0, 0)

# Kamyonun 100 birimlik çizimdeki parçaları (dikeyde ortalanması için 7 birim yukarı kaydırılır).
TRAILER = (12, 32, 57, 62)
CAB = [(60, 40), (73, 40), (85, 52), (85, 62), (60, 62)]
WINDOW = [(64, 44), (71.5, 44), (78, 51), (64, 51)]
# Kasadaki kalın "N" (Nakliye).
LETTER = [(25.5, 55), (25.5, 39), (31, 39), (38.5, 48), (38.5, 39), (44, 39), (44, 55), (38.5, 55), (31, 46), (31, 55)]
WHEELS = [(27, 66), (73, 66)]
ROAD = [(12, 78, 26, 82), (34, 78, 48, 82), (56, 78, 70, 82), (78, 78, 88, 82)]
SHIFT = -7


def draw_truck(img: Image.Image, scale: float, ox: float, oy: float, body, cut) -> None:
    """Kamyonu ölçekleyip (ox, oy) kaydırmasıyla çizer. `cut`: pencere ve tekerlek boşluğunun rengi."""
    d = ImageDraw.Draw(img)
    p = lambda x, y: (ox + x * scale, oy + (y + SHIFT) * scale)  # noqa: E731
    box = lambda b: (*p(b[0], b[1]), *p(b[2], b[3]))  # noqa: E731
    d.rounded_rectangle(box(TRAILER), radius=4 * scale, fill=body)
    d.polygon([p(*pt) for pt in CAB], fill=body)
    d.polygon([p(*pt) for pt in WINDOW], fill=cut)
    d.polygon([p(*pt) for pt in LETTER], fill=cut)
    for cx, cy in WHEELS:
        for r, color in ((10, cut), (7.5, body), (2.8, cut)):
            d.ellipse(box((cx - r, cy - r, cx + r, cy + r)), fill=color)
    for dash in ROAD:
        d.rounded_rectangle(box(dash), radius=2 * scale, fill=body)


def render(size: int, *, background, body, cut, content: float = 1.0, rounded: bool = False) -> Image.Image:
    """4 kat büyük çizip küçültür (kenar yumuşatma). `content`: kamyonun kaplayacağı oran."""
    big = size * 4
    img = Image.new('RGBA', (big, big), CLEAR)
    if background is not None:
        d = ImageDraw.Draw(img)
        if rounded:
            d.rounded_rectangle((0, 0, big - 1, big - 1), radius=big * 0.22, fill=background)
        else:
            d.rectangle((0, 0, big, big), fill=background)
    scale = big / 100 * content
    offset = (big - 100 * scale) / 2
    draw_truck(img, scale, offset, offset, body, cut)
    return img.resize((size, size), Image.LANCZOS)


def svg(rounded: bool = True) -> str:
    """Panel favicon'u ve bileşenler için aynı çizimin SVG hali."""
    def pts(points):
        return ' '.join(f'{x:g},{y + SHIFT:g}' for x, y in points)

    t = TRAILER
    parts = [
        f'<rect width="100" height="100" rx="{22 if rounded else 0}" fill="#F0B13B"/>',
        f'<rect x="{t[0]}" y="{t[1] + SHIFT}" width="{t[2] - t[0]}" height="{t[3] - t[1]}" rx="4" fill="#2A2D33"/>',
        f'<polygon points="{pts(CAB)}" fill="#2A2D33"/>',
        f'<polygon points="{pts(WINDOW)}" fill="#F0B13B"/>',
        f'<polygon points="{pts(LETTER)}" fill="#F0B13B"/>',
    ]
    for cx, cy in WHEELS:
        parts.append(f'<circle cx="{cx}" cy="{cy + SHIFT}" r="10" fill="#F0B13B"/>')
        parts.append(f'<circle cx="{cx}" cy="{cy + SHIFT}" r="7.5" fill="#2A2D33"/>')
        parts.append(f'<circle cx="{cx}" cy="{cy + SHIFT}" r="2.8" fill="#F0B13B"/>')
    for x1, y1, x2, y2 in ROAD:
        parts.append(f'<rect x="{x1}" y="{y1 + SHIFT}" width="{x2 - x1}" height="{y2 - y1}" rx="2" fill="#2A2D33"/>')
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">' + ''.join(parts) + '</svg>\n'


def main() -> None:
    assets = ROOT / 'mobile' / 'assets'
    # iOS ve genel ikon: köşeleri sistem yuvarlar, zemin dolu.
    render(1024, background=YELLOW, body=INK, cut=YELLOW, content=0.78).save(assets / 'icon.png')
    # Android uyarlanabilir ikon: zemin ayrı, kamyon güvenli alanda (ortadaki %66).
    Image.new('RGBA', (512, 512), YELLOW).save(assets / 'android-icon-background.png')
    render(512, background=None, body=INK, cut=YELLOW, content=0.55).save(assets / 'android-icon-foreground.png')
    render(432, background=None, body=WHITE, cut=CLEAR, content=0.55).save(assets / 'android-icon-monochrome.png')
    # Açılış ekranı: sarı zemin app.json'da; görsel yalnızca koyu kamyon.
    render(1024, background=None, body=INK, cut=YELLOW, content=1.0).save(assets / 'splash-icon.png')
    render(48, background=YELLOW, body=INK, cut=YELLOW, content=0.8, rounded=True).save(assets / 'favicon.png')
    (ROOT / 'admin' / 'public' / 'favicon.svg').write_text(svg(), encoding='utf-8')
    render(512, background=YELLOW, body=INK, cut=YELLOW, content=0.78, rounded=True).save(ROOT / 'tools' / 'logo' / 'logo-onizleme.png')
    print('logo dosyaları üretildi')


if __name__ == '__main__':
    main()
