import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Text } from '@/ui/Text';
import { ApiError } from '@/api/client';
import { clock, dateTime } from '@/features/listings/format';
import { FormLayout, TopBar } from '@/features/listings/ListingUi';
import { PhotoButton } from '@/features/matching/PhotoButton';
import { PickError, pickPhoto } from '@/features/onboarding/filePicker';
import type { PickedFile } from '@/features/onboarding/api';
import { ErrorNote, PrimaryButton, SecondaryButton, TextField } from '@/ui/components';
import { colors, radius } from '@/ui/theme';

import { type Conversation, MESSAGE_MAX, type MessageView, useConversation, useSendMessage } from './api';

export const PAYMENT_WARNING = 'Ödeme platform dışında yapılırsa emanet güvencesinin dışında kalır; anlaşmazlıkta itiraz açamazsın.';

/** UC-13: işin tarafları arasındaki yazışma. Telefon numarası olmadan da haberleşilir. */
export function ChatScreen({ jobId }: { jobId: string }) {
  const router = useRouter();
  const conversation = useConversation(jobId);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const data = conversation.data;

  const footer = data && !data.readOnly ? <Composer jobId={jobId} /> : undefined;
  return (
    <FormLayout footer={footer}>
      <TopBar title="Mesajlar" backLabel="İşe dön" onBack={back} />
      {conversation.isPending ? <ActivityIndicator style={styles.top} color={colors.accent} /> : null}
      {conversation.error ? <ErrorNote>{conversation.error instanceof ApiError ? conversation.error.message : 'Mesajlar yüklenemedi.'}</ErrorNote> : null}
      {data ? <Thread conversation={data} /> : null}
    </FormLayout>
  );
}

function Thread({ conversation }: { conversation: Conversation }) {
  const { messages, readOnly } = conversation;
  return (
    <>
      {readOnly ? <Text style={styles.notice}>Bu iş için yazışma kapandı; mesajlar yalnızca okunabilir.</Text> : null}
      {messages.length === 0 ? <Text style={styles.notice}>Henüz mesaj yok. Yükleme saati, rampa ya da evrak için buradan yazabilirsin.</Text> : null}
      <View style={styles.list}>
        {messages.map((message, index) => (
          <Bubble key={message.id} jobId={conversation.jobId} message={message} last={index === messages.length - 1} />
        ))}
      </View>
    </>
  );
}

function Bubble({ jobId, message, last }: { jobId: string; message: MessageView; last: boolean }) {
  return (
    <View style={[styles.bubble, message.mine ? styles.mine : styles.theirs]}>
      <Text style={styles.body}>{message.body}</Text>
      {message.hasPhoto ? (
        <PhotoButton path={`/jobs/${encodeURIComponent(jobId)}/messages/${encodeURIComponent(message.id)}/photo`} label={`Mesaj fotoğrafı, ${dateTime(message.sentAt)}`} />
      ) : null}
      <Text style={styles.meta}>
        {dateTime(message.sentAt)}
        {message.mine && last ? ` · ${message.readAt ? `Okundu ${clock(new Date(message.readAt))}` : 'İletildi'}` : ''}
      </Text>
    </View>
  );
}

function Composer({ jobId }: { jobId: string }) {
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

  return (
    <View style={styles.composer}>
      {warning ? <ErrorNote>{PAYMENT_WARNING}</ErrorNote> : null}
      {send.error ? <ErrorNote>{send.error instanceof ApiError ? send.error.message : 'Mesaj gönderilemedi.'}</ErrorNote> : null}
      {pickError ? <ErrorNote>{pickError}</ErrorNote> : null}
      <TextField label="Mesajın" value={text} onChangeText={setText} multiline maxLength={MESSAGE_MAX} hint={photo ? `Eklenen fotoğraf: ${photo.name}` : undefined} />
      <View style={styles.row}>
        <View style={styles.flex}>
          <SecondaryButton label={photo ? 'Fotoğrafı değiştir' : 'Fotoğraf ekle'} disabled={send.isPending} onPress={choose} />
        </View>
        <View style={styles.flex}>
          <PrimaryButton label="Gönder" loading={send.isPending} disabled={trimmed.length === 0} onPress={submit} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { marginTop: 24 },
  notice: { marginTop: 16, fontSize: 14, lineHeight: 20, color: colors.textMuted },
  list: { marginTop: 16, gap: 8 },
  bubble: { maxWidth: '85%', gap: 4, padding: 12, borderRadius: radius.lg },
  mine: { alignSelf: 'flex-end', backgroundColor: colors.accentSoft },
  theirs: { alignSelf: 'flex-start', backgroundColor: colors.surfaceRaised },
  body: { fontSize: 15, lineHeight: 21, color: colors.text },
  meta: { fontSize: 12, color: colors.textMuted },
  composer: { gap: 8 },
  row: { flexDirection: 'row', gap: 8 },
  flex: { flex: 1 },
});
