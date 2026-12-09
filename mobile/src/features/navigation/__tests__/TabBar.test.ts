import { TAB_ROUTES, TAB_SCREEN_OPTIONS, tabsFor } from '@/features/navigation/TabBar';

/** Sekme adresi → yığındaki rota adı ("/pazar" klasörün index dosyası). */
function routeOf(href: string) {
  const name = href.slice(1);
  return name === 'pazar' ? 'pazar/index' : name;
}

describe('sekme geçişi', () => {
  it('fades every tab screen in place instead of sliding it in like a new page', () => {
    const hrefs = new Set(
      [
        ['driver', true],
        ['driver', false],
        ['shipper', true],
        ['shipper', false],
      ].flatMap(([role, active]) => tabsFor(role as string, active as boolean).map((tab) => tab.href)),
    );
    hrefs.delete('/'); // Ana sayfa yığının kökü, hiç itilmez.

    // Yeni bir sekme eklenince geçiş ayarı unutulursa bu test kırılır.
    expect([...hrefs].map(routeOf).sort()).toEqual([...TAB_ROUTES].sort());
    expect(TAB_SCREEN_OPTIONS).toEqual({ animation: 'fade', animationDuration: 200, gestureEnabled: false });
  });
});
