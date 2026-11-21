import { useRouter } from 'expo-router';
import { Text, View } from 'react-native';

import { ApiError } from '@/api/client';
import { listingStyles } from '@/features/listings/ListingUi';
import { ErrorNote, PrimaryButton, SecondaryButton } from '@/ui/components';

import type { MyRequest, RequestStatus } from './api';
import { remainingText } from './matchingModel';
import { useMyRequests, useSendRequest, useWithdrawRequest } from './useMatching';

type Kind = 'notFit' | 'pending' | 'accepted' | 'rejected' | 'cancelled' | 'open';

/** Talep durumu → alttaki bölüm. Tabloda olmayanlar (yok, süresi doldu, geri çekildi, ilan değişti) yeniden gönderilebilir. */
const KIND_BY_STATUS: Partial<Record<RequestStatus, Kind>> = { pending: 'pending', rejected: 'rejected', listingCancelled: 'cancelled' };

/** Bu ilan için şoförün talebine göre altta ne gösterileceği. */
export function footerKind(request: MyRequest | undefined, fits: boolean): Kind {
  if (request?.status === 'accepted' && request.jobId) return 'accepted';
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

  if (kind === 'pending') return <Pending request={request!} />;
  if (kind === 'accepted') return <Accepted jobId={request!.jobId!} />;
  if (kind === 'open') return <Open listingId={listingId} loading={mine.isPending} changed={request?.status === 'superseded'} />;
  return <Locked text={LOCKED_TEXT[kind]} />;
}

/** `changed`: işveren ilanı talepten sonra değiştirdi (UC-09); şoför yeni koşullarla yeniden gönderir. */
function Open({ listingId, loading, changed }: { listingId: string; loading: boolean; changed: boolean }) {
  const send = useSendRequest();
  return (
    <View>
      {changed ? <Text style={listingStyles.hint}>İşveren ilanı değiştirdi. Yeni tarih, yük ve ücrete bakıp istersen yeniden gönder.</Text> : null}
      {send.error ? <ErrorNote>{errorText(send.error)}</ErrorNote> : null}
      <PrimaryButton label="İşi al" loading={loading || send.isPending} onPress={() => send.mutate(listingId)} />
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
