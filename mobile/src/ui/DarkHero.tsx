import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/ui/Text';
import { ChevronLeftIcon } from '@/ui/icons';
import { Tappable } from '@/ui/Tappable';
import { Waves } from '@/ui/Waves';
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
  /** Yön 1: başlık geri düğmesinin yanında büyük yazılır, arkada dalga çizgileri çıkar. */
  large?: boolean;
  /** Büyük başlığın üstündeki küçük sarı satır ("ORD → ANK · YARIN 08:00"). */
  kicker?: string;
  /** Başlık satırının sağı (rozet yerine bir düğme). */
  right?: ReactNode;
  children?: ReactNode;
};

/** B3 "koyu bilet" başlığı: geri, küçük başlık, durum rozeti ve altında ekranın büyük satırları. */
export function DarkHero({ overlap = false, large = false, children, ...top }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.hero, { paddingTop: insets.top + 12 }, overlap && styles.overlap, large && styles.heroLarge]}>
      {large ? <Waves /> : null}
      <HeroTop {...top} large={large} />
      {children ? <View style={styles.body}>{children}</View> : null}
    </View>
  );
}

function HeroTop({ backLabel, onBack, title, pill = null, large, kicker, right }: Omit<Props, 'overlap' | 'children'>) {
  return (
    <View style={styles.top}>
      <Tappable accessibilityRole="button" accessibilityLabel={backLabel} onPress={onBack} hitSlop={8} style={styles.back}>
        <ChevronLeftIcon size={22} color={colors.inkText} />
      </Tappable>
      <View style={styles.titleBox}>
        {kicker ? (
          <Text style={styles.kicker} numberOfLines={1}>
            {kicker}
          </Text>
        ) : null}
        <Text accessibilityRole={large ? 'header' : undefined} style={large ? styles.titleLarge : styles.title} numberOfLines={large ? 1 : undefined}>
          {title}
        </Text>
      </View>
      {pill ? <Pill pill={pill} /> : null}
      {right}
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
  heroLarge: { overflow: 'hidden' },
  titleBox: { flex: 1 },
  title: { fontSize: 17, color: colors.inkMuted },
  titleLarge: { fontSize: 26, lineHeight: 32, fontWeight: '800', letterSpacing: -0.8, color: colors.inkText },
  kicker: { fontSize: 12, fontWeight: '700', letterSpacing: 1.2, color: colors.accent },
  body: { marginTop: 18, gap: 2 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: colors.inkRaised },
  pillAccent: { backgroundColor: colors.accent },
  dot: { width: 8, height: 8, borderRadius: 4 },
  pillText: { fontSize: 14, fontWeight: '700', color: colors.inkText },
  pillAccentText: { fontSize: 13, fontWeight: '800', letterSpacing: 1, color: colors.accentText },
});
