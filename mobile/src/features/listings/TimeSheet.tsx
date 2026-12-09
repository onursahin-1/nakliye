import { useState } from 'react';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Text } from '@/ui/Text';
import { colors, radius } from '@/ui/theme';

import { dayLabel } from './format';
import { DAY_COUNT, dayDate, type StopDraft } from './listingModel';
import { HOURS, joinTime, lengthText, MINUTES, minuteIndex, shortDayName, splitTime } from './scheduleModel';
import { WHEEL_ROW, Wheel } from './Wheel';
import { Tappable } from '@/ui/Tappable';

export type TimeWindow = Pick<StopDraft, 'day' | 'from' | 'to'>;

type Props = {
  visible: boolean;
  /** "Yükleme zamanı" ya da "Teslim zamanı" */
  title: string;
  now: Date;
  value: TimeWindow;
  onSave: (value: TimeWindow) => void;
  onClose: () => void;
};

const pad = (n: number) => String(n).padStart(2, '0');
const HOUR_TEXT = HOURS.map(pad);
const MINUTE_TEXT = MINUTES.map(pad);

/** Alttan açılan pencere: gün ve kaydırmalı başlangıç/bitiş saatleri (tasarım: pano 25). */
export function TimeSheet({ visible, title, now, value, onSave, onClose }: Props) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      {visible ? <SheetBody title={title} now={now} value={value} onSave={onSave} onClose={onClose} /> : null}
    </Modal>
  );
}

function SheetBody({ title, now, value, onSave, onClose }: Omit<Props, 'visible'>) {
  const [day, setDay] = useState(value.day);
  const [from, setFrom] = useState(splitTime(value.from));
  const [to, setTo] = useState(splitTime(value.to));
  const length = to.hour * 60 + to.minute - (from.hour * 60 + from.minute);
  const valid = length > 0;

  return (
    <View style={styles.backdrop}>
      <Tappable feedback="none" accessibilityLabel="Pencereyi kapat" onPress={onClose} style={styles.flex} />
      <SafeAreaView edges={['bottom']} style={styles.sheet}>
        <View style={styles.handle} />
        <View style={styles.topBar}>
          <Tappable feedback="fade" accessibilityRole="button" onPress={onClose} hitSlop={8} style={styles.side}>
            <Text style={styles.cancel}>Vazgeç</Text>
          </Tappable>
          <Text accessibilityRole="header" style={styles.title}>
            {title}
          </Text>
          <Tappable
            feedback="fade"
            accessibilityRole="button"
            accessibilityState={{ disabled: !valid }}
            disabled={!valid}
            onPress={() => onSave({ day, from: joinTime(from.hour, from.minute), to: joinTime(to.hour, to.minute) })}
            hitSlop={8}
            style={[styles.side, styles.sideRight]}>
            <Text style={[styles.done, !valid && styles.doneOff]}>Tamam</Text>
          </Tappable>
        </View>

        <DayStrip now={now} day={day} onPick={setDay} />

        <View style={styles.labels}>
          <Text style={styles.label}>Başlangıç</Text>
          <View style={styles.gap} />
          <Text style={styles.label}>Bitiş</Text>
        </View>
        <View style={styles.wheels}>
          <View pointerEvents="none" style={styles.band} />
          <TimeWheels name="Başlangıç" value={from} onChange={setFrom} />
          <Text style={styles.dash}>–</Text>
          <TimeWheels name="Bitiş" value={to} onChange={setTo} />
        </View>

        <Text accessibilityRole={valid ? undefined : 'alert'} style={[styles.info, !valid && styles.infoBad]}>
          {valid ? `${lengthText(length)} aralık` : 'Bitiş, başlangıçtan sonra olmalı.'}
        </Text>
      </SafeAreaView>
    </View>
  );
}

type Time = { hour: number; minute: number };

function TimeWheels({ name, value, onChange }: { name: string; value: Time; onChange: (t: Time) => void }) {
  return (
    <View style={styles.pair}>
      <Wheel label={`${name} saati`} values={HOUR_TEXT} index={value.hour} onChange={(hour) => onChange({ ...value, hour })} />
      <Text style={styles.colon}>:</Text>
      <Wheel
        label={`${name} dakikası`}
        values={MINUTE_TEXT}
        index={minuteIndex(value.minute)}
        onChange={(i) => onChange({ ...value, minute: MINUTES[i] })}
      />
    </View>
  );
}

function DayStrip({ now, day, onPick }: { now: Date; day: number; onPick: (day: number) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.days}>
      {Array.from({ length: DAY_COUNT }, (_, i) => {
        const d = dayLabel(dayDate(now, i));
        const on = i === day;
        const name = shortDayName(now, i);
        return (
          <Tappable
            key={i}
            accessibilityRole="radio"
            accessibilityLabel={`${name} ${d.day} ${d.month}`}
            accessibilityState={{ checked: on }}
            onPress={() => onPick(i)}
            style={[styles.day, on && styles.dayOn]}>
            <Text style={[styles.dayName, on && styles.dayTextOn]}>{name}</Text>
            <Text style={[styles.dayNum, on && styles.dayTextOn]}>{d.day}</Text>
            <Text style={[styles.dayMonth, on && styles.dayTextOn]}>{d.month}</Text>
          </Tappable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)' },
  sheet: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 20,
    gap: 16,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  handle: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: colors.inputBorder },
  topBar: { flexDirection: 'row', alignItems: 'center' },
  side: { width: 80, height: 44, justifyContent: 'center' },
  sideRight: { alignItems: 'flex-end' },
  title: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '700', color: colors.text },
  cancel: { fontSize: 16, color: colors.textSecondary },
  done: { fontSize: 16, fontWeight: '700', color: colors.link },
  doneOff: { color: colors.disabledStrong },
  days: { gap: 8 },
  day: {
    width: 60,
    height: 66,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  dayName: { fontSize: 12, color: colors.textSecondary },
  dayNum: { fontSize: 20, fontWeight: '700', color: colors.text },
  dayMonth: { fontSize: 11, color: colors.textMuted },
  dayTextOn: { color: colors.link },
  labels: { flexDirection: 'row' },
  label: { flex: 1, textAlign: 'center', fontSize: 13, fontWeight: '600', color: colors.textMuted },
  gap: { width: 24 },
  wheels: { flexDirection: 'row', alignItems: 'center' },
  band: { position: 'absolute', left: 0, right: 0, top: WHEEL_ROW * 2, height: WHEEL_ROW, borderRadius: radius.md, backgroundColor: colors.border },
  pair: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  colon: { fontSize: 26, fontWeight: '600', color: colors.text },
  dash: { width: 24, textAlign: 'center', fontSize: 22, color: colors.disabled },
  info: {
    alignSelf: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    overflow: 'hidden',
    backgroundColor: colors.shipperSoft,
    color: colors.textSecondary,
    fontSize: 14,
  },
  infoBad: { backgroundColor: colors.dangerSoft, color: colors.dangerText },
});
