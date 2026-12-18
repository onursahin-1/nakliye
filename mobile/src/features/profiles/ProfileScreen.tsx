import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';

import { ApiError } from '@/api/client';
import { dateTime } from '@/features/listings/format';
import { WizardLayout } from '@/features/listings/ListingUi';
import { trailerLabel } from '@/features/preferences/texts';
import { criteriaFor, scoreText } from '@/features/ratings/ratingModel';
import { useAuthStore } from '@/stores/authStore';
import { ErrorNote } from '@/ui/components';
import { DarkHero } from '@/ui/DarkHero';
import { BuildingIcon, CheckIcon, EyeIcon, LockIcon, StarIcon, TruckIcon } from '@/ui/icons';
import { RingGauge } from '@/ui/RingGauge';
import { Tappable } from '@/ui/Tappable';
import { Text } from '@/ui/Text';
import { colors, radius } from '@/ui/theme';

import { type Profile, useProfile } from './api';
import { BADGE_LABELS, BADGE_SHORT, filterComments, initials, memberDuration, memberSinceLine, STAR_FILTERS, type StarFilter } from './profileModel';

/**
 * UC-15: profil (Yön 1 "şoför kartı"). Kendi profilin de karşı tarafın profili de bu ekrandır; kendi profilinde
 * işverenlerin gördüğüyle aynı olduğunu söyleyen "İşveren gözüyle" rozeti çıkar.
 * Telefon ve plaka eşleşmeden önce de sonra da burada gösterilmez.
 */
export function ProfileScreen({ id }: { id: string }) {
  const router = useRouter();
  const profile = useProfile(id);
  const own = useAuthStore((state) => state.user?.id === id);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const header = (
    <DarkHero large overlap={!!profile.data} title={own ? 'Profilim' : 'Profil'} backLabel="Geri dön" onBack={back} right={own ? <ViewerBadge role={profile.data?.role} /> : null} />
  );
  return (
    <WizardLayout header={header} page={0}>
      {profile.isPending ? <ActivityIndicator style={styles.top} color={colors.accent} /> : null}
      {profile.error ? <ErrorNote>{profile.error instanceof ApiError ? profile.error.message : 'Profil yüklenemedi.'}</ErrorNote> : null}
      {profile.data ? <Body profile={profile.data} own={own} /> : null}
    </WizardLayout>
  );
}

/** Kendi profilinde: karşı tarafın gördüğü hâli bu. */
function ViewerBadge({ role }: { role?: Profile['role'] }) {
  return (
    <View accessible accessibilityLabel={role === 'shipper' ? 'Şoför gözüyle görüyorsun' : 'İşveren gözüyle görüyorsun'} style={styles.viewer}>
      <EyeIcon size={16} color={colors.accent} />
      <Text style={styles.viewerText}>{role === 'shipper' ? 'Şoför gözüyle' : 'İşveren gözüyle'}</Text>
    </View>
  );
}

function Body({ profile, own }: { profile: Profile; own: boolean }) {
  return (
    <View style={styles.body}>
      <IdCard profile={profile} />
      <Scores profile={profile} />
      <Comments profile={profile} />
      <View style={styles.note}>
        <LockIcon size={16} color={colors.info} />
        <Text style={styles.noteText}>{own ? 'Telefon numaran ve plakan profilinde gösterilmez.' : 'Telefon numarası ve plaka profilde gösterilmez.'}</Text>
      </View>
    </View>
  );
}

/** Kehribar kart: baş harfler, ad, üyelik, doğrulanmış belge rozetleri ve altında puan · iş · üyelik şeridi. */
function IdCard({ profile }: { profile: Profile }) {
  const driver = profile.role === 'driver';
  const Icon = driver ? TruckIcon : BuildingIcon;
  const ratings = profile.ratings;
  const rated = !profile.isNewMember && ratings.average !== null && ratings.count > 0;
  return (
    <View style={styles.idCard}>
      <View style={styles.idMain}>
        <View style={styles.idTop}>
          <Text style={styles.idKicker}>{driver ? 'NAKLİYE · ŞOFÖR KARTI' : 'NAKLİYE · İŞVEREN KARTI'}</Text>
          <Icon size={20} color={colors.accentText} />
        </View>
        <View style={styles.idHead}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials(profile.displayName)}</Text>
          </View>
          <View style={styles.flex}>
            <Text accessibilityRole="header" style={styles.name}>
              {profile.displayName}
            </Text>
            <Text style={styles.since}>
              {driver ? 'Şoför' : 'İşveren'} · {memberSinceLine(profile.memberSince)}
            </Text>
          </View>
        </View>
        <Badges profile={profile} />
      </View>
      <View style={styles.stats}>
        <Stat value={rated ? `${scoreText(ratings.average!)}★` : '—'} label={rated ? `${ratings.count} puan` : 'henüz puan yok'} accent />
        <Stat value={String(profile.completedJobs)} label="tamamlanan iş" />
        <Stat value={memberDuration(profile.memberSince)} label="üyelik" />
      </View>
    </View>
  );
}

function Badges({ profile }: { profile: Profile }) {
  const vehicle = profile.trailer ? `${trailerLabel(profile.trailer)} · ${String(profile.capacityTons ?? '').replace('.', ',')} t` : null;
  return (
    <View style={styles.badges}>
      {profile.isNewMember ? (
        <View style={[styles.badge, styles.badgeNew]}>
          <Text style={[styles.badgeText, styles.badgeNewText]}>Yeni üye</Text>
        </View>
      ) : null}
      {profile.verifiedDocuments.map((type) => (
        <View key={type} accessible accessibilityLabel={BADGE_LABELS[type]} style={styles.badge}>
          <CheckIcon size={12} color={colors.accentText} strokeWidth={3} />
          <Text style={styles.badgeText}>{BADGE_SHORT[type]}</Text>
        </View>
      ))}
      {vehicle ? (
        <View accessible accessibilityLabel={`Araç: ${vehicle}`} style={styles.badge}>
          <TruckIcon size={13} color={colors.accentText} />
          <Text style={styles.badgeText}>{vehicle.replace(' dorse', '').toLocaleUpperCase('tr-TR')}</Text>
        </View>
      ) : null}
      {profile.verifiedDocuments.length === 0 && !vehicle ? <Text style={styles.since}>Geçerli, onaylı belge yok.</Text> : null}
    </View>
  );
}

function Stat({ value, label, accent = false }: { value: string; label: string; accent?: boolean }) {
  return (
    <View style={styles.stat}>
      <Text style={[styles.statValue, accent && styles.statAccent]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function Scores({ profile }: { profile: Profile }) {
  const ratings = profile.ratings;
  return (
    <View>
      <Text accessibilityRole="header" style={styles.section}>
        PUAN ÖLÇÜTLERİ
      </Text>
      <View style={styles.card}>
        {profile.isNewMember ? (
          <Text style={styles.muted}>Henüz puan yok. Doğrulanmış belgelerine göz atabilirsin.</Text>
        ) : (
          <View style={styles.rings}>
            {criteriaFor(profile.role)
              .filter((c) => c.key !== 'overall')
              .map((c) => {
                const value = ratings[c.key as Exclude<typeof c.key, 'overall'>];
                return (
                  <View key={c.key} style={styles.ring}>
                    <RingGauge value={value === null ? 0 : value / 5} size={72} stroke={8}>
                      <Text style={styles.ringValue}>{value === null ? '—' : scoreText(value)}</Text>
                    </RingGauge>
                    <Text style={styles.ringLabel}>{c.label}</Text>
                  </View>
                );
              })}
          </View>
        )}
      </View>
    </View>
  );
}

const CARD_WIDTH = 280;

function Comments({ profile }: { profile: Profile }) {
  const [filter, setFilter] = useState<StarFilter>('all');
  const [page, setPage] = useState(0);
  const all = profile.ratings.comments;
  if (all.length === 0) return null;
  const shown = filterComments(all, filter);
  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => setPage(Math.round(event.nativeEvent.contentOffset.x / (CARD_WIDTH + 12)));
  return (
    <View>
      <View style={styles.sectionRow}>
        <Text accessibilityRole="header" style={[styles.section, styles.flex]}>
          {profile.role === 'driver' ? 'İŞVERENLER NE DEDİ' : 'ŞOFÖRLER NE DEDİ'}
        </Text>
        <Text style={styles.sectionRight}>{all.length} yorum</Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipStrip} contentContainerStyle={styles.chips}>
        {STAR_FILTERS.map((f) => (
          <Tappable
            key={String(f.value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: filter === f.value }}
            accessibilityLabel={`Yorumlar: ${f.label}`}
            onPress={() => {
              setFilter(f.value);
              setPage(0);
            }}
            style={[styles.chip, filter === f.value && styles.chipOn]}>
            <Text style={[styles.chipText, filter === f.value && styles.chipTextOn]}>{f.label}</Text>
          </Tappable>
        ))}
      </ScrollView>
      {shown.length === 0 ? <Text style={styles.muted}>Bu puanda yorum yok.</Text> : null}
      <ScrollView
        key={String(filter)}
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={CARD_WIDTH + 12}
        decelerationRate="fast"
        onMomentumScrollEnd={onScroll}
        style={styles.strip}
        contentContainerStyle={styles.stripContent}>
        {shown.map((c, i) => (
          <View key={`${c.createdAt}-${i}`} style={styles.comment}>
            <Text style={styles.quote}>“</Text>
            <Text style={styles.text}>{c.comment}</Text>
            <View style={styles.commentFoot}>
              <View accessible accessibilityLabel={`${c.overall} yıldız`} style={styles.stars}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <StarIcon key={n} size={13} color={colors.accent} filled={n <= c.overall} />
                ))}
              </View>
              <Text style={styles.muted}>{dateTime(c.createdAt)}</Text>
            </View>
          </View>
        ))}
      </ScrollView>
      {shown.length > 1 ? (
        <View style={styles.dots}>
          {shown.map((c, i) => (
            <View key={`${c.createdAt}-${i}`} style={[styles.dot, i === page && styles.dotOn]} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  top: { marginTop: 32 },
  flex: { flex: 1 },
  body: { marginTop: -110, gap: 4 },
  viewer: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, minHeight: 36, borderRadius: radius.pill, backgroundColor: colors.inkRaised },
  viewerText: { fontSize: 13, fontWeight: '700', color: colors.inkText },
  idCard: { borderRadius: 24, overflow: 'hidden', backgroundColor: colors.accent },
  idMain: { padding: 18, gap: 14 },
  idTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  idKicker: { fontSize: 11, fontWeight: '800', letterSpacing: 1.4, color: colors.accentText },
  idHead: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatar: { width: 64, height: 64, borderRadius: 16, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 24, fontWeight: '800', color: colors.accent },
  name: { fontSize: 26, lineHeight: 30, fontWeight: '800', letterSpacing: -0.8, color: colors.accentText },
  since: { fontSize: 13, fontWeight: '600', color: colors.accentText },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, minHeight: 30, borderRadius: radius.pill, borderWidth: 1.5, borderColor: colors.accentText },
  badgeText: { fontSize: 12, fontWeight: '800', letterSpacing: 0.6, color: colors.accentText },
  badgeNew: { backgroundColor: colors.ink, borderColor: colors.ink },
  badgeNewText: { color: colors.inkText },
  stats: { flexDirection: 'row', backgroundColor: colors.ink },
  stat: { flex: 1, alignItems: 'center', paddingVertical: 14, paddingHorizontal: 6, borderLeftWidth: 1, borderLeftColor: colors.inkRaised },
  statValue: { fontSize: 22, fontWeight: '800', color: colors.inkText },
  statAccent: { color: colors.accent },
  statLabel: { fontSize: 12, color: colors.inkMuted },
  section: { marginTop: 22, marginBottom: 10, fontSize: 12, fontWeight: '700', letterSpacing: 1.2, color: colors.textMuted },
  sectionRow: { flexDirection: 'row', alignItems: 'baseline' },
  sectionRight: { fontSize: 13, fontWeight: '700', color: colors.link },
  card: { padding: 16, borderRadius: 24, backgroundColor: colors.surface },
  rings: { flexDirection: 'row', justifyContent: 'space-around', gap: 8 },
  ring: { flex: 1, alignItems: 'center', gap: 8 },
  ringValue: { fontSize: 18, fontWeight: '800', color: colors.text },
  ringLabel: { fontSize: 13, fontWeight: '700', color: colors.text, textAlign: 'center' },
  muted: { fontSize: 13, lineHeight: 18, color: colors.textMuted },
  chipStrip: { marginHorizontal: -20, marginBottom: 10 },
  chips: { paddingHorizontal: 20, gap: 8 },
  chip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 22, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  chipOn: { borderColor: colors.ink, backgroundColor: colors.ink },
  chipText: { fontSize: 14, fontWeight: '700', color: colors.text },
  chipTextOn: { color: colors.inkText },
  strip: { marginHorizontal: -20 },
  stripContent: { paddingHorizontal: 20, gap: 12 },
  comment: { width: CARD_WIDTH, padding: 18, gap: 8, borderRadius: 24, backgroundColor: colors.surface },
  quote: { fontSize: 36, lineHeight: 36, fontWeight: '800', color: colors.accent },
  text: { fontSize: 16, lineHeight: 23, fontWeight: '600', color: colors.text },
  commentFoot: { marginTop: 'auto', flexDirection: 'row', alignItems: 'center', gap: 8 },
  stars: { flexDirection: 'row', gap: 2 },
  dots: { marginTop: 12, flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.inputBorder },
  dotOn: { width: 18, backgroundColor: colors.ink },
  note: { marginTop: 20, flexDirection: 'row', gap: 10, paddingHorizontal: 4 },
  noteText: { flex: 1, fontSize: 13, lineHeight: 19, color: colors.textSecondary },
});
