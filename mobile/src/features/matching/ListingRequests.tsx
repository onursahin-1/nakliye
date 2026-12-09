import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/ui/Text';
import { ApiError } from '@/api/client';
import type { ListingStatus } from '@/features/listings/api';
import { SectionTitle } from '@/features/listings/ListingUi';
import { trailerLabel } from '@/features/preferences/texts';
import { ProfileLink } from '@/features/profiles/ProfileLink';
import { ErrorNote, Pill, PrimaryButton, SecondaryButton } from '@/ui/components';
import { TruckIcon } from '@/ui/icons';
import { colors, radius } from '@/ui/theme';

import type { ListingRequest } from './api';
import { REQUEST_STATUS, remainingText } from './matchingModel';
import { useAnswerRequest, useListingRequests, useMyJobs } from './useMatching';

/** UC-04 adım 3–4: işverenin ilan detayındaki talepler; eşleşmiş ilanda işe giden bağlantı. */
export function ListingRequests({ listingId, status }: { listingId: string; status: ListingStatus }) {
  if (status === 'published') return <Requests listingId={listingId} />;
  if (status === 'matched') return <MatchedJob listingId={listingId} />;
  return null;
}

function Requests({ listingId }: { listingId: string }) {
  const router = useRouter();
  const list = useListingRequests(listingId);
  const { approve, reject } = useAnswerRequest(listingId);
  const [confirming, setConfirming] = useState<string | null>(null);
  const items = list.data ?? [];
  const busy = approve.isPending || reject.isPending;

  // H23: onaydan sonra ilan "eşleşti" olur ve bu liste ekrandan kalkar; mutate'in onSuccess'i o zaman çağrılmaz,
  // işveren ilan sayfasında kalırdı. mutateAsync'in sonucu bileşen kalksa da gelir. Hata approve.error ile gösterilir.
  const onApprove = (requestId: string) =>
    approve
      .mutateAsync(requestId)
      .then((job) => router.push({ pathname: '/is/[id]', params: { id: job.id } }))
      .catch(() => undefined);

  return (
    <View style={styles.section}>
      <SectionTitle action="Uygun şoförler" actionLabel="Uygun şoförleri gör ve teklif gönder" onAction={() => router.push({ pathname: '/ilan/soforler/[id]', params: { id: listingId } })}>
        TALEPLER VE TEKLİFLER
      </SectionTitle>
      <Failure error={approve.error ?? reject.error ?? list.error} />
      {list.isSuccess && items.length === 0 ? <Empty /> : null}
      {items.map((request) => (
        <RequestCard
          key={request.id}
          request={request}
          confirming={confirming === request.id}
          busy={busy}
          onConfirm={() => setConfirming(request.id)}
          onCancel={() => setConfirming(null)}
          onApprove={() => onApprove(request.id)}
          onReject={() => reject.mutate(request.id)}
        />
      ))}
    </View>
  );
}

function Failure({ error }: { error: unknown }) {
  if (!error) return null;
  return <ErrorNote>{error instanceof ApiError ? error.message : 'Talepler yüklenemedi.'}</ErrorNote>;
}

type CardProps = {
  request: ListingRequest;
  confirming: boolean;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  onApprove: () => void;
  onReject: () => void;
};

function vehicleText(request: ListingRequest): string {
  if (!request.trailer) return 'Araç bilgisi yok';
  return `${trailerLabel(request.trailer)} · ${String(request.capacityTons ?? '').replace('.', ',')} t`;
}

function RequestCard({ request, confirming, busy, onConfirm, onCancel, onApprove, onReject }: CardProps) {
  // UC-10: işverenin teklifini şoför yanıtlar; işveren yalnızca şoför taleplerini onaylar.
  const offer = request.direction === 'shipperOffer';
  const pending = request.status === 'pending' && !offer;
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <ProfileLink userId={request.driverId} name={request.driverName} style={styles.name} />
        <Pill {...REQUEST_STATUS[request.status]} />
      </View>
      <Text style={styles.muted}>{vehicleText(request)}</Text>
      {offer ? <Text style={styles.muted}>{request.status === 'pending' ? `Teklifin gönderildi · şoförün yanıtı için ${remainingText(request.expiresAt)}` : 'Senin teklifin'}</Text> : null}
      {pending ? <Text style={styles.muted}>Yanıt için {remainingText(request.expiresAt)}</Text> : null}
      {pending && !confirming ? (
        <View style={styles.actions}>
          <View style={styles.flex}>
            <SecondaryButton label="Reddet" disabled={busy} onPress={onReject} />
          </View>
          <View style={styles.flex}>
            <PrimaryButton label="Onayla" disabled={busy} onPress={onConfirm} />
          </View>
        </View>
      ) : null}
      {pending && confirming ? <Confirm busy={busy} onApprove={onApprove} onCancel={onCancel} /> : null}
    </View>
  );
}

function Confirm({ busy, onApprove, onCancel }: { busy: boolean; onApprove: () => void; onCancel: () => void }) {
  return (
    <View style={styles.confirm}>
      <Text style={styles.confirmText}>Navlun emanete alınır, ilan diğer şoförlere kapanır ve telefon numaralarınız birbirinize açılır.</Text>
      <PrimaryButton label="Evet, bu şoförle eşleş" loading={busy} onPress={onApprove} />
      <SecondaryButton label="Vazgeç" disabled={busy} onPress={onCancel} />
    </View>
  );
}

function Empty() {
  return (
    <View style={styles.empty}>
      <TruckIcon size={28} color={colors.textMuted} />
      <Text style={styles.emptyTitle}>Henüz talep yok</Text>
      <Text style={styles.emptyText}>Bir şoför bu yükü almak istediğinde talebi burada göreceksin. “Uygun şoförler”den kendin de teklif gönderebilirsin.</Text>
    </View>
  );
}

function MatchedJob({ listingId }: { listingId: string }) {
  const router = useRouter();
  const jobs = useMyJobs();
  const job = jobs.data?.find((j) => j.listingId === listingId);
  if (!job) return null;
  return (
    <View style={styles.section}>
      <SectionTitle>EŞLEŞEN ŞOFÖR</SectionTitle>
      <View style={styles.card}>
        <Text style={styles.name}>{job.driver.name}</Text>
        {job.vehicle ? <Text style={styles.muted}>{`${job.vehicle.plate} · ${trailerLabel(job.vehicle.trailer)}`}</Text> : null}
        <PrimaryButton label="İşi aç" onPress={() => router.push({ pathname: '/is/[id]', params: { id: job.id } })} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  section: { marginTop: 10, gap: 8 },
  card: { padding: 14, gap: 8, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  name: { fontSize: 17, fontWeight: '600', color: colors.text },
  muted: { fontSize: 14, color: colors.textMuted },
  actions: { flexDirection: 'row', gap: 10 },
  confirm: { gap: 8, paddingTop: 4 },
  confirmText: { fontSize: 14, lineHeight: 20, color: colors.textSecondary },
  empty: { alignItems: 'center', gap: 6, paddingVertical: 22, paddingHorizontal: 16, borderRadius: radius.xl, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.inputBorder },
  emptyTitle: { fontSize: 16, fontWeight: '600', color: colors.text },
  emptyText: { fontSize: 14, lineHeight: 20, color: colors.textMuted, textAlign: 'center' },
});
