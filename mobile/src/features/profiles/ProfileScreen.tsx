import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Text } from '@/ui/Text';
import { ApiError } from '@/api/client';
import { dateTime } from '@/features/listings/format';
import { Card, FormLayout, Row, SectionTitle, TopBar } from '@/features/listings/ListingUi';
import { trailerLabel } from '@/features/preferences/texts';
import { averageText, criteriaFor, scoreText, starsText } from '@/features/ratings/ratingModel';
import { ErrorNote, Pill } from '@/ui/components';
import { colors, radius } from '@/ui/theme';

import { type Profile, useProfile } from './api';
import { BADGE_LABELS, filterComments, memberSinceText, STAR_FILTERS, type StarFilter } from './profileModel';
import { Tappable } from '@/ui/Tappable';

/** UC-15: karşı tarafın profili. Telefon ve plaka eşleşmeden önce de sonra da burada gösterilmez. */
export function ProfileScreen({ id }: { id: string }) {
  const router = useRouter();
  const profile = useProfile(id);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
  return (
    <FormLayout>
      <TopBar title="Profil" backLabel="Geri dön" onBack={back} />
      {profile.isPending ? <ActivityIndicator style={styles.top} color={colors.accent} /> : null}
      {profile.error ? (
        <View style={styles.top}>
          <ErrorNote>{profile.error instanceof ApiError ? profile.error.message : 'Profil yüklenemedi.'}</ErrorNote>
        </View>
      ) : null}
      {profile.data ? <Body profile={profile.data} /> : null}
    </FormLayout>
  );
}

function Body({ profile }: { profile: Profile }) {
  return (
    <View style={styles.body}>
      <View style={styles.head}>
        <Text accessibilityRole="header" style={styles.name}>
          {profile.displayName}
        </Text>
        {profile.isNewMember ? <Pill label="Yeni üye" color={colors.info} background={colors.shipperSoft} /> : null}
      </View>
      <Text style={styles.muted}>
        {profile.role === 'driver' ? 'Şoför' : 'İşveren'} · {memberSinceText(profile.memberSince)} · {profile.completedJobs} tamamlanan iş
      </Text>

      <Card>
        <SectionTitle>DOĞRULANMIŞ BELGELER</SectionTitle>
        {profile.verifiedDocuments.length === 0 ? <Text style={styles.muted}>Geçerli, onaylı belge yok.</Text> : null}
        {profile.verifiedDocuments.map((type) => (
          <Text key={type} style={styles.badge}>
            ✓ {BADGE_LABELS[type]}
          </Text>
        ))}
        {profile.trailer ? <Row label="Araç" value={`${trailerLabel(profile.trailer)} · ${String(profile.capacityTons ?? '').replace('.', ',')} t`} /> : null}
      </Card>

      <Scores profile={profile} />
      <Comments profile={profile} />
    </View>
  );
}

function Scores({ profile }: { profile: Profile }) {
  const ratings = profile.ratings;
  if (profile.isNewMember) {
    return (
      <Card>
        <SectionTitle>PUANLAR</SectionTitle>
        <Text style={styles.muted}>Henüz puan yok. Doğrulanmış belgelerine göz atabilirsin.</Text>
      </Card>
    );
  }
  return (
    <Card>
      <SectionTitle>PUANLAR</SectionTitle>
      <Text style={styles.average}>{averageText(ratings.average, ratings.count)}</Text>
      {criteriaFor(profile.role)
        .filter((c) => c.key !== 'overall')
        .map((c) => {
          const value = c.key === 'overall' ? ratings.average : ratings[c.key];
          return <Row key={c.key} label={c.label} value={value === null ? '—' : scoreText(value)} />;
        })}
    </Card>
  );
}

function Comments({ profile }: { profile: Profile }) {
  const [filter, setFilter] = useState<StarFilter>('all');
  const all = profile.ratings.comments;
  if (all.length === 0) return null;
  const shown = filterComments(all, filter);
  return (
    <Card>
      <SectionTitle>YORUMLAR</SectionTitle>
      <View style={styles.chips}>
        {STAR_FILTERS.map((f) => (
          <Tappable
            key={String(f.value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: filter === f.value }}
            accessibilityLabel={`Yorumlar: ${f.label}`}
            onPress={() => setFilter(f.value)}
            style={[styles.chip, filter === f.value && styles.chipOn]}>
            <Text style={[styles.chipText, filter === f.value && styles.chipTextOn]}>{f.label}</Text>
          </Tappable>
        ))}
      </View>
      {shown.length === 0 ? <Text style={styles.muted}>Bu puanda yorum yok.</Text> : null}
      {shown.map((c, i) => (
        <View key={`${c.createdAt}-${i}`} style={styles.comment}>
          <Text accessibilityLabel={`${c.overall} yıldız`} style={styles.stars}>
            {starsText(c.overall)}
          </Text>
          <Text style={styles.text}>{c.comment}</Text>
          <Text style={styles.muted}>{dateTime(c.createdAt)}</Text>
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  top: { marginTop: 32 },
  body: { marginTop: 20, gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { flexShrink: 1, fontSize: 28, fontWeight: '700', lineHeight: 32, color: colors.text },
  muted: { fontSize: 13, lineHeight: 18, color: colors.textMuted },
  text: { fontSize: 15, lineHeight: 21, color: colors.textSecondary },
  badge: { fontSize: 15, fontWeight: '600', color: colors.success, paddingVertical: 2 },
  average: { fontSize: 20, fontWeight: '700', color: colors.link },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border },
  chipOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  chipText: { fontSize: 14, fontWeight: '600', color: colors.text },
  chipTextOn: { color: colors.link },
  comment: { gap: 2, paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.border },
  stars: { fontSize: 15, color: colors.accent },
});
