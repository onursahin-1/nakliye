import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/ui/Text';
import { ChevronLeftIcon } from '@/ui/icons';
import { Tappable } from '@/ui/Tappable';
import { colors, radius } from '@/ui/theme';

export type HeroPill = { label: string; tone: 'live' | 'accent' | 'muted' };

type Props = {
  /** Geri düğmesinin erişilebilirlik adı ("Yük pazarına dön"). */
  backLabel: string;
  onBack: () => void;
  /** Geri düğmesinin yanındaki küçük başlık ("Yük ilanı", "İş"). */
  title: string;
  pill?: HeroPill | null;
  /** Altına bir bilet ya da kart binecekse başlık aşağı doğru uzar. */
  overlap?: boolean;
  /** Başlık ekranın adı olarak büyük ve beyaz yazılır ("Bildirimler", "Yük tercihlerim"). */
  large?: boolean;
  /** Büyük başlığın üstündeki sarı küçük satır ("İŞVERENLERİN GÖRDÜĞÜ"). */
  kicker?: string;
  /** Rozet yerine sağda duran öğe (baş harf yuvarlağı). */
  right?: ReactNode;
  children?: ReactNode;
};

/** B3 "koyu bilet" başlığı: geri, küçük başlık, durum rozeti ve altında ekranın büyük satırları. */
export function DarkHero({ backLabel, onBack, title, pill = null, overlap = false, large = false, kicker, right, children }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.hero, { paddingTop: insets.top + 12 }, overlap && styles.overlap]}>
      <View style={styles.top}>
        <Tappable accessibilityRole="button" accessibilityLabel={backLabel} onPress={onBack} hitSlop={8} style={styles.back}>
          <ChevronLeftIcon size={22} color={colors.inkText} />
        </Tappable>
        {large ? (
          <View style={styles.titleBox}>
            {kicker ? <Text style={styles.kicker}>{kicker}</Text> : null}
            <Text accessibilityRole="header" style={styles.titleLarge} numberOfLines={2}>
              {title}
            </Text>
          </View>
        ) : (
          <Text style={styles.title}>{title}</Text>
        )}
        {pill ? <Pill pill={pill} /> : null}
        {right}
      </View>
      {children ? <View style={styles.body}>{children}</View> : null}
    </View>
  );
}

function Pill({ pill }: { pill: HeroPill }) {
  if (pill.tone === 'accent') {
    return (
      <View style={[styles.pill, styles.pillAccent]}>
        <Text style={styles.pillAccentText}>{pill.label}</Text>
      </View>
    );
  }
  return (
    <View style={styles.pill}>
      <View style={[styles.dot, { backgroundColor: pill.tone === 'live' ? LIVE : colors.inkMuted }]} />
      <Text style={styles.pillText}>{pill.label}</Text>
    </View>
  );
}

/** Koyu zeminde okunan yeşil (açık zemindeki `success` koyu zeminde kaybolur). */
export const LIVE = '#5BD08A';

/** Koyu başlığın içindeki yazılar için ortak biçimler. */
export const heroText = StyleSheet.create({
  label: { fontSize: 14, color: colors.inkMuted },
  amount: { fontSize: 44, lineHeight: 50, fontWeight: '800', letterSpacing: -1, color: colors.accent },
  big: { fontSize: 28, lineHeight: 34, fontWeight: '800', letterSpacing: -0.6, color: colors.inkText },
  line: { fontSize: 14, lineHeight: 20, color: colors.inkMuted },
});

const styles = StyleSheet.create({
  hero: { paddingHorizontal: 20, paddingBottom: 26, backgroundColor: colors.ink, borderBottomLeftRadius: 32, borderBottomRightRadius: 32 },
  overlap: { paddingBottom: 116 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  back: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.inkRaised, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, fontSize: 17, color: colors.inkMuted },
  titleBox: { flex: 1, gap: 2 },
  titleLarge: { fontSize: 30, lineHeight: 34, fontWeight: '800', letterSpacing: -0.8, color: colors.inkText },
  kicker: { fontSize: 13, fontWeight: '800', letterSpacing: 1.2, color: colors.accent },
  body: { marginTop: 18, gap: 2 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: colors.inkRaised },
  pillAccent: { backgroundColor: colors.accent },
  dot: { width: 8, height: 8, borderRadius: 4 },
  pillText: { fontSize: 14, fontWeight: '700', color: colors.inkText },
  pillAccentText: { fontSize: 13, fontWeight: '800', letterSpacing: 1, color: colors.accentText },
});
