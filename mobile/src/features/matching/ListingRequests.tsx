import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Text } from '@/ui/Text';
import { ApiError } from '@/api/client';
import type { ListingStatus } from '@/features/listings/api';
import { money } from '@/features/listings/format';
import { SectionTitle } from '@/features/listings/ListingUi';
import { initials } from '@/features/home/homeModel';
import { trailerLabel } from '@/features/preferences/texts';
import { ProfileLink } from '@/features/profiles/ProfileLink';
import { ErrorNote, Pill, PrimaryButton, SecondaryButton } from '@/ui/components';
import { TruckIcon } from '@/ui/icons';
import { Tappable } from '@/ui/Tappable';
import { colors, radius, shadow } from '@/ui/theme';

import type { ListingRequest } from './api';
import { REQUEST_STATUS, remainingText } from './matchingModel';
import { useAnswerRequest, useListingRequests, useMyJobs } from './useMatching';

/** UC-04 adım 3–4: işverenin ilan detayındaki talepler; eşleşmiş ilanda işe giden bağlantı. */
export function ListingRequests({ listingId, status, freight }: { listingId: string; status: ListingStatus; freight?: number }) {
  if (status === 'published') return <Requests listingId={listingId} freight={freight} />;
  if (status === 'matched') return <MatchedJob listingId={listingId} />;
  return null;
}

function Requests({ listingId, freight }: { listingId: string; freight?: number }) {
  const router = useRouter();
  const list = useListingRequests(listingId);
  const { approve, reject } = useAnswerRequest(listingId);
  const [confirming, setConfirming] = useState<string | null>(null);
  const items = list.data ?? [];
  const busy = approve.isPending || reject.isPending;
  const chosen = items.find((r) => r.id === confirming) ?? null;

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
        TALEPLER
      </SectionTitle>
      <Failure error={approve.error ?? reject.error ?? list.error} />
      {list.isSuccess && items.length === 0 ? <Empty /> : null}
      {items.map((request) => (
        <RequestCard key={request.id} request={request} freight={freight} busy={busy} onConfirm={() => setConfirming(request.id)} onReject={() => reject.mutate(request.id)} />
      ))}
      <AcceptSheet request={chosen} freight={freight} busy={approve.isPending} onApprove={() => chosen && onApprove(chosen.id)} onCancel={() => setConfirming(null)} />
    </View>
  );
}

function Failure({ error }: { error: unknown }) {
  if (!error) return null;
  return <ErrorNote>{error instanceof ApiError ? error.message : 'Talepler yüklenemedi.'}</ErrorNote>;
}

type CardProps = { request: ListingRequest; freight?: number; busy: boolean; onConfirm: () => void; onReject: () => void };

function vehicleText(request: ListingRequest): string {
  if (!request.trailer) return 'Araç bilgisi yok';
  return `${trailerLabel(request.trailer)} · ${String(request.capacityTons ?? '').replace('.', ',')} t`;
}

/** Bilet biçimli talep kartı: solda şoför ve araç, sağdaki koçanda tutar; bekleyen talepte "Kabul et" ve "Reddet". */
function RequestCard({ request, freight, busy, onConfirm, onReject }: CardProps) {
  // UC-10: işverenin teklifini şoför yanıtlar; işveren yalnızca şoför taleplerini onaylar.
  const offer = request.direction === 'shipperOffer';
  const pending = request.status === 'pending' && !offer;
  return (
    <View style={styles.card}>
      <View style={styles.cardMain}>
        <View style={styles.head}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials(request.driverName, 'Ş')}</Text>
          </View>
          <View style={styles.flex}>
            <ProfileLink userId={request.driverId} name={request.driverName} style={styles.name} />
            <Text style={styles.muted}>{vehicleText(request)}</Text>
          </View>
        </View>
        <View style={styles.pillRow}>
          <Pill {...REQUEST_STATUS[request.status]} />
        </View>
        {offer ? <Text style={styles.muted}>{request.status === 'pending' ? `Teklifin gönderildi · şoförün yanıtı için ${remainingText(request.expiresAt)}` : 'Senin teklifin'}</Text> : null}
        {pending ? <Text style={styles.muted}>Yanıt için {remainingText(request.expiresAt)}</Text> : null}
        {pending ? (
          <View style={styles.actions}>
            <Tappable accessibilityRole="button" accessibilityLabel="Kabul et" accessibilityState={{ disabled: busy }} disabled={busy} onPress={onConfirm} style={styles.accept}>
              <Text style={styles.acceptText}>Kabul et</Text>
            </Tappable>
            <Tappable accessibilityRole="button" accessibilityLabel="Reddet" accessibilityState={{ disabled: busy }} disabled={busy} onPress={onReject} style={styles.reject}>
              <Text style={styles.rejectText}>Reddet</Text>
            </Tappable>
          </View>
        ) : null}
      </View>
      <RequestStub offer={offer} freight={freight} />
    </View>
  );
}

/** Talep kartının koçanı: şoför talebinde açık, işverenin kendi teklifinde koyu. */
function RequestStub({ offer, freight }: { offer: boolean; freight?: number }) {
  return (
    <View style={[styles.stub, offer && styles.stubDark]}>
      <Text style={[styles.stubKicker, offer && styles.stubKickerDark]}>{offer ? 'TEKLİFİN' : 'TALEP'}</Text>
      {freight !== undefined ? (
        <Text style={[styles.stubAmount, offer && styles.stubAmountDark]} numberOfLines={1} adjustsFontSizeToFit>
          {money(freight)}
        </Text>
      ) : null}
      <Text style={[styles.stubSub, offer && styles.stubSubDark]}>ilan fiyatı</Text>
    </View>
  );
}

type SheetProps = { request: ListingRequest | null; freight?: number; busy: boolean; onApprove: () => void; onCancel: () => void };

/** Kabul onayı: alttan açılan pencere; kabul edince ne olacağı üç maddede. */
function AcceptSheet({ request, freight, busy, onApprove, onCancel }: SheetProps) {
  return (
    <Modal visible={request !== null} transparent animationType="slide" onRequestClose={onCancel}>
      {request ? (
        <View style={styles.backdrop}>
          <Tappable feedback="none" accessibilityLabel="Pencereyi kapat" onPress={onCancel} style={styles.flex} />
          <SafeAreaView edges={['bottom']} style={styles.sheet}>
            <View style={styles.handle} />
            <Text accessibilityRole="header" style={styles.sheetTitle}>
              {request.driverName} ile anlaşılsın mı?
            </Text>
            <View style={styles.person}>
              <View style={styles.personMain}>
                <View style={[styles.avatar, styles.avatarLarge]}>
                  <Text style={styles.avatarText}>{initials(request.driverName, 'Ş')}</Text>
                </View>
                <View style={styles.flex}>
                  <Text style={styles.name}>{request.driverName}</Text>
                  <Text style={styles.muted}>{vehicleText(request)}</Text>
                </View>
              </View>
              {freight !== undefined ? (
                <View style={[styles.stub, styles.stubYellow]}>
                  <Text style={styles.stubKicker}>ANLAŞMA</Text>
                  <Text style={styles.stubAmount} numberOfLines={1} adjustsFontSizeToFit>
                    {money(freight)}
                  </Text>
                  <Text style={styles.stubSubYellow}>ilan fiyatı</Text>
                </View>
              ) : null}
            </View>
            <View style={styles.effects}>
              <Text style={styles.effectsTitle}>KABUL EDİNCE</Text>
              {['Navlun emanete alınır.', 'İlan diğer şoförlere kapanır.', 'Telefon numaralarınız birbirinize açılır.', 'Diğer talep sahiplerine ilanın eşleştiği bildirilir.'].map((text, i) => (
                <View key={text} style={styles.effect}>
                  <View style={styles.effectNumber}>
                    <Text style={styles.effectNumberText}>{i + 1}</Text>
                  </View>
                  <Text style={styles.effectText}>{text}</Text>
                </View>
              ))}
            </View>
            <View style={styles.sheetActions}>
              <View style={styles.cancelWrap}>
                <SecondaryButton label="Vazgeç" disabled={busy} onPress={onCancel} />
              </View>
              <View style={styles.flex}>
                <PrimaryButton label="Evet, bu şoförle eşleş" loading={busy} onPress={onApprove} />
              </View>
            </View>
          </SafeAreaView>
        </View>
      ) : null}
    </Modal>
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
      <View style={styles.matched}>
        <Text style={styles.name}>{job.driver.name}</Text>
        {job.vehicle ? <Text style={styles.muted}>{`${job.vehicle.plate} · ${trailerLabel(job.vehicle.trailer)}`}</Text> : null}
        <PrimaryButton label="İşi aç" onPress={() => router.push({ pathname: '/is/[id]', params: { id: job.id } })} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  section: { marginTop: 10, gap: 10 },
  card: { flexDirection: 'row', borderRadius: radius.sheet - 6, overflow: 'hidden', backgroundColor: colors.surface, ...shadow },
  matched: { padding: 14, gap: 8, borderRadius: radius.sheet - 6, backgroundColor: colors.surface, ...shadow },
  cardMain: { flex: 1, padding: 14, gap: 8 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  avatarLarge: { width: 52, height: 52, borderRadius: 26 },
  avatarText: { fontSize: 15, fontWeight: '800', color: colors.accent },
  name: { fontSize: 16, fontWeight: '700', color: colors.text },
  muted: { fontSize: 13, color: colors.textMuted },
  pillRow: { flexDirection: 'row' },
  actions: { flexDirection: 'row', gap: 8 },
  accept: { flex: 1, height: 44, borderRadius: 22, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  acceptText: { fontSize: 15, fontWeight: '700', color: colors.inkText },
  reject: { height: 44, paddingHorizontal: 14, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  rejectText: { fontSize: 15, fontWeight: '700', color: colors.dangerText },
  stub: { width: 92, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', gap: 2, backgroundColor: '#F7F7F4', borderLeftWidth: 2, borderStyle: 'dashed', borderLeftColor: colors.border },
  stubDark: { backgroundColor: colors.ink, borderLeftColor: colors.inkRaised },
  stubYellow: { backgroundColor: colors.accent, borderLeftColor: 'rgba(36,39,44,0.25)' },
  stubKicker: { fontSize: 11, fontWeight: '800', letterSpacing: 1.2, color: colors.textMuted },
  stubKickerDark: { color: colors.accent },
  stubAmount: { fontSize: 16, fontWeight: '800', color: colors.text },
  stubAmountDark: { color: colors.inkText },
  stubSub: { fontSize: 12, color: colors.textMuted },
  stubSubDark: { color: colors.inkMuted },
  stubSubYellow: { fontSize: 12, color: colors.accentText },
  backdrop: { flex: 1, backgroundColor: 'rgba(27,29,33,0.62)' },
  sheet: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 16, gap: 16, borderTopLeftRadius: 32, borderTopRightRadius: 32, backgroundColor: colors.background },
  handle: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: colors.inputBorder },
  sheetTitle: { fontSize: 26, lineHeight: 32, fontWeight: '800', letterSpacing: -0.6, color: colors.text },
  person: { flexDirection: 'row', borderRadius: radius.sheet - 6, overflow: 'hidden', backgroundColor: colors.surface },
  personMain: { flex: 1, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  effects: { padding: 16, gap: 10, borderRadius: radius.xl + 2, backgroundColor: colors.surface },
  effectsTitle: { fontSize: 12, fontWeight: '700', letterSpacing: 1.2, color: colors.textMuted },
  effect: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  effectNumber: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  effectNumberText: { fontSize: 11, fontWeight: '800', color: colors.accent },
  effectText: { flex: 1, fontSize: 14, lineHeight: 20, color: colors.textSecondary },
  sheetActions: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  cancelWrap: { width: 120 },
  empty: { alignItems: 'center', gap: 6, paddingVertical: 22, paddingHorizontal: 16, borderRadius: radius.xl, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.inputBorder },
  emptyTitle: { fontSize: 16, fontWeight: '600', color: colors.text },
  emptyText: { fontSize: 14, lineHeight: 20, color: colors.textMuted, textAlign: 'center' },
});
