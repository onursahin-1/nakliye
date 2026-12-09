import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/ui/Text';
import { dateTime } from '@/features/listings/format';
import { PrimaryButton, SecondaryButton, TextField } from '@/ui/components';
import { colors, radius } from '@/ui/theme';
import { Tappable } from '@/ui/Tappable';

/** UC-12 3a: tahmini varış "şimdiden ne kadar sonra" seçilir; saat girmekten hızlıdır, yolda kullanılır. */
export const DELAY_OPTIONS: { label: string; minutes: number }[] = [
  { label: '30 dk', minutes: 30 },
  { label: '1 saat', minutes: 60 },
  { label: '2 saat', minutes: 120 },
  { label: '4 saat', minutes: 240 },
  { label: '1 gün', minutes: 1440 },
];

export const MIN_DELAY_REASON = 5;

export function etaFrom(now: Date, minutes: number): string {
  return new Date(now.getTime() + minutes * 60_000).toISOString();
}

type Props = { busy: boolean; onSubmit: (estimatedArrival: string, reason: string) => void; onCancel: () => void; now?: () => Date };

/** Gecikme bildir: tahmini varış ve neden; işverene bildirim gider. */
export function DelayForm({ busy, onSubmit, onCancel, now = () => new Date() }: Props) {
  const [minutes, setMinutes] = useState(60);
  const [reason, setReason] = useState('');
  const ready = reason.trim().length >= MIN_DELAY_REASON;
  const eta = etaFrom(now(), minutes);
  return (
    <View style={styles.gap}>
      <Text style={styles.text}>Ne kadar gecikeceksin?</Text>
      <View style={styles.chips}>
        {DELAY_OPTIONS.map((option) => (
          <Tappable
            key={option.minutes}
            accessibilityRole="radio"
            accessibilityState={{ checked: minutes === option.minutes }}
            accessibilityLabel={`Gecikme: ${option.label}`}
            onPress={() => setMinutes(option.minutes)}
            style={[styles.chip, minutes === option.minutes && styles.chipOn]}>
            <Text style={[styles.chipText, minutes === option.minutes && styles.chipTextOn]}>{option.label}</Text>
          </Tappable>
        ))}
      </View>
      <Text style={styles.text}>Tahmini varış: {dateTime(eta)}</Text>
      <TextField label="Neden?" value={reason} onChangeText={setReason} maxLength={300} hint="Ör. trafik kazası, gümrük kuyruğu. En az 5 karakter." />
      <PrimaryButton label="Gecikmeyi bildir" loading={busy} disabled={!ready} onPress={() => onSubmit(etaFrom(now(), minutes), reason.trim())} />
      <SecondaryButton label="Vazgeç" disabled={busy} onPress={onCancel} />
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  text: { fontSize: 14, lineHeight: 20, color: colors.textSecondary },
  chip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceRaised },
  chipOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  chipText: { fontSize: 14, fontWeight: '600', color: colors.text },
  chipTextOn: { color: colors.link },
});
