import { useEffect, useState } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';

import { Text } from '@/ui/Text';
import { money } from '@/features/listings/format';
import { PrimaryButton, SecondaryButton } from '@/ui/components';
import { CheckIcon } from '@/ui/icons';
import { Tappable } from '@/ui/Tappable';
import { TicketCard, type TicketStop } from '@/ui/TicketCard';
import { colors, radius } from '@/ui/theme';

import type { MyRequest } from './api';

/** Talep penceresinde tekrar gösterilen ilan bileti. */
export type ListingSummary = { from: TicketStop; to: TicketStop; middle: string; line: string; note: string };

type Props = {
  request: MyRequest | null;
  summary: ListingSummary;
  busy: boolean;
  onWithdraw: () => void;
  onMine: () => void;
  onClose: () => void;
  now?: Date;
};

const EFFECTS = ['Navlun emanete alınır; teslim onaylanınca sana geçer.', 'Açık adres ve telefon numaraları açılır.', 'İş, Taleplerim’de “Süren işler”e geçer.'];

/** "1:58" (saat:dakika) ve halkanın dolu oranı. */
export function countdown(request: MyRequest, now: Date): { text: string; share: number } {
  const total = new Date(request.expiresAt).getTime() - new Date(request.createdAt).getTime();
  const left = Math.max(0, new Date(request.expiresAt).getTime() - now.getTime());
  const minutes = Math.ceil(left / 60_000);
  const text = `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;
  return { text, share: total > 0 ? Math.min(1, left / total) : 0 };
}

/** Halka pencere açıkken yarım dakikada bir yenilenir. */
const TICK_MS = 30_000;

function useClock(running: boolean): Date {
  const [clock, setClock] = useState(() => new Date());
  useEffect(() => {
    if (!running) return undefined;
    const timer = setInterval(() => setClock(new Date()), TICK_MS);
    return () => clearInterval(timer);
  }, [running]);
  return clock;
}

const RING = 76;
const STROKE = 8;
const R = (RING - STROKE) / 2;
const LENGTH = 2 * Math.PI * R;

/** UC-04 adım 2: talep gidince alttan açılan pencere; kalan süre, işveren kabul ederse olacaklar, geri çekme. */
export function SentSheet({ request, summary, busy, onWithdraw, onMine, onClose, now }: Props) {
  return (
    <Modal visible={request !== null} transparent animationType="slide" onRequestClose={onClose}>
      {request ? (
        <View style={styles.backdrop}>
          <Tappable feedback="none" accessibilityLabel="Pencereyi kapat" onPress={onClose} style={styles.flex} />
          <SafeAreaView edges={['bottom']} style={styles.sheet}>
            <View style={styles.handle} />
            <View style={styles.head}>
              <Countdown request={request} now={now} />
              <View style={styles.flex}>
                <Text accessibilityRole="header" style={styles.title}>
                  Talebin iletildi
                </Text>
                <Text style={styles.muted}>İşveren bu süre içinde yanıt verir. Yanıt gelmezse talep kendiliğinden düşer.</Text>
              </View>
            </View>
            <TicketCard
              accessibilityLabel={`Talep: ${summary.from.code} → ${summary.to.code}, ${money(request.driverPayout)}`}
              note={summary.note}
              from={summary.from}
              to={summary.to}
              middle={summary.middle}
              line={summary.line}
              stub={{ kicker: 'TALEP', amount: money(Math.round(request.driverPayout)), sub: 'sana geçecek' }}
            />
            <View style={styles.effects}>
              <Text style={styles.effectsTitle}>İŞVEREN KABUL EDERSE</Text>
              {EFFECTS.map((text) => (
                <View key={text} style={styles.effect}>
                  <View style={styles.check}>
                    <CheckIcon size={12} color={colors.surface} />
                  </View>
                  <Text style={styles.effectText}>{text}</Text>
                </View>
              ))}
            </View>
            <View style={styles.actions}>
              <View style={styles.flex}>
                <SecondaryButton label="Talebi geri çek" loading={busy} onPress={onWithdraw} />
              </View>
              <View style={styles.flex}>
                <PrimaryButton label="Taleplerime git" disabled={busy} onPress={onMine} />
              </View>
            </View>
          </SafeAreaView>
        </View>
      ) : null}
    </Modal>
  );
}

/** Kalan süre halkası; yalnızca pencere açıkken çizilir, saati de o sırada işler. */
function Countdown({ request, now }: { request: MyRequest; now?: Date }) {
  const clock = useClock(now === undefined);
  const left = countdown(request, now ?? clock);
  return (
    <View style={styles.ring} accessible accessibilityLabel={`Yanıt için ${left.text} saat kaldı`}>
      <Svg width={RING} height={RING}>
        <Circle cx={RING / 2} cy={RING / 2} r={R} stroke={colors.border} strokeWidth={STROKE} fill="none" />
        <Circle
          cx={RING / 2}
          cy={RING / 2}
          r={R}
          stroke={colors.accent}
          strokeWidth={STROKE}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${LENGTH} ${LENGTH}`}
          strokeDashoffset={LENGTH * (1 - left.share)}
          transform={`rotate(-90 ${RING / 2} ${RING / 2})`}
        />
      </Svg>
      <View style={styles.ringText}>
        <Text style={styles.ringTime}>{left.text}</Text>
        <Text style={styles.ringUnit}>saat</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  backdrop: { flex: 1, backgroundColor: 'rgba(27,29,33,0.62)' },
  sheet: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 16, gap: 14, borderTopLeftRadius: 32, borderTopRightRadius: 32, backgroundColor: colors.background },
  handle: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: colors.inputBorder },
  head: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  ring: { width: RING, height: RING },
  ringText: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
  ringTime: { fontSize: 17, fontWeight: '800', color: colors.text },
  ringUnit: { fontSize: 10, color: colors.textMuted },
  title: { fontSize: 24, lineHeight: 30, fontWeight: '800', letterSpacing: -0.6, color: colors.text },
  muted: { fontSize: 14, lineHeight: 20, color: colors.textMuted },
  effects: { padding: 16, gap: 10, borderRadius: radius.xl + 2, backgroundColor: colors.surface },
  effectsTitle: { fontSize: 12, fontWeight: '700', letterSpacing: 1.2, color: colors.textMuted },
  effect: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  check: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.success, alignItems: 'center', justifyContent: 'center' },
  effectText: { flex: 1, fontSize: 14, lineHeight: 20, color: colors.textSecondary },
  actions: { flexDirection: 'row', gap: 10 },
});
