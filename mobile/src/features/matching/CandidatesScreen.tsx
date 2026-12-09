import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/ui/Text';
import { ApiError } from '@/api/client';
import { FormLayout, TopBar } from '@/features/listings/ListingUi';
import { trailerLabel } from '@/features/preferences/texts';
import { ProfileLink } from '@/features/profiles/ProfileLink';
import { averageText } from '@/features/ratings/ratingModel';
import { ErrorNote, useSuccessHold, Pill, PrimaryButton, SecondaryButton } from '@/ui/components';
import { colors, radius } from '@/ui/theme';

import type { Candidate } from './api';
import { REQUEST_STATUS } from './matchingModel';
import { useCandidates, useSendOffer } from './useMatching';
import { Appear } from '@/ui/Appear';
import { SkeletonList } from '@/ui/Skeleton';

/** Şoförle ilan için kayıt yoksa ya da yeniden teklif gönderilebiliyorsa düğme gösterilir. */
const OFFERABLE = new Set<Candidate['requestStatus']>([null, 'expired', 'withdrawn', 'rejected', 'superseded']);

/** UC-10 adım 1–4: ilana uyan, o tarihlerde boş şoförler; puanına bakıp teklif gönder. */
export function CandidatesScreen({ listingId }: { listingId: string }) {
  const router = useRouter();
  const list = useCandidates(listingId);
  // Teklif gidince onay animasyonu bitene kadar o şoförün butonu yerinde kalır (durumu hemen "bekliyor"a döner).
  const [sentTo, celebrate] = useSuccessHold<string>();
  const offer = useSendOffer(listingId, celebrate);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const items = list.data ?? [];

  return (
    <FormLayout>
      <TopBar title="Uygun şoförler" backLabel="İlana dön" onBack={back} />
      <Text style={styles.lead}>Dorsesi, belgeleri ve tercihleri ilanına uyan, bu tarihlerde boş şoförler. Teklif 2 saat geçerli; ilk kabul eden işi alır.</Text>
      {list.isPending ? (
        <View style={styles.top}>
          <SkeletonList count={3} label="Şoförler yükleniyor" />
        </View>
      ) : null}
      {list.error ?? offer.error ? <ErrorNote>{errorText(list.error ?? offer.error)}</ErrorNote> : null}
      {list.isSuccess && items.length === 0 ? <Empty onEdit={() => router.push({ pathname: '/ilan/duzenle/[id]', params: { id: listingId } })} /> : null}
      <View style={styles.list}>
        {items.map((candidate, i) => (
          <Appear key={candidate.driverId} index={i}>
            <CandidateCard candidate={candidate} busy={offer.isPending} sent={sentTo === candidate.driverId} onOffer={() => offer.mutate(candidate.driverId)} />
          </Appear>
        ))}
      </View>
    </FormLayout>
  );
}

function errorText(error: unknown): string {
  return error instanceof ApiError ? error.message : 'Şoförler yüklenemedi.';
}

type CandidateCardProps = { candidate: Candidate; busy: boolean; sent: boolean; onOffer: () => void };

function CandidateCard({ candidate, busy, sent, onOffer }: CandidateCardProps) {
  const status = candidate.requestStatus;
  const ownRequest = status === 'pending' && candidate.requestDirection === 'driverRequest';
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <ProfileLink userId={candidate.driverId} name={candidate.name} style={styles.name} />
        {status ? <Pill {...REQUEST_STATUS[status]} /> : null}
      </View>
      <Text style={styles.muted}>
        {trailerLabel(candidate.trailer)} · {String(candidate.capacityTons).replace('.', ',')} t · {averageText(candidate.rating, candidate.ratingCount)}
      </Text>
      {ownRequest ? <Text style={styles.muted}>Bu şoför zaten talep gönderdi; ilan detayından onaylayabilirsin.</Text> : null}
      {OFFERABLE.has(status) || sent ? (
        <PrimaryButton label="Teklif gönder" loading={busy && !sent} done={sent} doneLabel="Teklif gönderildi" onPress={onOffer} />
      ) : null}
    </View>
  );
}

/** 2a: uygun şoför yok; navlunu artırmak ya da tarih aralığını genişletmek önerilir. */
function Empty({ onEdit }: { onEdit: () => void }) {
  return (
    <View style={styles.empty}>
      <Text style={styles.name}>Şu an uygun şoför yok</Text>
      <Text style={styles.muted}>Navlunu artırmayı ya da yükleme ve teslim aralığını genişletmeyi deneyebilirsin.</Text>
      <SecondaryButton label="İlanı düzenle" onPress={onEdit} />
    </View>
  );
}

const styles = StyleSheet.create({
  top: { marginTop: 24 },
  lead: { marginTop: 12, fontSize: 14, lineHeight: 20, color: colors.textMuted },
  list: { marginTop: 16, gap: 10 },
  card: { gap: 8, padding: 14, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  name: { fontSize: 16, fontWeight: '600', color: colors.text },
  muted: { fontSize: 13, lineHeight: 18, color: colors.textMuted },
  empty: { marginTop: 16, gap: 8, padding: 16, borderRadius: radius.lg, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.inputBorder },
});
