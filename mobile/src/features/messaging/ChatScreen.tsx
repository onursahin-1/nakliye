import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';

import { Text, TextInput } from '@/ui/Text';
import { ApiError } from '@/api/client';
import { cityCode, initials } from '@/features/home/homeModel';
import { clock, dateTime, money } from '@/features/listings/format';
import { WizardLayout } from '@/features/listings/ListingUi';
import type { Job } from '@/features/matching/api';
import { PhotoButton } from '@/features/matching/PhotoButton';
import { useJob } from '@/features/matching/useMatching';
import { jobStub } from '@/features/notifications/inboxModel';
import { PickError, pickPhoto } from '@/features/onboarding/filePicker';
import type { PickedFile } from '@/features/onboarding/api';
import { scoreText } from '@/features/ratings/ratingModel';
import { useRatingProfile } from '@/features/ratings/useRatings';
import { useAuthStore } from '@/stores/authStore';
import { ErrorNote } from '@/ui/components';
import { DarkHero, LIVE } from '@/ui/DarkHero';
import { CameraIcon, CloseIcon, NavigationIcon, ShieldIcon, TruckSolidIcon } from '@/ui/icons';
import { Tappable } from '@/ui/Tappable';
import { colors, radius, shadow } from '@/ui/theme';

import { type Conversation, MESSAGE_MAX, type MessageView, useConversation, useSendMessage } from './api';
import { byDay, quickReplies } from './chatModel';

export const PAYMENT_WARNING = 'Ödeme platform dışında yapılırsa emanet güvencesinin dışında kalır; anlaşmazlıkta itiraz açamazsın.';

type Role = 'driver' | 'shipper';

/**
 * UC-13: işin tarafları arasındaki yazışma (tasarım: Mesajlar). Koyu başlıkta karşı taraf ve işin bileti; ödeme
 * uyarısı her zaman görünür. Telefon numarası olmadan da haberleşilir.
 */
export function ChatScreen({ jobId }: { jobId: string }) {
  const router = useRouter();
  const conversation = useConversation(jobId);
  const job = useJob(jobId);
  const user = useAuthStore((state) => state.user);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const data = conversation.data;
  const role = roleIn(job.data ?? null, user?.id, user?.role);

  const header = <Hero job={job.data ?? null} role={role} onBack={back} />;
  const footer = data && !data.readOnly ? <Composer jobId={jobId} role={role} /> : undefined;
  return (
    <WizardLayout header={header} footer={footer} page={0}>
      <View style={styles.warning}>
        <ShieldIcon size={18} color={colors.link} />
        <Text style={styles.warningText}>Ödeme platform dışında yapılırsa emanet güvencesi kalkar, itiraz açamazsın.</Text>
      </View>
      {conversation.isPending ? <ActivityIndicator style={styles.top} color={colors.accent} /> : null}
      {conversation.error ? <ErrorNote>{errorText(conversation.error)}</ErrorNote> : null}
      {data ? <Thread conversation={data} /> : null}
    </WizardLayout>
  );
}

/** İşte hangi taraftayım; iş gelmediyse hesabın rolü. */
function roleIn(job: Job | null, userId: string | undefined, accountRole: string | undefined): Role {
  if (job) return job.driver.id === userId ? 'driver' : 'shipper';
  return accountRole === 'shipper' ? 'shipper' : 'driver';
}

function errorText(error: unknown): string {
  return error instanceof ApiError ? error.message : 'Mesajlar yüklenemedi.';
}

function Hero({ job, role, onBack }: { job: Job | null; role: Role; onBack: () => void }) {
  if (!job) return <DarkHero backLabel="İşe dön" onBack={onBack} title="Mesajlar" large />;
  const other = role === 'driver' ? job.shipper : job.driver;
  return (
    <DarkHero backLabel="İşe dön" onBack={onBack} title={other.name} large right={<Avatar name={other.name} />}>
      <OtherParty id={other.id} label={role === 'driver' ? 'İşveren' : 'Şoför'} />
      <JobStrip job={job} role={role} />
    </DarkHero>
  );
}

/** "İşveren · 4,9★": karşı tarafın rolü ve puan ortalaması. */
function OtherParty({ id, label }: { id: string; label: string }) {
  const average = useRatingProfile(id, true).data?.average ?? null;
  return (
    <View style={styles.inline}>
      <View style={styles.online} />
      <Text style={styles.heroMeta}>
        {label}
        {average !== null ? ` · ${scoreText(average)}★` : ''}
      </Text>
    </View>
  );
}

function Avatar({ name }: { name: string }) {
  return (
    <View style={styles.avatar}>
      <Text style={styles.avatarText}>{initials(name, name)}</Text>
    </View>
  );
}

/** Koyu bilet: ORD → ANK, ilçeler, ağırlık, emanetteki tutar; koçanda sıradaki an. */
function JobStrip({ job, role }: { job: Job; role: Role }) {
  const stub = jobStub(job, role);
  const amount = role === 'driver' ? job.driverPayout : job.freight;
  const escrow = ['completed', 'cancelled'].includes(job.status) ? '' : ' emanette';
  const split = stub.value.lastIndexOf(' ');
  return (
    <View style={styles.strip} accessible accessibilityLabel={`${job.pickup.province} → ${job.delivery.province}, ${stub.kicker.toLowerCase()} ${stub.value}`}>
      <View style={styles.stripMain}>
        <View style={styles.inline}>
          <Text style={styles.code}>{cityCode(job.pickup.province)}</Text>
          <View style={styles.dash} />
          <TruckSolidIcon size={18} color={colors.accent} />
          <View style={styles.dash} />
          <Text style={styles.code}>{cityCode(job.delivery.province)}</Text>
        </View>
        <Text style={styles.stripLine} numberOfLines={1}>
          {job.pickup.district} → {job.delivery.district} · {String(job.weightTons).replace('.', ',')} t · {money(amount)}
          {escrow}
        </Text>
      </View>
      <View style={[styles.stripStub, stub.tone === 'success' && styles.stripStubOk]}>
        <Text style={styles.stubKicker}>{stub.kicker}</Text>
        {split > 0 && /\d{2}:\d{2}$/.test(stub.value) ? (
          <>
            <Text style={styles.stubValue}>{stub.value.slice(0, split)}</Text>
            <Text style={styles.stubValue}>{stub.value.slice(split + 1)}</Text>
          </>
        ) : (
          <Text style={styles.stubValue} numberOfLines={1} adjustsFontSizeToFit>
            {stub.value}
          </Text>
        )}
      </View>
    </View>
  );
}

function Thread({ conversation }: { conversation: Conversation }) {
  const { messages, readOnly } = conversation;
  const lastId = messages[messages.length - 1]?.id;
  return (
    <>
      {readOnly ? <Text style={styles.notice}>Bu iş için yazışma kapandı; mesajlar yalnızca okunabilir.</Text> : null}
      {messages.length === 0 ? <Text style={styles.notice}>Henüz mesaj yok. Yükleme saati, rampa ya da evrak için buradan yazabilirsin.</Text> : null}
      {byDay(messages).map((day) => (
        <View key={day.title} style={styles.day}>
          <View style={styles.dayRow}>
            <View style={styles.dayLine} />
            <Text style={styles.dayTitle}>{day.title}</Text>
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
  const mine = message.mine;
  const read = mine && last ? ` · ${message.readAt ? `Okundu ${clock(new Date(message.readAt))}` : 'İletildi'}` : '';
  return (
    <View style={[styles.message, mine ? styles.right : styles.left]}>
      {message.hasPhoto ? (
        <View style={styles.photo}>
          <View style={styles.photoPaper}>
            <View style={[styles.photoLine, styles.photoLineShort]} />
            <View style={styles.photoLine} />
            <View style={[styles.photoLine, styles.photoLineMid]} />
          </View>
          <PhotoButton path={`/jobs/${encodeURIComponent(jobId)}/messages/${encodeURIComponent(message.id)}/photo`} label={`Mesaj fotoğrafı, ${dateTime(message.sentAt)}`} />
        </View>
      ) : null}
      {message.body ? (
        <View style={[styles.bubble, mine ? styles.mine : styles.theirs]}>
          <Text style={[styles.body, mine && styles.bodyMine]}>{message.body}</Text>
        </View>
      ) : null}
      <Text style={[styles.meta, mine && styles.metaRight]}>
        {clock(new Date(message.sentAt))}
        {read}
      </Text>
    </View>
  );
}

function Composer({ jobId, role }: { jobId: string; role: Role }) {
  const send = useSendMessage(jobId);
  const [text, setText] = useState('');
  const [photo, setPhoto] = useState<PickedFile | null>(null);
  const [warning, setWarning] = useState(false);
  const [pickError, setPickError] = useState<string | null>(null);
  const trimmed = text.trim();

  const submit = () =>
    send.mutate(
      { text: trimmed, photo },
      {
        onSuccess: (result) => {
          setText('');
          setPhoto(null);
          setWarning(result.paymentWarning);
        },
      },
    );
  const choose = () => {
    setPickError(null);
    pickPhoto()
      .then((picked) => (picked ? setPhoto(picked) : undefined))
      .catch((error: unknown) => setPickError(error instanceof PickError ? error.message : 'Fotoğraf seçilemedi.'));
  };
  const disabled = trimmed.length === 0 || send.isPending;

  return (
    <View style={styles.composer}>
      {warning ? <ErrorNote>{PAYMENT_WARNING}</ErrorNote> : null}
      {send.error ? <ErrorNote>{send.error instanceof ApiError ? send.error.message : 'Mesaj gönderilemedi.'}</ErrorNote> : null}
      {pickError ? <ErrorNote>{pickError}</ErrorNote> : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.quick}>
        {quickReplies(role).map((reply) => (
          <Tappable key={reply} accessibilityRole="button" accessibilityLabel={`Hazır yanıt: ${reply}`} onPress={() => setText(reply)} style={styles.chip}>
            <Text style={styles.chipText}>{reply}</Text>
          </Tappable>
        ))}
      </ScrollView>
      {photo ? (
        <View style={styles.attached}>
          <Text style={styles.attachedText} numberOfLines={1}>
            Eklenen fotoğraf: {photo.name}
          </Text>
          <Tappable accessibilityRole="button" accessibilityLabel="Fotoğrafı kaldır" onPress={() => setPhoto(null)} hitSlop={14}>
            <CloseIcon size={16} color={colors.textMuted} />
          </Tappable>
        </View>
      ) : null}
      <View style={styles.inputRow}>
        <Tappable accessibilityRole="button" accessibilityLabel={photo ? 'Fotoğrafı değiştir' : 'Fotoğraf ekle'} disabled={send.isPending} onPress={choose} style={styles.camera}>
          <CameraIcon size={24} color={colors.text} />
        </Tappable>
        <TextInput
          accessibilityLabel="Mesajın"
          value={text}
          onChangeText={setText}
          multiline
          maxLength={MESSAGE_MAX}
          placeholder="Mesaj yaz"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
        />
        <Tappable
          accessibilityRole="button"
          accessibilityLabel="Gönder"
          accessibilityState={{ disabled, busy: send.isPending }}
          disabled={disabled}
          onPress={submit}
          style={[styles.send, disabled && styles.sendOff]}>
          {send.isPending ? <ActivityIndicator color={colors.accentText} /> : <NavigationIcon size={24} color={colors.accentText} />}
        </Tappable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { marginTop: 24 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  avatar: { width: 56, height: 56, borderRadius: 16, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 18, fontWeight: '800', color: colors.accentText },
  online: { width: 9, height: 9, borderRadius: 5, backgroundColor: LIVE },
  heroMeta: { fontSize: 15, color: colors.inkMuted },
  strip: { marginTop: 12, flexDirection: 'row', borderRadius: radius.xl, overflow: 'hidden', backgroundColor: colors.inkRaised },
  stripMain: { flex: 1, paddingHorizontal: 14, paddingVertical: 12, gap: 4 },
  code: { fontSize: 24, fontWeight: '800', letterSpacing: -0.5, color: colors.inkText },
  dash: { flex: 1, height: 0, borderTopWidth: 2, borderStyle: 'dashed', borderColor: colors.inkMuted, opacity: 0.5 },
  stripLine: { fontSize: 13, color: colors.inkMuted },
  stripStub: { width: 96, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6, backgroundColor: colors.accent, borderLeftWidth: 2, borderStyle: 'dashed', borderLeftColor: 'rgba(36,39,44,0.3)' },
  stripStubOk: { backgroundColor: '#5BD08A' },
  stubKicker: { fontSize: 11, fontWeight: '800', letterSpacing: 1.2, color: colors.accentText },
  stubValue: { fontSize: 17, fontWeight: '800', color: colors.accentText },
  warning: { flexDirection: 'row', gap: 10, padding: 12, marginTop: -8, borderRadius: radius.md, backgroundColor: colors.accentSoft },
  warningText: { flex: 1, fontSize: 14, lineHeight: 20, color: colors.text },
  notice: { marginTop: 16, fontSize: 14, lineHeight: 20, color: colors.textMuted },
  day: { marginTop: 14, gap: 10 },
  dayRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  dayLine: { flex: 1, height: 1, backgroundColor: colors.border },
  dayTitle: { fontSize: 13, fontWeight: '800', letterSpacing: 1.4, color: colors.textMuted },
  message: { gap: 4, maxWidth: '82%' },
  right: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  left: { alignSelf: 'flex-start', alignItems: 'flex-start' },
  bubble: { paddingHorizontal: 16, paddingVertical: 12, borderRadius: 22 },
  mine: { backgroundColor: colors.ink, borderBottomRightRadius: 6 },
  theirs: { backgroundColor: colors.surface, borderBottomLeftRadius: 6, ...shadow, shadowOpacity: 0.05 },
  body: { fontSize: 16, lineHeight: 22, color: colors.text },
  bodyMine: { color: colors.inkText },
  meta: { fontSize: 12, color: colors.textMuted },
  metaRight: { textAlign: 'right' },
  photo: { width: 220, padding: 10, gap: 8, borderRadius: radius.xl, backgroundColor: colors.surface, transform: [{ rotate: '-1.5deg' }], ...shadow },
  photoPaper: { height: 110, borderRadius: radius.md, backgroundColor: colors.border, padding: 16, gap: 8, justifyContent: 'center' },
  photoLine: { height: 7, width: '80%', borderRadius: 4, backgroundColor: colors.inputBorder },
  photoLineShort: { width: '60%' },
  photoLineMid: { width: '45%' },
  composer: { gap: 10 },
  quick: { gap: 8 },
  chip: { minHeight: 44, paddingHorizontal: 18, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.inputBorder, backgroundColor: colors.surface, justifyContent: 'center' },
  chipText: { fontSize: 15, fontWeight: '700', color: colors.text },
  attached: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  attachedText: { flex: 1, fontSize: 13, color: colors.textMuted },
  inputRow: { flexDirection: 'row', alignItems: 'stretch', minHeight: 56, borderRadius: radius.pill, overflow: 'hidden', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  camera: { width: 56, minHeight: 56, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  input: { flex: 1, paddingHorizontal: 14, paddingVertical: 14, maxHeight: 120, fontSize: 17, color: colors.text },
  send: { width: 70, minHeight: 56, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent, borderLeftWidth: 2, borderStyle: 'dashed', borderLeftColor: 'rgba(36,39,44,0.25)' },
  sendOff: { opacity: 0.55 },
});
