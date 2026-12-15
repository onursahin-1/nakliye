import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { Text } from '@/ui/Text';
import { ApiError } from '@/api/client';
import { cityCode, initials, upper, whenText } from '@/features/home/homeModel';
import { money } from '@/features/listings/format';
import { WizardLayout } from '@/features/listings/ListingUi';
import { useMyListings } from '@/features/listings/useListings';
import { trailerLabel } from '@/features/preferences/texts';
import { scoreText } from '@/features/ratings/ratingModel';
import { ErrorNote, useSuccessHold, Pill, SecondaryButton } from '@/ui/components';
import { DarkHero } from '@/ui/DarkHero';
import { CheckIcon, ClockIcon, NavigationIcon } from '@/ui/icons';
import { colors, radius, shadow } from '@/ui/theme';

import type { Candidate, ListingRequest } from './api';
import { countdown, splitCandidates } from './candidatesModel';
import { REQUEST_STATUS } from './matchingModel';
import { useAnswerRequest, useCandidates, useListingRequests, useSendOffer } from './useMatching';
import { Tappable } from '@/ui/Tappable';
import { Appear } from '@/ui/Appear';
import { SkeletonList } from '@/ui/Skeleton';

/** Şoförle ilan için kayıt yoksa ya da yeniden teklif gönderilebiliyorsa düğme gösterilir. */
const OFFERABLE = new Set<Candidate['requestStatus']>([null, 'expired', 'withdrawn', 'rejected', 'superseded']);

/**
 * UC-10 adım 1–4: ilana uyan, o tarihlerde boş şoförler (tasarım: Uygun şoförler). Üstte "gelişmeler": talep gönderen
 * şoför burada onaylanır, gönderilen teklifin kalan süresi görünür. Altta boş ve uygun şoförler puana göre.
 */
export function CandidatesScreen({ listingId }: { listingId: string }) {
  const router = useRouter();
  const list = useCandidates(listingId);
  // Teklif gidince onay animasyonu bitene kadar o şoförün butonu yerinde kalır (durumu hemen "bekliyor"a döner).
  const [sentTo, celebrate] = useSuccessHold<string>();
  const offer = useSendOffer(listingId, celebrate);
  const { approve } = useAnswerRequest(listingId);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const { news, free } = splitCandidates(list.data ?? []);
  const openProfile = (id: string) => router.push({ pathname: '/profil/[id]', params: { id } });
  const onApprove = (requestId: string) => approve.mutate(requestId, { onSuccess: (job) => router.replace({ pathname: '/is/[id]', params: { id: job.id } }) });

  const header = <Hero listingId={listingId} news={news} approving={approve.isPending} onApprove={onApprove} onProfile={openProfile} onBack={back} />;

  const error = list.error ?? offer.error ?? approve.error;
  const empty = list.isSuccess && list.data.length === 0;
  return (
    <WizardLayout header={header} page={0}>
      {list.isPending ? <SkeletonList count={3} label="Şoförler yükleniyor" /> : null}
      {error ? <ErrorNote>{errorText(error)}</ErrorNote> : null}
      {empty ? <Empty onEdit={() => router.push({ pathname: '/ilan/duzenle/[id]', params: { id: listingId } })} /> : null}
      {free.length > 0 ? <FreeTitle count={free.length} /> : null}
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
      {list.isSuccess ? (
        <View style={styles.note}>
          <ClockIcon size={16} color={colors.link} />
          <Text style={styles.noteText}>
            Teklif 2 saat geçerli; ilk kabul eden işi alır. Uygun şoför çıkmazsa navlunu artırmayı ya da tarih aralığını genişletmeyi dene.
          </Text>
        </View>
      ) : null}
    </WizardLayout>
  );
}

type HeroProps = {
  listingId: string;
  news: Candidate[];
  approving: boolean;
  onApprove: (requestId: string) => void;
  onProfile: (driverId: string) => void;
  onBack: () => void;
};

/** Koyu başlık: ilanın rotası ve zamanı; gelişme varsa yana kayan biletler. */
function Hero({ listingId, news, approving, onApprove, onProfile, onBack }: HeroProps) {
  const requests = useListingRequests(listingId);
  const listing = useMyListings(true).data?.find((l) => l.id === listingId) ?? null;
  const requestOf = (c: Candidate) => requests.data?.find((r) => r.id === c.requestId) ?? null;
  return (
    <DarkHero backLabel="İlana dön" onBack={onBack} title="Uygun şoförler" large kicker={listing ? routeKicker(listing) : undefined}>
      {news.length > 0 ? (
        <News
          items={news}
          price={listing ? money(listing.freight) : null}
          requestOf={requestOf}
          approving={approving}
          onApprove={(c) => c.requestId && onApprove(c.requestId)}
          onProfile={onProfile}
        />
      ) : null}
    </DarkHero>
  );
}

/** "ORD → ANK · YARIN 08:00" */
function routeKicker(listing: { pickup: { province: string; from: string }; delivery: { province: string } }): string {
  return `${cityCode(listing.pickup.province)} → ${cityCode(listing.delivery.province)} · ${upper(whenText(listing.pickup.from))}`;
}

function FreeTitle({ count }: { count: number }) {
  return (
    <View style={styles.sectionRow}>
      <Text style={styles.section}>BOŞ VE UYGUN · {count}</Text>
      <Text style={styles.sort}>puana göre</Text>
    </View>
  );
}

function errorText(error: unknown): string {
  return error instanceof ApiError ? error.message : 'Şoförler yüklenemedi.';
}

type NewsProps = {
  items: Candidate[];
  price: string | null;
  requestOf: (c: Candidate) => ListingRequest | null;
  approving: boolean;
  onApprove: (c: Candidate) => void;
  onProfile: (driverId: string) => void;
};

/** "2 gelişme var": talep gönderen şoförler ve yanıt bekleyen teklifler, yana kayan biletlerde. */
function News({ items, price, requestOf, approving, onApprove, onProfile }: NewsProps) {
  return (
    <View style={styles.news}>
      <Text style={styles.newsTitle}>
        <Text style={styles.newsCount}>{items.length}</Text> gelişme var
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.newsRow}>
        {items.map((c) =>
          c.requestDirection === 'driverRequest' ? (
            <RequestTicket
              key={c.driverId}
              candidate={c}
              price={price}
              approving={approving}
              onApprove={() => onApprove(c)}
              onProfile={() => onProfile(c.driverId)}
            />
          ) : (
            <OfferTicket key={c.driverId} candidate={c} request={requestOf(c)} onProfile={() => onProfile(c.driverId)} />
          ),
        )}
      </ScrollView>
    </View>
  );
}

function RequestTicket({
  candidate,
  price,
  approving,
  onApprove,
  onProfile,
}: {
  candidate: Candidate;
  price: string | null;
  approving: boolean;
  onApprove: () => void;
  onProfile: () => void;
}) {
  return (
    <View testID={`request-${candidate.driverId}`} style={styles.newsTicket}>
      <View style={styles.newsMain}>
        <Text style={[styles.newsKicker, styles.kickerBlue]}>TALEP GÖNDERDİ</Text>
        <View style={styles.inline}>
          <View style={[styles.avatar, styles.avatarDark]}>
            <Text style={[styles.avatarText, styles.avatarTextAccent]}>{initials(candidate.name, candidate.name)}</Text>
          </View>
          <View style={styles.flex}>
            <Text style={styles.newsName}>{candidate.name}</Text>
            <Text style={styles.newsMeta}>{facts(candidate)}</Text>
          </View>
        </View>
        <View style={styles.buttons}>
          <Tappable
            accessibilityRole="button"
            accessibilityLabel={`${candidate.name} talebini onayla`}
            disabled={approving}
            onPress={onApprove}
            style={[styles.pill, styles.pillDark]}>
            <Text style={styles.pillDarkText}>Onayla</Text>
          </Tappable>
          <Tappable accessibilityRole="button" accessibilityLabel={`${candidate.name} profilini aç`} onPress={onProfile} style={[styles.pill, styles.pillLine]}>
            <Text style={styles.pillLineText}>Profil</Text>
          </Tappable>
        </View>
      </View>
      {price ? (
        <View style={styles.newsStub}>
          <Text style={styles.stubKicker}>İLAN FİYATI</Text>
          <Text style={styles.stubValue}>{price}</Text>
        </View>
      ) : null}
    </View>
  );
}

function OfferTicket({ candidate, request, onProfile }: { candidate: Candidate; request: ListingRequest | null; onProfile: () => void }) {
  const left = request ? countdown(request.expiresAt) : null;
  return (
    <View testID={`offer-${candidate.driverId}`} style={[styles.newsTicket, styles.offerTicket]}>
      <View style={styles.newsMain}>
        <Text style={[styles.newsKicker, styles.kickerAccent]}>TEKLİFİN GİTTİ</Text>
        <Text style={[styles.newsName, styles.light]}>{candidate.name}</Text>
        <Text style={styles.newsMetaDark}>{REQUEST_STATUS.pending.label}</Text>
        <Tappable accessibilityRole="button" accessibilityLabel={`${candidate.name} profilini aç`} onPress={onProfile} style={[styles.pill, styles.pillGhost]}>
          <Text style={styles.pillGhostText}>Profil</Text>
        </Tappable>
      </View>
      {left ? <Ring text={left.text} fraction={left.fraction} /> : null}
    </View>
  );
}

/** Teklifin kalan süresi: 2 saatin ne kadarı kaldıysa halka o kadar dolu. */
function Ring({ text, fraction }: { text: string; fraction: number }) {
  const size = 84;
  const stroke = 8;
  const r = (size - stroke) / 2;
  const length = 2 * Math.PI * r;
  return (
    <View style={styles.ring} accessible accessibilityLabel={`Teklifin bitmesine ${text}`}>
      <Svg width={size} height={size}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.inkRaised} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={colors.accent}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${length * fraction} ${length}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <Text style={styles.ringText}>{text}</Text>
    </View>
  );
}

function facts(c: Candidate): string {
  const rating = c.rating === null ? 'puan yok' : `${scoreText(c.rating)}★ · ${c.ratingCount} puan`;
  return `${rating} · ${trailerLabel(c.trailer).replace(' dorse', '')} ${String(c.capacityTons).replace('.', ',')} t`;
}

type CandidateCardProps = {
  candidate: Candidate;
  busy: boolean;
  sent: boolean;
  onOffer: () => void;
  onProfile: () => void;
};

function CandidateCard({ candidate, busy, sent, onOffer, onProfile }: CandidateCardProps) {
  const status = candidate.requestStatus;
  const canOffer = OFFERABLE.has(status) || sent;
  return (
    <View testID={`candidate-${candidate.driverId}`} style={styles.card}>
      <View style={styles.cardHead}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initials(candidate.name, candidate.name)}</Text>
        </View>
        <View style={styles.flex}>
          <View style={styles.inline}>
            <Text style={styles.name}>{candidate.name}</Text>
            {candidate.ratingCount === 0 ? <Pill label="Yeni üye" color={colors.info} background={colors.shipperSoft} /> : null}
          </View>
          <View style={styles.badges}>
            <Badge label="BELGELERİ UYGUN" />
            <Badge label="BU TARİHTE BOŞ" />
          </View>
          {status && !canOffer ? (
            <View style={styles.statusRow}>
              <Pill {...REQUEST_STATUS[status]} />
            </View>
          ) : null}
        </View>
      </View>
      <Stats candidate={candidate} />
      <View style={styles.footer}>
        {canOffer ? (
          <OfferButton busy={busy} sent={sent} onPress={onOffer} />
        ) : (
          <View style={[styles.offer, styles.offerIdle]}>
            <Text style={styles.offerIdleText}>{status ? REQUEST_STATUS[status].label : ''}</Text>
          </View>
        )}
        <Tappable accessibilityRole="button" accessibilityLabel={`${candidate.name} profilini aç`} onPress={onProfile} style={styles.profile}>
          <Text style={styles.profileText}>Profil ›</Text>
        </Tappable>
      </View>
    </View>
  );
}

function Badge({ label }: { label: string }) {
  return (
    <View style={styles.badge}>
      <CheckIcon size={12} color={colors.text} />
      <Text style={styles.badgeText}>{label}</Text>
    </View>
  );
}

function Stats({ candidate }: { candidate: Candidate }) {
  const trailer = trailerLabel(candidate.trailer).split(' ');
  const rated = candidate.rating !== null;
  return (
    <View style={styles.grid}>
      <Cell value={rated ? `${scoreText(candidate.rating ?? 0)}★` : '—'} label={rated ? `${candidate.ratingCount} puan` : 'henüz puan yok'} />
      <Cell value={`${String(candidate.capacityTons).replace('.', ',')} t`} label="kapasite" divider />
      <Cell value={trailer[0]} label={trailer.slice(1).join(' ') || 'dorse'} divider />
    </View>
  );
}

/** "Teklif gönder"; gidince yeşil onay, animasyon bitene kadar yerinde kalır. */
function OfferButton({ busy, sent, onPress }: { busy: boolean; sent: boolean; onPress: () => void }) {
  return (
    <Tappable
      accessibilityRole="button"
      accessibilityLabel={sent ? 'Teklif gönderildi' : 'Teklif gönder'}
      accessibilityState={{ disabled: busy || sent, busy: busy && !sent }}
      disabled={busy || sent}
      onPress={onPress}
      style={[styles.offer, sent && styles.offerDone]}>
      {sent ? <CheckIcon size={20} color={colors.surface} /> : <NavigationIcon size={20} color={colors.accentText} />}
      <Text style={[styles.offerText, sent && styles.offerTextDone]}>{sent ? 'Teklif gönderildi' : 'Teklif gönder'}</Text>
    </Tappable>
  );
}

function Cell({ value, label, divider = false }: { value: string; label: string; divider?: boolean }) {
  return (
    <View style={[styles.cell, divider && styles.cellDivider]}>
      <Text style={styles.cellValue}>{value}</Text>
      <Text style={styles.cellLabel}>{label}</Text>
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
  inline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  buttons: { flexDirection: 'row', gap: 8 },
  news: { gap: 12 },
  newsTitle: { fontSize: 18, fontWeight: '700', color: colors.inkText },
  newsCount: { fontSize: 22, fontWeight: '800', color: colors.accent },
  newsRow: { gap: 12, paddingRight: 20 },
  newsTicket: {
    width: 320,
    flexDirection: 'row',
    borderRadius: radius.sheet - 4,
    overflow: 'hidden',
    backgroundColor: colors.background,
  },
  offerTicket: { width: 290, backgroundColor: colors.inkRaised },
  newsMain: { flex: 1, padding: 14, gap: 8 },
  newsKicker: { fontSize: 12, fontWeight: '800', letterSpacing: 1.2 },
  kickerBlue: { color: colors.info },
  kickerAccent: { color: colors.accent },
  newsName: { fontSize: 20, fontWeight: '800', color: colors.text },
  light: { color: colors.inkText },
  newsMeta: { fontSize: 13, color: colors.textMuted },
  newsMetaDark: { fontSize: 13, color: colors.inkMuted },
  newsStub: {
    width: 96,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    backgroundColor: colors.accent,
    borderLeftWidth: 2,
    borderStyle: 'dashed',
    borderLeftColor: 'rgba(36,39,44,0.3)',
  },
  stubKicker: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
    color: colors.accentText,
    textAlign: 'center',
  },
  stubValue: { fontSize: 17, fontWeight: '800', color: colors.accentText },
  pill: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillDark: { backgroundColor: colors.ink },
  pillDarkText: { fontSize: 16, fontWeight: '700', color: colors.inkText },
  pillLine: { borderWidth: 2, borderColor: colors.ink },
  pillLineText: { fontSize: 16, fontWeight: '700', color: colors.text },
  pillGhost: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: colors.inkMuted,
  },
  pillGhostText: { fontSize: 15, fontWeight: '700', color: colors.inkText },
  ring: { width: 100, alignItems: 'center', justifyContent: 'center' },
  ringText: {
    position: 'absolute',
    fontSize: 18,
    fontWeight: '800',
    color: colors.inkText,
  },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  section: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 1.2,
    color: colors.textMuted,
  },
  sort: { fontSize: 14, color: colors.textMuted },
  list: { gap: 14 },
  card: {
    borderRadius: radius.sheet,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    ...shadow,
  },
  cardHead: { flexDirection: 'row', gap: 14, padding: 18 },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarDark: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.ink,
  },
  avatarText: { fontSize: 18, fontWeight: '800', color: colors.accentText },
  avatarTextAccent: { fontSize: 15, color: colors.accent },
  name: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.4,
    color: colors.text,
  },
  badges: { marginTop: 8, gap: 6, alignItems: 'flex-start' },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.text,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.8,
    color: colors.text,
  },
  statusRow: { marginTop: 8, flexDirection: 'row' },
  grid: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  cell: { flex: 1, alignItems: 'center', paddingVertical: 12 },
  cellDivider: { borderLeftWidth: 1, borderLeftColor: colors.border },
  cellValue: { fontSize: 20, fontWeight: '800', color: colors.text },
  cellLabel: { fontSize: 13, color: colors.textMuted },
  footer: { flexDirection: 'row', minHeight: 64 },
  offer: {
    flex: 1.6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: colors.accent,
  },
  offerDone: { backgroundColor: colors.success },
  offerText: { fontSize: 18, fontWeight: '800', color: colors.accentText },
  offerTextDone: { color: colors.surface },
  offerIdle: { backgroundColor: colors.background },
  offerIdleText: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  profile: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.ink,
    borderLeftWidth: 2,
    borderStyle: 'dashed',
    borderLeftColor: 'rgba(36,39,44,0.3)',
  },
  profileText: { fontSize: 17, fontWeight: '700', color: colors.inkText },
  note: { marginTop: 18, flexDirection: 'row', gap: 10, paddingHorizontal: 4 },
  noteText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
    color: colors.textSecondary,
  },
  muted: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
  empty: {
    gap: 8,
    padding: 16,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.inputBorder,
  },
});
