import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/ui/Text';
import { ApiError } from '@/api/client';
import { money } from '@/features/listings/format';
import { listingStyles } from '@/features/listings/ListingUi';
import { ErrorNote, PrimaryButton, SecondaryButton, useSuccessHold } from '@/ui/components';
import { colors } from '@/ui/theme';

import type { MyRequest, RequestStatus } from './api';
import { remainingText } from './matchingModel';
import { SentSheet, type ListingSummary } from './SentSheet';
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

export type { ListingSummary };

type FooterProps = { listingId: string; fits: boolean; payout?: number; summary?: ListingSummary };

/** UC-04 adım 1–2: ilan detayının altındaki "İşi al" bölümü; talep gidince "Talebin iletildi" penceresi açılır. */
export function RequestFooter({ listingId, fits, payout, summary }: FooterProps) {
  const router = useRouter();
  const mine = useMyRequests();
  const withdraw = useWithdrawRequest();
  const request = mine.data?.find((r) => r.listingId === listingId);
  const kind = footerKind(request, fits);
  // Talep gidince onay animasyonu bitene kadar "İşi al" bölümü yerinde kalır, sonra "Talebin iletildi"ye geçer.
  const [sent, celebrate] = useSuccessHold();
  const [sheet, setSheet] = useState(false);
  const onSent = () => {
    celebrate(true);
    setSheet(true);
  };
  const open = { listingId, payout, onSent };
  const shown = sheet && summary && kind === 'pending' ? request! : null;
  const view = sent ? <Open {...open} loading={false} changed={false} done /> : <FooterBody kind={kind} request={request} open={open} loading={mine.isPending} />;

  return (
    <>
      {view}
      {summary ? (
        <SentSheet
          request={shown}
          summary={summary}
          busy={withdraw.isPending}
          onWithdraw={() => withdraw.mutate(shown!.id, { onSuccess: () => setSheet(false) })}
          onMine={() => {
            setSheet(false);
            router.push('/taleplerim');
          }}
          onClose={() => setSheet(false)}
        />
      ) : null}
    </>
  );
}

type OpenBase = { listingId: string; payout?: number; onSent: () => void };

function FooterBody({ kind, request, open, loading }: { kind: Kind; request: MyRequest | undefined; open: OpenBase; loading: boolean }) {
  if (kind === 'pending') return <Pending request={request!} />;
  if (kind === 'offer') return <Offer request={request!} />;
  if (kind === 'accepted') return <Accepted jobId={request!.jobId!} />;
  if (kind === 'open') return <Open {...open} loading={loading} changed={request?.status === 'superseded'} />;
  return <Locked text={LOCKED_TEXT[kind]} />;
}

/** `changed`: işveren ilanı talepten sonra değiştirdi (UC-09); şoför yeni koşullarla yeniden gönderir. */
type OpenProps = OpenBase & { loading: boolean; changed: boolean; done?: boolean };

/** Solda şoföre geçecek tutar, sağda "İşi al". */
function Open({ listingId, payout, loading, changed, done = false, onSent }: OpenProps) {
  const send = useSendRequest(onSent);
  return (
    <View>
      {changed ? <Text style={listingStyles.hint}>İşveren ilanı değiştirdi. Yeni tarih, yük ve ücrete bakıp istersen yeniden gönder.</Text> : null}
      {send.error ? <ErrorNote>{errorText(send.error)}</ErrorNote> : null}
      <View style={styles.bar}>
        {payout !== undefined ? (
          <View style={styles.payout}>
            <Text style={styles.payoutLabel}>Sana geçecek</Text>
            <Text style={styles.payoutValue} numberOfLines={1}>
              {money(payout)}
            </Text>
          </View>
        ) : null}
        <View style={styles.flex}>
          <PrimaryButton
            label="İşi al"
            loading={loading || send.isPending}
            done={done}
            doneLabel="Talep gönderildi"
            onPress={() => send.mutate(listingId)}
          />
        </View>
      </View>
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

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  payout: { flexShrink: 0 },
  payoutLabel: { fontSize: 13, color: colors.textMuted },
  payoutValue: { fontSize: 22, fontWeight: '800', letterSpacing: -0.6, color: colors.text },
});
