import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';

import { ApiError } from '@/api/client';
import { WizardLayout } from '@/features/listings/ListingUi';
import { trailerLabel } from '@/features/preferences/texts';
import { initials } from '@/features/profiles/profileModel';
import { scoreText } from '@/features/ratings/ratingModel';
import { ActionStub, ActionTicket, type TicketAction } from '@/ui/ActionTicket';
import { Appear } from '@/ui/Appear';
import { ErrorNote, Pill, PrimaryButton, SecondaryButton, useSuccessHold } from '@/ui/components';
import { DarkHero, heroText } from '@/ui/DarkHero';
import { CheckIcon, ClockIcon, NavigationIcon } from '@/ui/icons';
import { SkeletonList } from '@/ui/Skeleton';
import { StubButton } from '@/ui/StubButton';
import { Text } from '@/ui/Text';
import { colors, radius } from '@/ui/theme';

import type { Candidate } from './api';
import { REQUEST_STATUS } from './matchingModel';
import { useCandidates, useSendOffer } from './useMatching';

/** Şoförle ilan için kayıt yoksa ya da yeniden teklif gönderilebiliyorsa düğme gösterilir. */
const OFFERABLE = new Set<Candidate['requestStatus']>([null, 'expired', 'withdrawn', 'rejected', 'superseded']);

/** Üstte eylem kartı olarak çıkan şoförler: talep gönderen ya da teklif gönderilen. */
const isMoving = (candidate: Candidate) => candidate.requestStatus === 'pending';

/**
 * UC-10 adım 1–4 (Yön 1): ilana uyan, o tarihlerde boş şoförler. Üstte talep gönderen ve teklif gönderilen şoförler
 * eylem kartı olarak, altında puan, kapasite ve dorseleriyle şoför kartları; koçanlı düğmeyle teklif gönderilir.
 */
export function CandidatesScreen({ listingId }: { listingId: string }) {
  const router = useRouter();
  const list = useCandidates(listingId);
  // Teklif gidince onay animasyonu bitene kadar o şoförün butonu yerinde kalır (durumu hemen "bekliyor"a döner).
  const [sentTo, celebrate] = useSuccessHold<string>();
  const offer = useSendOffer(listingId, celebrate);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const openProfile = (driverId: string) => router.push({ pathname: '/profil/[id]', params: { id: driverId } });
  const items = list.data ?? [];
  const moving = items.filter((c) => isMoving(c) && c.driverId !== sentTo);
  const free = items.filter((c) => !isMoving(c) || c.driverId === sentTo);

  const header = (
    <DarkHero large title="Uygun şoförler" backLabel="İlana dön" onBack={back}>
      {moving.length > 0 ? (
        <Moving items={moving} onProfile={openProfile} onListing={() => router.push({ pathname: '/ilan/[id]', params: { id: listingId } })} />
      ) : (
        <Text style={heroText.line}>Dorsesi, belgeleri ve tercihleri ilanına uyan, bu tarihlerde boş şoförler.</Text>
      )}
    </DarkHero>
  );

  return (
    <WizardLayout header={header} page={0}>
      {list.isPending ? <SkeletonList count={3} label="Şoförler yükleniyor" /> : null}
      {list.error ?? offer.error ? <ErrorNote>{errorText(list.error ?? offer.error)}</ErrorNote> : null}
      {list.isSuccess && items.length === 0 ? <Empty onEdit={() => router.push({ pathname: '/ilan/duzenle/[id]', params: { id: listingId } })} /> : null}
      <FreeTitle count={free.length} />
      <View style={styles.list}>
        {free.map((candidate, i) => (
          <Appear key={candidate.driverId} index={i}>
            <CandidateCard
              candidate={candidate}
              busy={offer.isPending}
              sent={sentTo === candidate.driverId}
              onOffer={() => offer.mutate(candidate.driverId)}
              onProfile={() => openProfile(candidate.driverId)}
            />
          </Appear>
        ))}
      </View>
      {items.length > 0 ? (
        <View style={styles.note}>
          <ClockIcon size={16} color={colors.link} />
          <Text style={styles.noteText}>Teklif 2 saat geçerli; ilk kabul eden işi alır. Uygun şoför çıkmazsa navlunu artırmayı ya da tarih aralığını genişletmeyi dene.</Text>
        </View>
      ) : null}
    </WizardLayout>
  );
}

function FreeTitle({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <View style={styles.sectionRow}>
      <Text accessibilityRole="header" style={styles.section}>
        BOŞ VE UYGUN · {count}
      </Text>
    </View>
  );
}

function errorText(error: unknown): string {
  return error instanceof ApiError ? error.message : 'Şoförler yüklenemedi.';
}

type MovingProps = { items: Candidate[]; onProfile: (driverId: string) => void; onListing: () => void };

/** "N gelişme var": talep gönderen şoförler (ilan detayında onaylanır) ve yanıt beklenen teklifler. */
function Moving({ items, onProfile, onListing }: MovingProps) {
  return (
    <View style={styles.moving}>
      <Text style={styles.movingTitle}>
        <Text style={styles.movingCount}>{items.length}</Text> gelişme var
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.strip} contentContainerStyle={styles.stripContent}>
        {items.map((candidate) => (
          <MovingCard key={candidate.driverId} candidate={candidate} onProfile={() => onProfile(candidate.driverId)} onListing={onListing} />
        ))}
      </ScrollView>
    </View>
  );
}

function MovingCard({ candidate, onProfile, onListing }: { candidate: Candidate; onProfile: () => void; onListing: () => void }) {
  const request = candidate.requestDirection === 'driverRequest';
  const profile: TicketAction = { label: 'Profil', onPress: onProfile, accessibilityLabel: `${candidate.name} profilini aç` };
  const actions = request ? [{ label: 'İlanda onayla', primary: true, onPress: onListing }, profile] : [profile];
  return (
    <ActionTicket
      testID={`moving-${candidate.driverId}`}
      kicker={request ? 'TALEP GÖNDERDİ' : 'TEKLİF GÖNDERDİN'}
      kickerTone="info"
      actions={actions}
      stub={<ActionStub kicker="PUAN" value={candidate.rating === null ? '—' : `${scoreText(candidate.rating)}★`} />}>
      <View style={styles.movingHead}>
        <Avatar name={candidate.name} small />
        <Text style={styles.movingName} numberOfLines={1}>
          {candidate.name}
        </Text>
      </View>
      <Text style={styles.movingLine} numberOfLines={2}>
        {request ? 'Bu şoför zaten talep gönderdi; ilan detayından onaylayabilirsin.' : `${REQUEST_STATUS.pending.label} · ${vehicleText(candidate)}`}
      </Text>
    </ActionTicket>
  );
}

const vehicleText = (c: Candidate) => `${trailerLabel(c.trailer)} · ${String(c.capacityTons).replace('.', ',')} t`;

function Avatar({ name, small = false }: { name: string; small?: boolean }) {
  return (
    <View style={[styles.avatar, small && styles.avatarSmall]}>
      <Text style={[styles.avatarText, small && styles.avatarTextSmall]}>{initials(name)}</Text>
    </View>
  );
}

type CandidateCardProps = { candidate: Candidate; busy: boolean; sent: boolean; onOffer: () => void; onProfile: () => void };

function CandidateCard({ candidate, busy, sent, onOffer, onProfile }: CandidateCardProps) {
  const status = candidate.requestStatus;
  const rated = candidate.rating !== null && candidate.ratingCount > 0;
  return (
    <View testID={`candidate-${candidate.driverId}`} accessible={false} style={styles.card}>
      <View style={styles.head}>
        <Avatar name={candidate.name} />
        <View style={styles.flex}>
          <Text style={styles.name} numberOfLines={1}>
            {candidate.name}
          </Text>
          <View style={styles.badges}>
            <Badge label="BELGELERİ UYGUN" />
            <Badge label="BU TARİHTE BOŞ" />
          </View>
        </View>
      </View>
      {status && !sent ? (
        <View style={styles.status}>
          <Pill {...REQUEST_STATUS[status]} />
        </View>
      ) : null}
      <View
        accessible
        accessibilityLabel={`${vehicleText(candidate)} · ${rated ? `${scoreText(candidate.rating!)} puan, ${candidate.ratingCount} değerlendirme` : 'henüz puan yok'}`}
        style={styles.stats}>
        <Stat value={rated ? `${scoreText(candidate.rating!)}★` : '—'} label={rated ? `${candidate.ratingCount} puan` : 'henüz puan yok'} />
        <Stat value={`${String(candidate.capacityTons).replace('.', ',')} t`} label="kapasite" />
        <Stat value={trailerLabel(candidate.trailer).replace(' dorse', '')} label="dorse" />
      </View>
      <CardAction candidate={candidate} busy={busy} sent={sent} onOffer={onOffer} onProfile={onProfile} />
    </View>
  );
}

function CardAction({ candidate, busy, sent, onOffer, onProfile }: CandidateCardProps) {
  if (sent) return <PrimaryButton label="Teklif gönder" done doneLabel="Teklif gönderildi" onPress={onOffer} />;
  if (!OFFERABLE.has(candidate.requestStatus)) {
    return <SecondaryButton label="Profili aç" onPress={onProfile} />;
  }
  return (
    <StubButton
      label="Teklif gönder"
      icon={<NavigationIcon size={18} color={colors.accentText} />}
      loading={busy}
      onPress={onOffer}
      ground={colors.surface}
      onStubPress={onProfile}
      stubLabel={`${candidate.name} profilini aç`}
      stub={<Text style={styles.stubText}>Profil ›</Text>}
    />
  );
}

function Badge({ label }: { label: string }) {
  return (
    <View style={styles.badge}>
      <CheckIcon size={11} color={colors.text} strokeWidth={3} />
      <Text style={styles.badgeText}>{label}</Text>
    </View>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={styles.statLabel}>{label}</Text>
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
  flex: { flex: 1 },
  moving: { marginTop: 4, gap: 12 },
  movingTitle: { fontSize: 17, fontWeight: '700', color: colors.inkText },
  movingCount: { fontSize: 22, fontWeight: '800', color: colors.accent },
  strip: { marginHorizontal: -20 },
  stripContent: { paddingHorizontal: 20, gap: 12 },
  movingHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  movingName: { flex: 1, fontSize: 18, fontWeight: '800', letterSpacing: -0.4, color: colors.text },
  movingLine: { fontSize: 13, lineHeight: 18, color: colors.textSecondary },
  sectionRow: { marginBottom: 10, flexDirection: 'row', alignItems: 'baseline' },
  section: { flex: 1, fontSize: 12, fontWeight: '700', letterSpacing: 1.2, color: colors.textMuted },
  list: { gap: 12 },
  card: { borderRadius: 24, overflow: 'hidden', backgroundColor: colors.surface },
  head: { flexDirection: 'row', gap: 14, padding: 16 },
  avatar: { width: 56, height: 56, borderRadius: 16, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  avatarSmall: { width: 32, height: 32, borderRadius: 10, backgroundColor: colors.ink },
  avatarText: { fontSize: 20, fontWeight: '800', color: colors.accentText },
  avatarTextSmall: { fontSize: 12, color: colors.accent },
  name: { fontSize: 20, fontWeight: '800', letterSpacing: -0.5, color: colors.text },
  badges: { marginTop: 6, flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, minHeight: 28, borderRadius: radius.pill, borderWidth: 1.5, borderColor: colors.text },
  badgeText: { fontSize: 11, fontWeight: '800', letterSpacing: 0.5, color: colors.text },
  status: { paddingHorizontal: 16, paddingBottom: 10, flexDirection: 'row' },
  stats: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: colors.border },
  stat: { flex: 1, alignItems: 'center', paddingVertical: 12, paddingHorizontal: 4, borderLeftWidth: 1, borderLeftColor: colors.border },
  statValue: { fontSize: 18, fontWeight: '800', color: colors.text },
  statLabel: { fontSize: 12, color: colors.textMuted },
  stubText: { fontSize: 15, fontWeight: '800', color: colors.inkText },
  muted: { fontSize: 13, lineHeight: 18, color: colors.textMuted },
  note: { marginTop: 16, flexDirection: 'row', gap: 10, paddingHorizontal: 4 },
  noteText: { flex: 1, fontSize: 13, lineHeight: 19, color: colors.textSecondary },
  empty: { gap: 8, padding: 16, borderRadius: 24, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.inputBorder },
});
