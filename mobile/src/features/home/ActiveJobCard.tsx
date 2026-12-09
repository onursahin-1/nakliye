import { StyleSheet, View } from 'react-native';

import { Text } from '@/ui/Text';
import { clock, km, money } from '@/features/listings/format';
import type { Job } from '@/features/matching/api';
import { ArrowUpRightIcon, TruckSolidIcon } from '@/ui/icons';
import { colors, radius, shadow } from '@/ui/theme';

import { JOB_STAGE, upper, whenText } from './homeModel';
import { Tappable } from '@/ui/Tappable';

/**
 * Ana ekrandaki koyu "aktif iş" kartı: güzergah, durumun ilerleme çubuğu, mesafe, varış ve emanetteki tutar.
 * Şoför de işveren de görür; işveren için tutar navlundur.
 */
export function ActiveJobCard({ job, role, onOpen }: { job: Job; role: 'driver' | 'shipper'; onOpen: () => void }) {
  const stage = JOB_STAGE[job.status];
  const route = `${job.pickup.province} → ${job.delivery.province}`;
  const arrival = job.estimatedArrivalAt ?? job.delivery.to;
  const amount = role === 'driver' ? job.driverPayout : job.freight;
  const left = `${Math.round(stage.progress * 100)}%` as const;

  return (
    <Tappable accessibilityRole="button" accessibilityLabel={`Aktif iş: ${route}, ${stage.label}. İşi aç`} onPress={onOpen} style={styles.card}>
      <View style={styles.head}>
        <View style={styles.flex}>
          <Text style={styles.kicker}>{upper(`Aktif iş · ${stage.label}`)}</Text>
          <Text style={styles.route} numberOfLines={1} adjustsFontSizeToFit>
            {route}
          </Text>
        </View>
        <View style={styles.open}>
          <ArrowUpRightIcon size={20} color={colors.inkText} />
        </View>
      </View>

      <View style={styles.track} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(stage.progress * 100) }}>
        <View style={[styles.fill, { width: left }]} />
        <View style={[styles.truck, { left }]}>
          <TruckSolidIcon size={20} color={colors.accentText} />
        </View>
      </View>
      <View style={styles.ends}>
        <Text style={styles.end} numberOfLines={1}>
          {job.pickup.district} · {clock(new Date(job.pickup.from))}
        </Text>
        <Text style={styles.end} numberOfLines={1}>
          {job.delivery.district}
        </Text>
      </View>

      <View style={styles.divider} />
      <View style={styles.stats}>
        <Stat label="Mesafe" value={km(job.distanceKm)} />
        <Stat label={job.estimatedArrivalAt ? 'Tahmini varış' : 'Teslim en geç'} value={whenText(arrival)} />
        <Stat label={role === 'driver' ? 'Emanette' : 'Navlun'} value={money(amount)} accent alignEnd />
      </View>
    </Tappable>
  );
}

function Stat({ label, value, accent = false, alignEnd = false }: { label: string; value: string; accent?: boolean; alignEnd?: boolean }) {
  return (
    <View style={[styles.stat, alignEnd && styles.statEnd]}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={[styles.statValue, accent && styles.statAccent]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 20, borderRadius: radius.sheet, backgroundColor: colors.ink, ...shadow, shadowOpacity: 0.18 },
  flex: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  kicker: { fontSize: 12, fontWeight: '800', letterSpacing: 1.6, color: colors.accent },
  route: { marginTop: 6, fontSize: 26, fontWeight: '800', letterSpacing: -0.6, color: colors.inkText },
  open: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.inkRaised, alignItems: 'center', justifyContent: 'center' },
  track: { marginTop: 22, height: 6, borderRadius: 3, backgroundColor: colors.inkRaised, justifyContent: 'center' },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: 3, backgroundColor: colors.accent },
  truck: {
    position: 'absolute',
    marginLeft: -20,
    width: 40,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ends: { marginTop: 14, flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  end: { flexShrink: 1, fontSize: 14, color: colors.inkMuted },
  divider: { marginTop: 16, height: 1, backgroundColor: colors.inkRaised },
  stats: { marginTop: 14, flexDirection: 'row', gap: 8 },
  stat: { flex: 1, gap: 2 },
  statEnd: { alignItems: 'flex-end' },
  statLabel: { fontSize: 13, color: colors.inkMuted },
  statValue: { fontSize: 19, fontWeight: '800', letterSpacing: -0.3, color: colors.inkText },
  statAccent: { color: colors.accent },
});
