import { useRouter } from 'expo-router';
import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuthStore } from '@/stores/authStore';
import { BellIcon, BriefcaseIcon, HomeIcon, SearchIcon, UserIcon } from '@/ui/icons';
import { colors, shadow } from '@/ui/theme';
import { Tappable } from '@/ui/Tappable';

export type TabHref = '/' | '/pazar' | '/taleplerim' | '/bildirimler' | '/hesap';

type Tab = { href: TabHref; label: string; icon: (color: string) => ReactElement };

const HOME: Tab = { href: '/', label: 'Ana sayfa', icon: (c) => <HomeIcon size={24} color={c} /> };
const SEARCH: Tab = { href: '/pazar', label: 'Yük ara', icon: (c) => <SearchIcon size={24} strokeWidth={2.2} color={c} /> };
const JOBS: Tab = { href: '/taleplerim', label: 'Taleplerim', icon: (c) => <BriefcaseIcon size={24} color={c} /> };
const INBOX: Tab = { href: '/bildirimler', label: 'Bildirimler', icon: (c) => <BellIcon size={24} color={c} /> };
const ACCOUNT: Tab = { href: '/hesap', label: 'Hesabım', icon: (c) => <UserIcon size={24} color={c} /> };

/** Rol ve hesap durumuna göre sekmeler: yük arama ve talepler yalnızca onaylı şoförde. */
export function tabsFor(role: string | undefined, active: boolean): Tab[] {
  if (role === 'driver' && active) return [HOME, SEARCH, JOBS, ACCOUNT];
  return [HOME, INBOX, ACCOUNT];
}

/**
 * Sekme ekranlarının geçişi. Sekmeler yığında ayrı ekran olduğu için varsayılan "yeni sayfa" kayması
 * (sağdan itme, geri dönüşte sola kayma) kullanılıyordu. Sekmeli uygulamalardaki gibi ekran yerinde, kısa bir
 * solmayla değişir (iOS'ta 200 ms; Android kendi solma süresini kullanır). Kenardan kaydırıp önceki sekmeye
 * dönme kapalı: sekmeler arasında geri gitme yok, Android geri tuşu ana sayfaya döner.
 */
export const TAB_SCREEN_OPTIONS = { animation: 'fade', animationDuration: 200, gestureEnabled: false } as const;

/** Yığında sekme olarak açılan ekranların rota adları (ana sayfa yığının kökü, hiç itilmez). */
export const TAB_ROUTES = ['pazar/index', 'taleplerim', 'bildirimler', 'hesap'] as const;

/** Sekme ekranlarında içeriğin çubuğun altında kalmaması için bırakılacak boşluk. */
export const TAB_BAR_SPACE = 112;

/**
 * Ekranın altında yüzen koyu sekme çubuğu; seçili sekme sarı dairede.
 * Sekmeler arasında geçiş yığını büyütmez: ana sayfaya dönüş geçmişi kapatır, diğerleri birbirinin yerine açılır.
 */
export function TabBar({ active }: { active: TabHref }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const user = useAuthStore((state) => state.user);
  const tabs = tabsFor(user?.role, user?.status === 'active');

  const go = (href: TabHref) => {
    if (href === active) return;
    if (href === '/') {
      if (router.canGoBack()) router.dismissTo('/');
      else router.replace('/');
    } else if (active === '/') router.push(href);
    else router.replace(href);
  };

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: Math.max(insets.bottom, 12) + 8 }]}>
      <View accessibilityRole="tablist" style={styles.bar}>
        {tabs.map((tab) => {
          const on = tab.href === active;
          return (
            <Tappable
              haptic="selection"
              key={tab.href}
              accessibilityRole="button"
              accessibilityLabel={tab.label}
              accessibilityState={{ selected: on }}
              onPress={() => go(tab.href)}
              style={styles.item}>
              <View style={[styles.dot, on && styles.dotOn]}>{tab.icon(on ? colors.accentText : colors.inkMuted)}</View>
            </Tappable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  bar: {
    width: '84%',
    maxWidth: 360,
    height: 68,
    paddingHorizontal: 8,
    borderRadius: 34,
    backgroundColor: colors.ink,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    ...shadow,
    shadowOpacity: 0.22,
  },
  item: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  dotOn: { backgroundColor: colors.accent },
});
