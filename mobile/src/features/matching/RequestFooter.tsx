import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Text } from '@/ui/Text';
import { ApiError } from '@/api/client';
import { listingStyles } from '@/features/listings/ListingUi';
import { ErrorNote, PrimaryButton, SecondaryButton, useSuccessHold } from '@/ui/components';

import type { MyRequest, RequestStatus } from './api';
import { remainingText } from './matchingModel';
import { useAnswerOffer, useMyRequests, useSendRequest, useWithdrawRequest } from './useMatching';

type Kind = 'notFit' | 'pending' | 'offer' | 'accepted' | 'rejected' | 'cancelled' | 'open';

/** Talep durumu → alttaki bölüm. Tabloda olmayanlar (yok, süresi doldu, geri çekildi, ilan değişti) yeniden gönderilebilir. */
const KIND_BY_STATUS: Partial<Record<RequestStatus, Kind>> = { pending: 'pending', rejected: 'rejected', listingCancelled: 'cancelled' };

/** Bu ilan için şoförün talebine göre altta ne gösterileceği. */
export function footerKind(request: MyRequest | undefined, fits: boolean): Kind {
  if (request?.status === 'accepted' && request.jobId) return 'accepted';
  if (request?.status === 'pending' && request.direction === 'shipperOffer') return 'offer';
  const fixed = request ? KIND_BY_STATUS[request.status] : undefined;
  if (fixed) return fixed;
  return fits ? 'open' : 'notFit';
}

const LOCKED_TEXT = {
  rejected: 'İşveren bu ilan için talebini kabul etmedi.',
  cancelled: 'İşveren bu ilanı iptal etti.',
  notFit: 'Bu ilan aracına ya da tercihlerine uymadığı için talep gönderemezsin.',
} as const;

function errorText(error: unknown): string {
  return error instanceof ApiError ? error.message : 'İşlem tamamlanamadı. Tekrar dene.';
}

/** UC-04 adım 1–2: ilan detayının altındaki "İşi al" bölümü. */
export function RequestFooter({ listingId, fits }: { listingId: string; fits: boolean }) {
  const mine = useMyRequests();
  const request = mine.data?.find((r) => r.listingId === listingId);
  const kind = footerKind(request, fits);
  // Talep gidince onay animasyonu bitene kadar "İşi al" bölümü yerinde kalır, sonra "Talebin iletildi"ye geçer.
  const [sent, celebrate] = useSuccessHold();
  const onSent = () => celebrate(true);

  if (sent) return <Open listingId={listingId} loading={false} changed={false} done onSent={onSent} />;
  if (kind === 'pending') return <Pending request={request!} />;
  if (kind === 'offer') return <Offer request={request!} />;
  if (kind === 'accepted') return <Accepted jobId={request!.jobId!} />;
  if (kind === 'open') return <Open listingId={listingId} loading={mine.isPending} changed={request?.status === 'superseded'} onSent={onSent} />;
  return <Locked text={LOCKED_TEXT[kind]} />;
}

/** `changed`: işveren ilanı talepten sonra değiştirdi (UC-09); şoför yeni koşullarla yeniden gönderir. */
type OpenProps = { listingId: string; loading: boolean; changed: boolean; done?: boolean; onSent: () => void };

function Open({ listingId, loading, changed, done = false, onSent }: OpenProps) {
  const send = useSendRequest(onSent);
  return (
    <View>
      {changed ? <Text style={listingStyles.hint}>İşveren ilanı değiştirdi. Yeni tarih, yük ve ücrete bakıp istersen yeniden gönder.</Text> : null}
      {send.error ? <ErrorNote>{errorText(send.error)}</ErrorNote> : null}
      <PrimaryButton
        label="İşi al"
        loading={loading || send.isPending}
        done={done}
        doneLabel="Talep gönderildi"
        onPress={() => send.mutate(listingId)}
      />
    </View>
  );
}

function Pending({ request }: { request: MyRequest }) {
  const withdraw = useWithdrawRequest();
  return (
    <View>
      {withdraw.error ? <ErrorNote>{errorText(withdraw.error)}</ErrorNote> : null}
      <Text style={listingStyles.hint}>Talebin işverene iletildi · {remainingText(request.expiresAt)}</Text>
      <SecondaryButton label="Talebi geri çek" loading={withdraw.isPending} onPress={() => withdraw.mutate(request.id)} />
    </View>
  );
}

/** UC-10 adım 6 / 6a: işverenin teklifi; kabul edilince iş oluşur ve iş ekranı açılır. */
function Offer({ request }: { request: MyRequest }) {
  const router = useRouter();
  const { accept, decline } = useAnswerOffer();
  const [confirming, setConfirming] = useState(false);
  const busy = accept.isPending || decline.isPending;
  const error = accept.error ?? decline.error;
  // H23: kabulden sonra talep "kabul edildi" olur ve bu bölüm ekrandan kalkabilir; yönlendirme mutateAsync'in sonucuna bağlı.
  const onAccept = () =>
    accept
      .mutateAsync(request.id)
      .then((job) => router.push({ pathname: '/is/[id]', params: { id: job.id } }))
      .catch(() => undefined);
  return (
    <View>
      {error ? <ErrorNote>{errorText(error)}</ErrorNote> : null}
      <Text style={listingStyles.hint}>
        {request.companyName} bu iş için sana teklif gönderdi · {remainingText(request.expiresAt)}
      </Text>
      {confirming ? (
        <>
          <Text style={listingStyles.hint}>Kabul edince iş sana geçer, navlun emanete alınır ve telefon numaralarınız açılır.</Text>
          <PrimaryButton label="Evet, işi alıyorum" loading={accept.isPending} disabled={busy} onPress={onAccept} />
          <SecondaryButton label="Vazgeç" disabled={busy} onPress={() => setConfirming(false)} />
        </>
      ) : (
        <>
          <PrimaryButton label="Teklifi kabul et" disabled={busy} onPress={() => setConfirming(true)} />
          <SecondaryButton label="Reddet" loading={decline.isPending} disabled={busy} onPress={() => decline.mutate(request.id)} />
        </>
      )}
    </View>
  );
}

function Accepted({ jobId }: { jobId: string }) {
  const router = useRouter();
  return (
    <View>
      <Text style={listingStyles.hint}>İşveren talebini onayladı.</Text>
      <PrimaryButton label="İşi aç" onPress={() => router.push({ pathname: '/is/[id]', params: { id: jobId } })} />
    </View>
  );
}

function Locked({ text }: { text: string }) {
  return (
    <View>
      <PrimaryButton label="İşi al" disabled onPress={() => undefined} />
      <Text style={listingStyles.hint}>{text}</Text>
    </View>
  );
}
