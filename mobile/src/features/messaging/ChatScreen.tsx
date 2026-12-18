import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';

import { ApiError } from '@/api/client';
import { cityCode, whenText } from '@/features/home/homeModel';
import { clock, money } from '@/features/listings/format';
import { WizardLayout } from '@/features/listings/ListingUi';
import type { Job } from '@/features/matching/api';
import { PhotoButton } from '@/features/matching/PhotoButton';
import { useJob } from '@/features/matching/useMatching';
import type { PickedFile } from '@/features/onboarding/api';
import { PickError, pickPhoto } from '@/features/onboarding/filePicker';
import { useAuthStore } from '@/stores/authStore';
import { ErrorNote } from '@/ui/components';
import { DarkHero } from '@/ui/DarkHero';
import { CameraIcon, SendIcon, ShieldIcon, TruckSolidIcon } from '@/ui/icons';
import { Tappable } from '@/ui/Tappable';
import { Text, TextInput } from '@/ui/Text';
import { colors, radius } from '@/ui/theme';

import { type Conversation, MESSAGE_MAX, type MessageView, useConversation, useSendMessage } from './api';
import { groupMessages, QUICK_REPLIES, timeOfMessage } from './chatModel';

export const PAYMENT_WARNING = 'Ödeme platform dışında yapılırsa emanet güvencesinin dışında kalır; anlaşmazlıkta itiraz açamazsın.';

/**
 * UC-13: işin tarafları arasındaki yazışma (Yön 1). Başlıkta karşı taraf ve iş bileti, altında ince emanet uyarısı,
 * en altta koçanlı yazma çubuğu. Telefon numarası olmadan da haberleşilir.
 */
export function ChatScreen({ jobId }: { jobId: string }) {
  const router = useRouter();
  const conversation = useConversation(jobId);
  const job = useJob(jobId);
  const [warned, setWarned] = useState(false);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const data = conversation.data;

  const header = <ChatHero job={job.data ?? null} onBack={back} onOpenJob={() => router.push({ pathname: '/is/[id]', params: { id: jobId } })} />;
  const footer = data && !data.readOnly ? <Composer jobId={jobId} onWarning={setWarned} /> : undefined;
  return (
    <WizardLayout header={header} footer={footer} page={0}>
      <EscrowStrip warned={warned} />
      <ThreadState pending={conversation.isPending} error={conversation.error} />
      {data ? <Thread conversation={data} /> : null}
    </WizardLayout>
  );
}

/** İnce emanet şeridi; gönderilen mesajda ödeme bilgisi görülünce kırmızıya döner (UC-13 3a). */
function EscrowStrip({ warned }: { warned: boolean }) {
  return (
    <View accessible={warned} accessibilityRole={warned ? 'alert' : undefined} style={[styles.escrow, warned && styles.escrowWarned]}>
      <ShieldIcon size={16} color={warned ? colors.dangerText : colors.link} />
      <Text style={[styles.escrowText, warned && styles.escrowTextWarned]}>{PAYMENT_WARNING}</Text>
    </View>
  );
}

function ThreadState({ pending, error }: { pending: boolean; error: Error | null }) {
  if (pending) return <ActivityIndicator style={styles.top} color={colors.accent} />;
  return error ? <ErrorNote>{error instanceof ApiError ? error.message : 'Mesajlar yüklenemedi.'}</ErrorNote> : null;
}

type HeroProps = { job: Job | null; onBack: () => void; onOpenJob: () => void };

function ChatHero({ job, onBack, onOpenJob }: HeroProps) {
  const userId = useAuthStore((state) => state.user?.id);
  const iAmDriver = !!job && job.driver.id === userId;
  const other = job ? (iAmDriver ? job.shipper : job.driver) : null;
  return (
    <DarkHero large backLabel="İşe dön" onBack={onBack} title={other?.name ?? 'Mesajlar'} kicker={other ? (iAmDriver ? 'İŞVEREN' : 'ŞOFÖR') : undefined}>
      {job ? <JobTicket job={job} onPress={onOpenJob} /> : null}
    </DarkHero>
  );
}

/** Başlıktaki iş bileti: ORD → ANK, ilçeler, yük ve emanetteki tutar; sarı koçanda yükleme zamanı. */
function JobTicket({ job, onPress }: { job: Job; onPress: () => void }) {
  const from = cityCode(job.pickup.province);
  const to = cityCode(job.delivery.province);
  const line = `${job.pickup.district} → ${job.delivery.district} · ${String(job.weightTons).replace('.', ',')} t · ${money(job.freight)} emanette`;
  return (
    <Tappable accessibilityRole="button" accessibilityLabel={`İşi aç: ${job.pickup.province} → ${job.delivery.province}`} onPress={onPress} style={styles.ticket}>
      <View style={styles.ticketMain}>
        <View style={styles.codes}>
          <Text style={styles.code}>{from}</Text>
          <View style={styles.dash} />
          <TruckSolidIcon size={16} color={colors.accent} />
          <View style={styles.dash} />
          <Text style={styles.code}>{to}</Text>
        </View>
        <Text style={styles.ticketLine} numberOfLines={1}>
          {line}
        </Text>
      </View>
      <View style={styles.ticketStub}>
        <View style={[styles.notch, styles.notchTop]} />
        <View style={[styles.notch, styles.notchBottom]} />
        <Text style={styles.stubKicker}>YÜKLEME</Text>
        <Text style={styles.stubValue}>{whenText(job.pickup.from).replace(' ', '\n')}</Text>
      </View>
    </Tappable>
  );
}

function Thread({ conversation }: { conversation: Conversation }) {
  const { messages, readOnly } = conversation;
  const lastId = messages[messages.length - 1]?.id;
  return (
    <>
      {readOnly ? <Text style={styles.notice}>Bu iş için yazışma kapandı; mesajlar yalnızca okunabilir.</Text> : null}
      {messages.length === 0 ? <Text style={styles.notice}>Henüz mesaj yok. Yükleme saati, rampa ya da evrak için buradan yazabilirsin.</Text> : null}
      {groupMessages(messages).map((day) => (
        <View key={day.key} style={styles.day}>
          <View style={styles.dayRow}>
            <View style={styles.dayLine} />
            <Text style={styles.dayLabel}>{day.label}</Text>
            <View style={styles.dayLine} />
          </View>
          {day.messages.map((message) => (
            <Bubble key={message.id} jobId={conversation.jobId} message={message} last={message.id === lastId} />
          ))}
        </View>
      ))}
    </>
  );
}

function Bubble({ jobId, message, last }: { jobId: string; message: MessageView; last: boolean }) {
  const receipt = message.mine && last ? ` · ${message.readAt ? `Okundu ${clock(new Date(message.readAt))}` : 'İletildi'}` : '';
  return (
    <View style={[styles.bubbleWrap, message.mine ? styles.right : styles.left]}>
      <View style={[styles.bubble, message.mine ? styles.mine : styles.theirs]}>
        {message.body ? <Text style={[styles.body, message.mine && styles.bodyMine]}>{message.body}</Text> : null}
        {message.hasPhoto ? (
          <PhotoButton path={`/jobs/${encodeURIComponent(jobId)}/messages/${encodeURIComponent(message.id)}/photo`} label={`Mesaj fotoğrafı, ${timeOfMessage(message)}`} />
        ) : null}
      </View>
      <Text style={styles.meta}>
        {timeOfMessage(message)}
        {receipt}
      </Text>
    </View>
  );
}

function Composer({ jobId, onWarning }: { jobId: string; onWarning: (warned: boolean) => void }) {
  const send = useSendMessage(jobId);
  const [text, setText] = useState('');
  const [photo, setPhoto] = useState<PickedFile | null>(null);
  const [pickError, setPickError] = useState<string | null>(null);
  const trimmed = text.trim();
  const blocked = trimmed.length === 0 || send.isPending;

  const submit = () =>
    send.mutate(
      { text: trimmed, photo },
      {
        onSuccess: (result) => {
          setText('');
          setPhoto(null);
          onWarning(result.paymentWarning);
        },
      },
    );
  const choose = () => {
    setPickError(null);
    pickPhoto()
      .then((picked) => (picked ? setPhoto(picked) : undefined))
      .catch((error: unknown) => setPickError(error instanceof PickError ? error.message : 'Fotoğraf seçilemedi.'));
  };

  return (
    <View style={styles.composer}>
      {send.error ? <ErrorNote>{send.error instanceof ApiError ? send.error.message : 'Mesaj gönderilemedi.'}</ErrorNote> : null}
      {pickError ? <ErrorNote>{pickError}</ErrorNote> : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={styles.quickStrip} contentContainerStyle={styles.quick}>
        {QUICK_REPLIES.map((reply) => (
          <Tappable key={reply} accessibilityRole="button" accessibilityLabel={`Hazır yanıt: ${reply}`} onPress={() => setText(reply)} style={styles.quickChip}>
            <Text style={styles.quickText}>{reply}</Text>
          </Tappable>
        ))}
      </ScrollView>
      {photo ? <Text style={styles.photoNote}>Eklenen fotoğraf: {photo.name}</Text> : null}
      <View style={styles.bar}>
        <Tappable accessibilityRole="button" accessibilityLabel={photo ? 'Fotoğrafı değiştir' : 'Fotoğraf ekle'} disabled={send.isPending} onPress={choose} style={styles.camera}>
          <CameraIcon size={20} color={colors.text} />
        </Tappable>
        <TextInput
          accessibilityLabel="Mesajın"
          placeholder="Mesaj yaz"
          placeholderTextColor={colors.textMuted}
          value={text}
          onChangeText={setText}
          multiline
          maxLength={MESSAGE_MAX}
          style={styles.input}
        />
        <Tappable
          accessibilityRole="button"
          accessibilityLabel="Gönder"
          accessibilityState={{ disabled: blocked, busy: send.isPending }}
          disabled={blocked}
          onPress={submit}
          style={[styles.send, blocked && styles.sendOff]}>
          {send.isPending ? <ActivityIndicator color={colors.accentText} /> : <SendIcon size={20} color={blocked ? colors.disabled : colors.accentText} />}
        </Tappable>
      </View>
    </View>
  );
}

const NOTCH = 14;

const styles = StyleSheet.create({
  top: { marginTop: 24 },
  escrow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingVertical: 10, paddingHorizontal: 12, borderRadius: radius.md, backgroundColor: colors.accentSoft },
  escrowWarned: { backgroundColor: colors.dangerSoft },
  escrowText: { flex: 1, fontSize: 13, lineHeight: 18, color: colors.text },
  escrowTextWarned: { color: colors.dangerText, fontWeight: '600' },
  notice: { marginTop: 16, fontSize: 14, lineHeight: 20, color: colors.textMuted },
  ticket: { marginTop: 6, minHeight: 64, flexDirection: 'row', borderRadius: 18, overflow: 'hidden' },
  ticketMain: { flex: 1, paddingHorizontal: 14, paddingVertical: 12, gap: 4, backgroundColor: colors.inkRaised },
  codes: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  code: { fontSize: 20, fontWeight: '800', letterSpacing: -0.6, color: colors.inkText },
  dash: { flex: 1, height: 0, borderTopWidth: 2, borderStyle: 'dashed', borderColor: colors.inkMuted },
  ticketLine: { fontSize: 12, color: colors.inkMuted },
  ticketStub: { width: 92, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent, borderLeftWidth: 2, borderStyle: 'dashed', borderLeftColor: 'rgba(36,39,44,0.3)' },
  notch: { position: 'absolute', left: -NOTCH / 2 - 1, width: NOTCH, height: NOTCH, borderRadius: NOTCH / 2, backgroundColor: colors.ink },
  notchTop: { top: -NOTCH / 2 },
  notchBottom: { bottom: -NOTCH / 2 },
  stubKicker: { fontSize: 10, fontWeight: '800', letterSpacing: 1, color: colors.accentText },
  stubValue: { fontSize: 15, lineHeight: 18, fontWeight: '800', color: colors.accentText, textAlign: 'center' },
  day: { marginTop: 14, gap: 10 },
  dayRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dayLine: { flex: 1, height: 1, backgroundColor: colors.border },
  dayLabel: { fontSize: 12, fontWeight: '700', letterSpacing: 1.2, color: colors.textMuted },
  bubbleWrap: { maxWidth: '82%', gap: 4 },
  left: { alignSelf: 'flex-start' },
  right: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  bubble: { gap: 6, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 20 },
  mine: { backgroundColor: colors.ink, borderBottomRightRadius: 6 },
  theirs: { backgroundColor: colors.surface, borderBottomLeftRadius: 6 },
  body: { fontSize: 15, lineHeight: 21, color: colors.text },
  bodyMine: { color: colors.inkText },
  meta: { fontSize: 12, color: colors.textMuted },
  composer: { gap: 8 },
  quickStrip: { marginHorizontal: -20 },
  quick: { paddingHorizontal: 20, gap: 8 },
  quickChip: { minHeight: 44, paddingHorizontal: 16, borderRadius: 22, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, justifyContent: 'center' },
  quickText: { fontSize: 14, fontWeight: '700', color: colors.text },
  photoNote: { fontSize: 13, color: colors.textMuted },
  bar: { flexDirection: 'row', alignItems: 'stretch', minHeight: 56, borderRadius: 28, overflow: 'hidden', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  camera: { width: 52, minHeight: 54, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceRaised },
  input: { flex: 1, maxHeight: 120, paddingHorizontal: 14, paddingVertical: 14, fontSize: 16, color: colors.text },
  send: { width: 68, minHeight: 54, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent, borderLeftWidth: 2, borderStyle: 'dashed', borderLeftColor: 'rgba(36,39,44,0.3)' },
  sendOff: { backgroundColor: colors.border },
});
