import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/ui/Text';
import { colors, radius } from '@/ui/theme';

import type { QuoteView } from './api';
import { Mark } from './ListingUi';
import { transitProblem, type ListingDraft, type StopDraft } from './listingModel';
import { dayTitle, lengthText, minutesOf, timeline, transitLine, type Timeline } from './scheduleModel';
import { TimeSheet } from './TimeSheet';
import { Tappable } from '@/ui/Tappable';

type StopKey = 'pickup' | 'delivery';

type Props = {
  draft: ListingDraft;
  now: Date;
  quote: QuoteView | undefined;
  onChange: (key: StopKey, update: (stop: StopDraft) => StopDraft) => void;
};

/** Adım 2: yükleme ve teslim aralıkları, yol süresi ve iki günlük çizelge (tasarım: pano 24). */
export function ScheduleStep({ draft, now, quote, onChange }: Props) {
  const [editing, setEditing] = useState<StopKey | null>(null);
  const late = transitProblem(draft, now, quote ?? null);
  const transit = transitLine(draft, now, quote ?? null);

  return (
    <View style={styles.root}>
      <WindowCard kind="A" name="Yükleme" stop={draft.pickup} now={now} onPress={() => setEditing('pickup')} />
      <View style={styles.connector}>
        <View style={styles.dashed} />
        <Text style={[styles.transit, late && styles.transitLate]}>{transit ?? 'Yol süresi hesaplanıyor…'}</Text>
      </View>
      <WindowCard kind="B" name="Teslim" stop={draft.delivery} now={now} danger={!!late} onPress={() => setEditing('delivery')} />
      {late ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {late}
        </Text>
      ) : null}
      <TimelineCard data={timeline(draft, now, quote ?? null)} late={!!late} />

      <TimeSheet
        visible={editing !== null}
        title={editing === 'delivery' ? 'Teslim zamanı' : 'Yükleme zamanı'}
        now={now}
        value={draft[editing ?? 'pickup']}
        onClose={() => setEditing(null)}
        onSave={(value) => {
          if (editing) onChange(editing, (s) => ({ ...s, ...value }));
          setEditing(null);
        }}
      />
    </View>
  );
}

type CardProps = { kind: 'A' | 'B'; name: string; stop: StopDraft; now: Date; danger?: boolean; onPress: () => void };

function WindowCard({ kind, name, stop, now, danger = false, onPress }: CardProps) {
  const length = minutesOf(stop.to) - minutesOf(stop.from);
  return (
    <Tappable accessibilityRole="button" accessibilityLabel={`${name} zamanını değiştir`} onPress={onPress} style={[styles.card, danger && styles.cardDanger]}>
      <View style={styles.cardHead}>
        <Mark kind={kind} size={28} />
        <Text style={styles.cardName}>{name.toLocaleUpperCase('tr-TR')}</Text>
        <Text style={styles.change}>Değiştir</Text>
      </View>
      <Text style={styles.day}>{dayTitle(now, stop.day)}</Text>
      <Text style={styles.time}>
        {stop.from} <Text style={styles.timeDash}>–</Text> {stop.to}
      </Text>
      <Text style={styles.length}>{length > 0 ? `${lengthText(length)} ${name.toLocaleLowerCase('tr-TR')} aralığı` : 'Bitiş, başlangıçtan önce olamaz'}</Text>
    </Tappable>
  );
}

function TimelineCard({ data, late }: { data: Timeline; late: boolean }) {
  const deliveryColor = late ? colors.danger : colors.shipper;
  return (
    <View accessibilityLabel="Zaman çizelgesi" style={styles.timeline}>
      <View style={styles.labels}>
        {data.labels.map((label, i) => (
          <Text key={i} style={styles.label} numberOfLines={1}>
            {label}
          </Text>
        ))}
      </View>
      <View style={styles.track}>
        <View style={styles.rail} />
        {data.labels.slice(1).map((_, i) => (
          <View key={i} style={[styles.dayLine, { left: `${((i + 1) / data.labels.length) * 100}%` }]} />
        ))}
        <View style={[styles.bar, { left: `${data.pickup.left}%`, width: `${data.pickup.width}%`, backgroundColor: colors.accent }]} />
        {data.earliest !== null ? <View style={[styles.earliest, { left: `${data.earliest}%` }]} /> : null}
        <View style={[styles.bar, { left: `${data.delivery.left}%`, width: `${data.delivery.width}%`, backgroundColor: deliveryColor }]} />
      </View>
      <View style={styles.legend}>
        <Legend color={colors.accent} label="Yükleme" />
        <Legend color={colors.info} label="En erken varış" line />
        <Legend color={deliveryColor} label="Teslim" />
      </View>
    </View>
  );
}

function Legend({ color, label, line = false }: { color: string; label: string; line?: boolean }) {
  return (
    <View style={styles.legendItem}>
      <View style={[line ? styles.legendLine : styles.legendBox, { backgroundColor: color }]} />
      <Text style={styles.legendText}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { marginTop: 20 },
  card: { padding: 16, gap: 2, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  cardDanger: { borderColor: colors.danger },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  cardName: { flex: 1, fontSize: 13, fontWeight: '700', letterSpacing: 0.8, color: colors.textSecondary },
  change: { fontSize: 14, fontWeight: '600', color: colors.link },
  day: { fontSize: 15, color: colors.textSecondary },
  time: { fontSize: 40, fontWeight: '700', lineHeight: 46, color: colors.text, fontVariant: ['tabular-nums'] },
  timeDash: { color: colors.disabled },
  length: { fontSize: 13, color: colors.textMuted },
  connector: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingLeft: 29, paddingVertical: 10 },
  dashed: { alignSelf: 'stretch', width: 0, borderLeftWidth: 2, borderStyle: 'dashed', borderColor: colors.inputBorder },
  transit: { flex: 1, fontSize: 14, color: colors.info },
  transitLate: { color: colors.dangerText },
  error: { marginTop: 12, padding: 12, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.dangerSoft, color: colors.dangerText, fontSize: 14, lineHeight: 20 },
  timeline: { marginTop: 16, padding: 16, gap: 10, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  labels: { flexDirection: 'row' },
  label: { flex: 1, fontSize: 12, color: colors.textMuted },
  track: { height: 28 },
  rail: { position: 'absolute', left: 0, right: 0, top: 10, height: 8, borderRadius: 4, backgroundColor: colors.surfaceRaised },
  dayLine: { position: 'absolute', top: 0, bottom: 0, width: 1, backgroundColor: colors.inputBorder },
  bar: { position: 'absolute', top: 6, height: 16, minWidth: 3, borderRadius: 4 },
  earliest: { position: 'absolute', top: 2, bottom: 2, width: 2, marginLeft: -1, backgroundColor: colors.info },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 6 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendBox: { width: 10, height: 10, borderRadius: 3 },
  legendLine: { width: 2, height: 12 },
  legendText: { fontSize: 12, color: colors.textSecondary },
});
