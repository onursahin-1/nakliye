import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/ui/Text';
import { dateTime } from '@/features/listings/format';
import { PickError, pickPhoto, takePhoto } from '@/features/onboarding/filePicker';
import type { PickedFile } from '@/features/onboarding/api';
import { ErrorNote, PrimaryButton, SecondaryButton, TextField } from '@/ui/components';
import { colors, radius } from '@/ui/theme';

import type { Dispute } from './api';
import { DISPUTE_REASON, disputeResultText } from './matchingModel';
import type { DeliveryAction } from './useMatching';

type Role = 'driver' | 'shipper';
type Run = (action: DeliveryAction) => void;

export const ANSWER_MAX = 500;

/** UC-14: itirazın özeti; karar verildiyse sonucu. */
export function DisputeSummary({ dispute }: { dispute: Dispute }) {
  const result = disputeResultText(dispute);
  return (
    <View style={styles.box}>
      <Text style={styles.title}>İtiraz · {DISPUTE_REASON[dispute.reason]}</Text>
      <Text style={styles.text}>“{dispute.description}”</Text>
      <Text style={styles.muted}>
        {dispute.openedBy === 'shipper' ? 'İşveren' : 'Şoför'} açtı · {dateTime(dispute.openedAt)}
      </Text>
      {result ? <Text style={styles.result}>{result}</Text> : null}
    </View>
  );
}

/** Açık itirazda kullanıcının yapabileceği: karşı taraf yanıtlar, açan taraf geri çeker. */
/** `version`: durum geçmişinin uzunluğu; yanıt kaydedilince form sıfırlanır, hata olursa yazılan kalır. */
export function DisputeStep({ dispute, role, busy, run, version }: { dispute: Dispute; role: Role; busy: boolean; run: Run; version: number }) {
  const opener = dispute.openedBy === role;
  return (
    <View style={styles.gap}>
      <DisputeSummary dispute={dispute} />
      {opener ? <WithdrawBox dispute={dispute} busy={busy} run={run} /> : <AnswerBox key={version} dispute={dispute} busy={busy} run={run} />}
    </View>
  );
}

function WithdrawBox({ dispute, busy, run }: { dispute: Dispute; busy: boolean; run: Run }) {
  const [asking, setAsking] = useState(false);
  const status = dispute.responded ? 'Karşı taraf yanıt verdi; yönetici inceliyor.' : `Karşı tarafın yanıtı bekleniyor (son: ${dateTime(dispute.responseDueAt)}).`;
  if (!asking) {
    return (
      <View style={styles.gap}>
        <Text style={styles.text}>{status} Ödeme karara kadar emanette.</Text>
        <SecondaryButton label="Anlaştık, itirazı geri çek" disabled={busy} onPress={() => setAsking(true)} />
      </View>
    );
  }
  return (
    <View style={styles.gap}>
      <Text style={styles.text}>İtiraz geri çekilince teslim onaylanmış sayılır ve ödemenin tamamı şoföre aktarılır. Bu geri alınamaz.</Text>
      <PrimaryButton label="Evet, geri çek" loading={busy} onPress={() => run({ kind: 'withdraw' })} />
      <SecondaryButton label="Vazgeç" disabled={busy} onPress={() => setAsking(false)} />
    </View>
  );
}

function AnswerBox({ dispute, busy, run }: { dispute: Dispute; busy: boolean; run: Run }) {
  const [text, setText] = useState('');
  const [photo, setPhoto] = useState<PickedFile | null>(null);
  const [pickError, setPickError] = useState<string | null>(null);
  const trimmed = text.trim();
  const choose = (source: () => Promise<PickedFile | null>) => () => {
    setPickError(null);
    source()
      .then((picked) => (picked ? setPhoto(picked) : undefined))
      .catch((error: unknown) => setPickError(error instanceof PickError ? error.message : 'Fotoğraf seçilemedi.'));
  };
  const send = () => run({ kind: 'answer', text: trimmed, photo });

  return (
    <View style={styles.gap}>
      <Text style={styles.text}>
        {dispute.responded ? 'Yanıtın yöneticiye iletildi. İstersen ek açıklama gönderebilirsin.' : `Yanıtını ${dateTime(dispute.responseDueAt)} tarihine kadar gönder; sonra yönetici mevcut kanıtlarla karar verir.`}
      </Text>
      <TextField label="Yanıtın" value={text} onChangeText={setText} multiline maxLength={ANSWER_MAX} hint="Ne olduğunu kısaca anlat. Fotoğraf eklemek kararı hızlandırır." />
      {photo ? <Text style={styles.muted}>Eklenen fotoğraf: {photo.name}</Text> : null}
      {pickError ? <ErrorNote>{pickError}</ErrorNote> : null}
      <View style={styles.row}>
        <View style={styles.flex}>
          <SecondaryButton label="Fotoğraf çek" disabled={busy} onPress={choose(takePhoto)} />
        </View>
        <View style={styles.flex}>
          <SecondaryButton label="Galeriden seç" disabled={busy} onPress={choose(pickPhoto)} />
        </View>
      </View>
      <PrimaryButton label="Yanıtı gönder" loading={busy} disabled={trimmed.length === 0} onPress={send} />
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 8 },
  row: { flexDirection: 'row', gap: 8 },
  flex: { flex: 1 },
  box: { gap: 4, padding: 12, borderRadius: radius.md, backgroundColor: colors.surfaceRaised },
  title: { fontSize: 15, fontWeight: '700', color: colors.text },
  text: { fontSize: 14, lineHeight: 20, color: colors.textSecondary },
  muted: { fontSize: 13, color: colors.textMuted },
  result: { marginTop: 4, fontSize: 14, fontWeight: '700', color: colors.link },
});
