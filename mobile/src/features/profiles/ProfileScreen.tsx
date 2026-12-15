import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Text } from '@/ui/Text';
import { ApiError } from '@/api/client';
import { initials } from '@/features/home/homeModel';
import { WizardLayout } from '@/features/listings/ListingUi';
import { trailerLabel } from '@/features/preferences/texts';
import { criteriaFor, scoreText } from '@/features/ratings/ratingModel';
import { useAuthStore } from '@/stores/authStore';
import { ErrorNote } from '@/ui/components';
import { DarkHero } from '@/ui/DarkHero';
import { CheckIcon, LockIcon } from '@/ui/icons';
import { colors, radius, shadow } from '@/ui/theme';

import { type Profile, useProfile } from './api';
import { agoText, BADGE_LABELS, distributionOf, filterComments, membershipText, type StarFilter } from './profileModel';
import { Tappable } from '@/ui/Tappable';

/**
 * UC-15: profil (tasarım: "İşverenlerin gördüğü"). Koyu başlıkta ortalama ve yıldız dağılımı; çubuğa dokununca
 * yorumlar o puana süzülür. Telefon ve plaka eşleşmeden önce de sonra da burada gösterilmez.
 */
export function ProfileScreen({ id }: { id: string }) {
  const router = useRouter();
  const profile = useProfile(id);
  const own = useAuthStore((state) => state.user?.id === id);
  const [filter, setFilter] = useState<StarFilter>('all');
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const data = profile.data;

  const header = (
    <DarkHero
      backLabel="Geri dön"
      onBack={back}
      title={data?.displayName ?? 'Profil'}
      large
      kicker={data ? kickerOf(data, own) : undefined}
      right={data ? <Avatar name={data.displayName} /> : null}
      overlap={!!data}>
      {data ? <Scoreboard profile={data} filter={filter} onFilter={setFilter} /> : null}
    </DarkHero>
  );

  return (
    <WizardLayout header={header} page={0}>
      {profile.isPending ? <ActivityIndicator color={colors.accent} /> : null}
      {profile.error ? <ErrorNote>{profile.error instanceof ApiError ? profile.error.message : 'Profil yüklenemedi.'}</ErrorNote> : null}
      {data ? <Body profile={data} own={own} filter={filter} onFilter={setFilter} /> : null}
    </WizardLayout>
  );
}

function kickerOf(profile: Profile, own: boolean): string {
  if (own) return profile.role === 'driver' ? 'İŞVERENLERİN GÖRDÜĞÜ' : 'ŞOFÖRLERİN GÖRDÜĞÜ';
  return profile.role === 'driver' ? 'ŞOFÖR' : 'İŞVEREN';
}

function Avatar({ name }: { name: string }) {
  return (
    <View style={styles.avatar}>
      <Text style={styles.avatarText}>{initials(name, name)}</Text>
    </View>
  );
}

type FilterProps = { filter: StarFilter; onFilter: (filter: StarFilter) => void };

/** Büyük ortalama ve 5→1 yıldız çubukları. */
function Scoreboard({ profile, filter, onFilter }: { profile: Profile } & FilterProps) {
  const ratings = profile.ratings;
  if (profile.isNewMember || ratings.average === null || ratings.count === 0) {
    return (
      <View style={styles.score}>
        <Text style={styles.average}>—</Text>
        <Text style={styles.scoreMeta}>Henüz puan yok{profile.isNewMember ? ' · Yeni üye' : ''}</Text>
      </View>
    );
  }
  const counts = distributionOf(ratings);
  const max = Math.max(1, ...counts);
  return (
    <View style={styles.board}>
      <View style={styles.score}>
        <Text accessibilityLabel={`Ortalama ${scoreText(ratings.average)}`} style={styles.average}>
          {scoreText(ratings.average)}
        </Text>
        <Text style={styles.heroStars}>{'★'.repeat(Math.round(ratings.average))}</Text>
        <Text style={styles.scoreMeta}>{ratings.count} puan</Text>
      </View>
      <View style={styles.bars}>
        {[5, 4, 3, 2, 1].map((stars) => {
          const count = counts[stars - 1];
          const on = filter === stars;
          return (
            <Tappable
              key={stars}
              feedback="fade"
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={`Yorumlar: ${stars} yıldız, ${count} puan`}
              onPress={() => onFilter(on ? 'all' : (stars as StarFilter))}
              hitSlop={7}
              style={styles.barRow}>
              <Text style={[styles.barStar, on && styles.barStarOn]}>{stars}</Text>
              <Text style={styles.barIcon}>★</Text>
              <View style={styles.track}>
                <View style={[styles.fill, { width: `${Math.max(count > 0 ? 4 : 0, (count / max) * 100)}%` }, filter !== 'all' && !on && styles.fillDim]} />
              </View>
              <Text style={[styles.barCount, on && styles.barStarOn]}>{count}</Text>
            </Tappable>
          );
        })}
      </View>
    </View>
  );
}

function Body({ profile, own, filter, onFilter }: { profile: Profile; own: boolean } & FilterProps) {
  return (
    <View style={styles.body}>
      <Stats profile={profile} />
      <Badges profile={profile} />
      <Criteria profile={profile} />
      <Comments profile={profile} filter={filter} onFilter={onFilter} />
      <View style={styles.note}>
        <LockIcon size={16} color={colors.info} />
        <Text style={styles.noteText}>
          {profile.isNewMember ? '' : 'Bir çubuğa dokununca yorumlar o puana göre süzülür. '}
          {own ? 'Telefonun ve plakan profilinde gösterilmez.' : 'Telefon ve plaka profilde gösterilmez.'}
        </Text>
      </View>
    </View>
  );
}

/** Bilet şeridi: iş, üyelik, belge sayısı; şoförde koçanda aracı. */
function Stats({ profile }: { profile: Profile }) {
  const cells = [
    { value: String(profile.completedJobs), label: 'iş' },
    { value: membershipText(profile.memberSince), label: 'üyelik' },
    { value: String(profile.verifiedDocuments.length), label: 'belge' },
  ];
  return (
    <View style={styles.stats}>
      <View style={styles.cells}>
        {cells.map((cell, i) => (
          <View key={cell.label} style={[styles.cell, i > 0 && styles.cellDivider]}>
            <Text style={styles.cellValue}>{cell.value}</Text>
            <Text style={styles.cellLabel}>{cell.label}</Text>
          </View>
        ))}
      </View>
      {profile.trailer ? (
        <View style={styles.stub}>
          <View style={[styles.notch, styles.notchTop]} />
          <View style={[styles.notch, styles.notchBottom]} />
          <Text style={styles.stubKicker}>ARACI</Text>
          <Text style={styles.stubValue} numberOfLines={1} adjustsFontSizeToFit>
            {trailerLabel(profile.trailer).replace(' dorse', '')}
          </Text>
          {profile.capacityTons !== null ? <Text style={styles.stubSub}>{String(profile.capacityTons).replace('.', ',')} t</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

function Badges({ profile }: { profile: Profile }) {
  return (
    <View>
      <Text style={styles.section}>DOĞRULANMIŞ BELGELER</Text>
      <View style={styles.badges}>
        {profile.verifiedDocuments.length === 0 ? <Text style={styles.muted}>Geçerli, onaylı belge yok.</Text> : null}
        {profile.verifiedDocuments.map((type) => (
          <View key={type} style={styles.badge}>
            <CheckIcon size={14} color={colors.success} />
            <Text style={styles.badgeText}>{BADGE_LABELS[type]}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function Criteria({ profile }: { profile: Profile }) {
  if (profile.isNewMember || profile.ratings.count === 0) return null;
  const rows = criteriaFor(profile.role).filter((c) => c.key !== 'overall');
  return (
    <View>
      <Text style={styles.section}>ÖLÇÜTLER</Text>
      <View style={styles.card}>
        {rows.map((c, i) => {
          const value = c.key === 'overall' ? profile.ratings.average : profile.ratings[c.key];
          return (
            <View key={c.key} style={[styles.criterion, i > 0 && styles.criterionDivider]}>
              <Text style={styles.criterionLabel}>{c.label}</Text>
              <Text accessibilityLabel={value === null ? 'puan yok' : `${scoreText(value)} yıldız`} style={styles.criterionStars}>
                {value === null ? '' : '★'.repeat(Math.round(value))}
                <Text style={styles.criterionEmpty}>{value === null ? '' : '★'.repeat(5 - Math.round(value))}</Text>
              </Text>
              <Text style={styles.criterionValue}>{value === null ? '—' : scoreText(value)}</Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

function Comments({ profile, filter, onFilter }: { profile: Profile } & FilterProps) {
  const all = profile.ratings.comments;
  if (all.length === 0) return null;
  const shown = filterComments(all, filter);
  return (
    <View>
      <View style={styles.sectionRow}>
        <Text style={[styles.section, styles.sectionInline]}>{filter === 'all' ? 'YORUMLAR' : `YORUMLAR · ${filter} YILDIZ`}</Text>
        {filter !== 'all' ? (
          <Tappable feedback="fade" accessibilityRole="button" onPress={() => onFilter('all')} hitSlop={12}>
            <Text style={styles.link}>Süzgeci kaldır</Text>
          </Tappable>
        ) : null}
      </View>
      <View style={styles.comments}>
        {shown.length === 0 ? <Text style={styles.muted}>Bu puanda yorum yok.</Text> : null}
        {shown.map((c, i) => (
          <View key={`${c.createdAt}-${i}`} style={styles.comment}>
            <Text style={styles.commentText}>{c.comment}</Text>
            <Text style={styles.muted}>
              <Text accessibilityLabel={`${c.overall} yıldız`} style={styles.commentStars}>
                {'★'.repeat(c.overall)}
              </Text>
              {'  '}
              {agoText(c.createdAt)}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const NOTCH = 18;

const styles = StyleSheet.create({
  avatar: { width: 62, height: 62, borderRadius: 31, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 20, fontWeight: '800', color: colors.accentText },
  board: { flexDirection: 'row', gap: 18, alignItems: 'center' },
  score: { gap: 2 },
  average: { fontSize: 76, lineHeight: 80, fontWeight: '800', letterSpacing: -3, color: colors.accent },
  heroStars: { fontSize: 18, letterSpacing: 2, color: colors.accent },
  scoreMeta: { fontSize: 15, color: colors.inkMuted },
  bars: { flex: 1, gap: 2 },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 30 },
  barStar: { width: 12, fontSize: 15, fontWeight: '700', color: colors.inkMuted },
  barStarOn: { color: colors.inkText },
  barIcon: { fontSize: 13, color: colors.accent },
  track: { flex: 1, height: 10, borderRadius: 5, backgroundColor: colors.inkRaised, overflow: 'hidden' },
  fill: { height: 10, borderRadius: 5, backgroundColor: colors.accent },
  fillDim: { opacity: 0.35 },
  barCount: { minWidth: 24, textAlign: 'right', fontSize: 15, fontWeight: '700', color: colors.inkMuted },
  body: { marginTop: -96, gap: 20 },
  stats: { flexDirection: 'row', borderRadius: radius.sheet, overflow: 'hidden', backgroundColor: colors.surface, ...shadow, shadowOpacity: 0.16 },
  cells: { flex: 1, flexDirection: 'row', paddingVertical: 14 },
  cell: { flex: 1, paddingHorizontal: 14, justifyContent: 'center' },
  cellDivider: { borderLeftWidth: 1, borderLeftColor: colors.border },
  cellValue: { fontSize: 26, fontWeight: '800', letterSpacing: -0.6, color: colors.text },
  cellLabel: { fontSize: 14, color: colors.textMuted },
  stub: { width: 100, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6, backgroundColor: colors.accent, borderLeftWidth: 2, borderStyle: 'dashed', borderLeftColor: 'rgba(36,39,44,0.25)' },
  notch: { position: 'absolute', left: -NOTCH / 2 - 1, width: NOTCH, height: NOTCH, borderRadius: NOTCH / 2, backgroundColor: colors.background },
  notchTop: { top: -NOTCH / 2 },
  notchBottom: { bottom: -NOTCH / 2 },
  stubKicker: { fontSize: 12, fontWeight: '800', letterSpacing: 1.2, color: colors.accentText },
  stubValue: { fontSize: 18, fontWeight: '800', color: colors.accentText },
  stubSub: { fontSize: 13, color: colors.accentText },
  section: { marginBottom: 10, fontSize: 13, fontWeight: '800', letterSpacing: 1.2, color: colors.textMuted },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  sectionInline: { marginBottom: 0 },
  link: { fontSize: 15, fontWeight: '700', color: colors.link },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: colors.successSoft },
  badgeText: { fontSize: 14, fontWeight: '700', color: colors.success },
  card: { paddingHorizontal: 18, borderRadius: radius.sheet - 4, backgroundColor: colors.surface },
  criterion: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 64 },
  criterionDivider: { borderTopWidth: 1, borderTopColor: colors.border },
  criterionLabel: { flex: 1, fontSize: 17, color: colors.text },
  criterionStars: { fontSize: 15, letterSpacing: 1, color: colors.accent },
  criterionEmpty: { color: colors.border },
  criterionValue: { minWidth: 36, textAlign: 'right', fontSize: 20, fontWeight: '800', color: colors.text },
  comments: { gap: 10 },
  comment: { gap: 6, padding: 18, borderRadius: radius.sheet - 4, backgroundColor: colors.surface },
  commentText: { fontSize: 17, lineHeight: 24, color: colors.text },
  commentStars: { color: colors.accent },
  muted: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
  note: { flexDirection: 'row', gap: 10, paddingHorizontal: 4 },
  noteText: { flex: 1, fontSize: 14, lineHeight: 20, color: colors.textSecondary },
});
