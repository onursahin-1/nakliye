import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Text } from '@/ui/Text';
import { colors, radius, shadow } from '@/ui/theme';

import type { QuoteView } from './api';
import { dayLabel } from './format';
import { DAY_COUNT, dayDate, transitProblem, type ListingDraft, type StopDraft } from './listingModel';
import { dayTitle, lengthText, minutesOf, shortDayName, timeline, transitLine, type Timeline } from './scheduleModel';
import { TimeSheet } from './TimeSheet';
import { Tappable } from '@/ui/Tappable';

type StopKey = 'pickup' | 'delivery';

type Props = {
  draft: ListingDraft;
  now: Date;
  quote: QuoteView | undefined;
  onChange: (key: StopKey, update: (stop: StopDraft) => StopDraft) => void;
};

/** Hazır saat aralıkları; uymayan aralık "Özel saat" olarak görünür. */
export const PRESETS = [
  { name: 'Sabah', from: '08:00', to: '12:00' },
  { name: 'Öğleden sonra', from: '12:00', to: '17:00' },
  { name: 'Gün boyu', from: '08:00', to: '17:00' },
  { name: 'Akşam', from: '17:00', to: '22:00' },
] as const;

const NAMES: Record<StopKey, string> = { pickup: 'Yükleme', delivery: 'Teslim' };

/**
 * Adım 2: yükleme ve teslim tek ekranda, sekmeyle (tasarım: B3+ "Ne zaman").
 * Gün kartları, hazır saat aralıkları, özel saat için kaydırmalı seçici ve iki günlük yol planı.
 */
export function ScheduleStep({ draft, now, quote, onChange }: Props) {
  const [tab, setTab] = useState<StopKey>('pickup');
  const [editing, setEditing] = useState(false);
  const late = transitProblem(draft, now, quote ?? null);
  const stop = draft[tab];
  const name = NAMES[tab];
  const set = (patch: Partial<StopDraft>) => onChange(tab, (s) => ({ ...s, ...patch }));

  return (
    <View style={styles.root}>
      <Tabs tab={tab} late={!!late} onTab={setTab} />
      <WindowCard name={name} stop={stop} now={now} danger={tab === 'delivery' && !!late} />

      <Text style={styles.caption}>GÜN</Text>
      <DayChips now={now} day={stop.day} onDay={(day) => set({ day })} />

      <Text style={styles.caption}>SAAT ARALIĞI</Text>
      <Presets stop={stop} name={name} onPick={(from, to) => set({ from, to })} onCustom={() => setEditing(true)} />

      <RoutePlan draft={draft} now={now} quote={quote} late={late} />

      <TimeSheet
        visible={editing}
        title={`${name} zamanı`}
        now={now}
        value={stop}
        onClose={() => setEditing(false)}
        onSave={(value) => {
          onChange(tab, (s) => ({ ...s, ...value }));
          setEditing(false);
        }}
      />
    </View>
  );
}

/** Yol planı: yolun yetip yetmediği, en erken varış ve iki günlük çizelge. */
function RoutePlan({ draft, now, quote, late }: { draft: ListingDraft; now: Date; quote: QuoteView | undefined; late: string | null }) {
  const transit = transitLine(draft, now, quote ?? null);
  return (
    <>
      <View style={[styles.plan, late && styles.planLate]}>
        <View style={styles.planHead}>
          <Text style={styles.captionInline}>YOL PLANI</Text>
          {quote && !late ? <Text style={styles.ok}>Süre yetiyor ✓</Text> : null}
        </View>
        <Text style={[styles.transit, late && styles.transitLate]}>{transit ?? 'Yol süresi hesaplanıyor…'}</Text>
        <TimelineCard data={timeline(draft, now, quote ?? null)} late={!!late} />
      </View>
      {late ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {late}
        </Text>
      ) : null}
    </>
  );
}

function Tabs({ tab, late, onTab }: { tab: StopKey; late: boolean; onTab: (tab: StopKey) => void }) {
  return (
    <View accessibilityRole="tablist" style={styles.tabs}>
      {(['pickup', 'delivery'] as const).map((key) => {
        const on = key === tab;
        const label = `${key === 'pickup' ? 'A' : 'B'} · ${NAMES[key]}`;
        return (
          <Tappable key={key} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: on }} onPress={() => onTab(key)} style={[styles.tab, on && styles.tabOn]}>
            <Text style={[styles.tabText, on && styles.tabTextOn]}>{label}</Text>
            {key === 'delivery' && late ? <View style={styles.lateDot} /> : null}
          </Tappable>
        );
      })}
    </View>
  );
}

function WindowCard({ name, stop, now, danger }: { name: string; stop: StopDraft; now: Date; danger: boolean }) {
  const length = minutesOf(stop.to) - minutesOf(stop.from);
  return (
    <View style={[styles.card, danger && styles.cardDanger]}>
      <Text style={styles.day}>{dayTitle(now, stop.day)}</Text>
      <Text style={styles.time}>
        {stop.from} <Text style={styles.timeDash}>–</Text> {stop.to}
      </Text>
      <Text style={styles.length}>{length > 0 ? `${lengthText(length)} ${name.toLocaleLowerCase('tr-TR')} aralığı` : 'Bitiş, başlangıçtan önce olamaz'}</Text>
    </View>
  );
}

function DayChips({ now, day, onDay }: { now: Date; day: number; onDay: (day: number) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsScroll} contentContainerStyle={styles.chips}>
      {Array.from({ length: DAY_COUNT }, (_, i) => {
        const on = i === day;
        const date = dayLabel(dayDate(now, i));
        return (
          <Tappable
            key={i}
            accessibilityRole="radio"
            accessibilityLabel={`Gün: ${shortDayName(now, i)} ${date.day} ${date.month}`}
            accessibilityState={{ checked: on }}
            onPress={() => onDay(i)}
            style={[styles.chip, on && styles.chipOn]}>
            <Text style={[styles.chipDow, on && styles.chipDowOn]}>{shortDayName(now, i)}</Text>
            <Text style={[styles.chipDate, on && styles.chipDateOn]}>{date.day}</Text>
          </Tappable>
        );
      })}
    </ScrollView>
  );
}

type PresetProps = { stop: StopDraft; name: string; onPick: (from: string, to: string) => void; onCustom: () => void };

function Presets({ stop, name, onPick, onCustom }: PresetProps) {
  const custom = !PRESETS.some((p) => p.from === stop.from && p.to === stop.to);
  return (
    <View style={styles.presets}>
      {PRESETS.map((p) => {
        const on = p.from === stop.from && p.to === stop.to;
        return (
          <Tappable
            key={p.name}
            accessibilityRole="radio"
            accessibilityLabel={`${p.name}, ${p.from}–${p.to}`}
            accessibilityState={{ checked: on }}
            onPress={() => onPick(p.from, p.to)}
            style={[styles.preset, on && styles.presetOn]}>
            <Text style={[styles.presetName, on && styles.presetNameOn]}>{p.name}</Text>
            <Text style={[styles.presetTime, on && styles.presetTimeOn]}>
              {p.from}–{p.to}
            </Text>
          </Tappable>
        );
      })}
      <Tappable accessibilityRole="button" accessibilityLabel={`${name} zamanını değiştir`} onPress={onCustom} style={[styles.preset, styles.customTile, custom && styles.presetOn]}>
        <Text style={[styles.presetName, custom && styles.presetNameOn]}>{custom ? 'Özel saat' : 'Kendin seç'}</Text>
        <Text style={[styles.presetTime, custom && styles.presetTimeOn]}>{custom ? `${stop.from}–${stop.to} · Değiştir` : 'Özel saat ›'}</Text>
      </Tappable>
    </View>
  );
}

function TimelineCard({ data, late }: { data: Timeline; late: boolean }) {
  const deliveryColor = late ? colors.danger : colors.ink;
  return (
    <View accessibilityLabel="Zaman çizelgesi" style={styles.timelineInner}>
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
  root: { marginTop: 16 },
  tabs: { flexDirection: 'row', padding: 4, borderRadius: radius.lg + 2, backgroundColor: '#E6E6E1' },
  tab: { flex: 1, height: 44, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6 },
  tabOn: { backgroundColor: colors.ink },
  tabText: { fontSize: 15, fontWeight: '600', color: colors.textSecondary },
  tabTextOn: { color: colors.inkText, fontWeight: '700' },
  lateDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.danger },
  card: { marginTop: 12, padding: 16, gap: 2, borderRadius: radius.xl + 2, backgroundColor: colors.surface, ...shadow },
  cardDanger: { borderWidth: 1.5, borderColor: colors.danger },
  day: { fontSize: 15, color: colors.textSecondary },
  time: { fontSize: 36, fontWeight: '800', letterSpacing: -0.8, lineHeight: 44, color: colors.text, fontVariant: ['tabular-nums'] },
  timeDash: { color: colors.disabled },
  length: { fontSize: 13, color: colors.textMuted },
  caption: { marginTop: 18, marginBottom: 8, fontSize: 12, fontWeight: '700', letterSpacing: 1.2, color: colors.textMuted },
  captionInline: { fontSize: 12, fontWeight: '700', letterSpacing: 1.2, color: colors.textMuted },
  chipsScroll: { marginHorizontal: -20 },
  chips: { paddingHorizontal: 20, gap: 8 },
  chip: { width: 58, height: 64, borderRadius: 16, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', gap: 1 },
  chipOn: { backgroundColor: colors.ink },
  chipDow: { fontSize: 12, color: colors.textMuted },
  chipDowOn: { color: colors.accent, fontWeight: '700' },
  chipDate: { fontSize: 19, fontWeight: '800', color: colors.text },
  chipDateOn: { color: colors.inkText },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  preset: { flexBasis: '47%', flexGrow: 1, minHeight: 60, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 16, backgroundColor: colors.surface, justifyContent: 'center', gap: 2 },
  presetOn: { backgroundColor: colors.ink },
  customTile: { flexBasis: '100%', borderWidth: 1.5, borderColor: colors.inputBorder },
  presetName: { fontSize: 13, color: colors.textMuted },
  presetNameOn: { color: colors.accent, fontWeight: '700' },
  presetTime: { fontSize: 17, fontWeight: '800', color: colors.text },
  presetTimeOn: { color: colors.inkText },
  plan: { marginTop: 18, padding: 16, gap: 8, borderRadius: radius.xl + 2, backgroundColor: colors.surface },
  planLate: { borderWidth: 1.5, borderColor: colors.danger },
  planHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  ok: { fontSize: 13, fontWeight: '700', color: colors.success },
  transit: { fontSize: 14, color: colors.textSecondary },
  transitLate: { color: colors.dangerText },
  error: { marginTop: 12, padding: 12, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.dangerSoft, color: colors.dangerText, fontSize: 14, lineHeight: 20 },
  timelineInner: { gap: 10 },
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
