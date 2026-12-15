import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Text } from '@/ui/Text';
import { ApiError } from '@/api/client';
import { dateTime } from '@/features/listings/format';
import { Card, SectionTitle } from '@/features/listings/ListingUi';
import { ErrorNote, PrimaryButton, TextField } from '@/ui/components';
import { colors, radius } from '@/ui/theme';

import type { JobRating, RatingView } from './api';
import { COMMENT_MAX, type Criterion, type RateeRole, type RatingDraft, criteriaFor, draftError, emptyDraft, starsText, toInput } from './ratingModel';
import { useGiveRating, useJobRating } from './useRatings';
import { Tappable } from '@/ui/Tappable';

type Props = {
  jobId: string;
  completed: boolean;
  rateeId: string;
  rateeRole: RateeRole;
  rateeName: string;
  /** Bildirimlerdeki yıldızdan gelindiyse genel puan baştan seçili. */
  initialStars?: number;
};

/** UC-06: tamamlanan işte karşı tarafı puanlama kartı. İş tamamlanmadıysa hiç görünmez. */
export function RatingCard({ jobId, completed, rateeId, rateeRole, rateeName, initialStars }: Props) {
  const rating = useJobRating(jobId, completed);
  if (!completed) return null;
  return (
    <Card>
      <SectionTitle>PUANLAMA</SectionTitle>
      {rating.isPending ? <ActivityIndicator color={colors.accent} /> : null}
      {rating.error ? <ErrorNote>{rating.error instanceof ApiError ? rating.error.message : 'Puanlama yüklenemedi.'}</ErrorNote> : null}
      {rating.data ? <RatingBody jobId={jobId} rating={rating.data} rateeId={rateeId} rateeRole={rateeRole} rateeName={rateeName} initialStars={initialStars} /> : null}
    </Card>
  );
}

function RatingBody({ jobId, rating, rateeId, rateeRole, rateeName, initialStars }: Omit<Props, 'completed'> & { rating: JobRating }) {
  if (rating.canRate) return <RatingForm jobId={jobId} rateeId={rateeId} rateeRole={rateeRole} rateeName={rateeName} deadline={rating.deadline} initialStars={initialStars} />;
  const myRole: RateeRole = rateeRole === 'driver' ? 'shipper' : 'driver';
  return (
    <View style={styles.gap}>
      {rating.given ? <Summary title="Verdiğin puan" rating={rating.given} ratee={rateeRole} /> : <Text style={styles.muted}>Bu iş için puanlama süresi doldu.</Text>}
      {rating.received ? (
        <Summary title="Aldığın puan" rating={rating.received} ratee={myRole} />
      ) : (
        <Text style={styles.muted}>Karşı taraf henüz puan vermedi.</Text>
      )}
    </View>
  );
}

type FormProps = { jobId: string; rateeId: string; rateeRole: RateeRole; rateeName: string; deadline: string | null; initialStars?: number };

function RatingForm({ jobId, rateeId, rateeRole, rateeName, deadline, initialStars }: FormProps) {
  const give = useGiveRating(jobId, rateeId);
  const [draft, setDraft] = useState<RatingDraft>(() => ({ ...emptyDraft(), overall: initialStars ?? 0 }));
  const [shownError, setShownError] = useState<string | null>(null);
  const set = (key: Criterion, value: number) => setDraft((current) => ({ ...current, [key]: value }));
  const submit = () => {
    const problem = draftError(draft);
    setShownError(problem);
    if (!problem) give.mutate(toInput(draft));
  };
  const serverError = give.error instanceof ApiError ? give.error.message : give.error ? 'Puan gönderilemedi. Tekrar dene.' : null;

  return (
    <View style={styles.gap}>
      <Text style={styles.text}>
        {rateeName} ile çalışman nasıldı?{deadline ? ` Son gün: ${dateTime(deadline)}.` : ''}
      </Text>
      <Text style={styles.muted}>Karşı tarafın verdiği puanı, sen puan verince görürsün.</Text>
      {criteriaFor(rateeRole).map((criterion) => (
        <StarInput key={criterion.key} label={criterion.label} value={draft[criterion.key]} onChange={(value) => set(criterion.key, value)} />
      ))}
      <TextField
        label="Yorum (isteğe bağlı)"
        value={draft.comment}
        onChangeText={(comment) => setDraft((current) => ({ ...current, comment }))}
        maxLength={COMMENT_MAX}
        multiline
        hint="Yorumun karşı tarafın profilinde görünür. Adın gösterilmez."
      />
      {shownError || serverError ? <ErrorNote>{shownError ?? serverError}</ErrorNote> : null}
      <PrimaryButton label="Gönder" loading={give.isPending} onPress={submit} />
    </View>
  );
}

/** 1–5 yıldız. Her yıldız ekran okuyucuda "İletişim: 4 yıldız" olarak okunur. */
export function StarInput({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  return (
    <View style={styles.starRow}>
      <Text style={styles.starLabel}>{label}</Text>
      <View style={styles.stars}>
        {[1, 2, 3, 4, 5].map((score) => (
          <Tappable
            key={score}
            accessibilityRole="button"
            accessibilityLabel={`${label}: ${score} yıldız`}
            accessibilityState={{ selected: value === score }}
            onPress={() => onChange(score)}
            style={styles.starButton}>
            <Text style={[styles.star, score <= value && styles.starOn]}>{score <= value ? '★' : '☆'}</Text>
          </Tappable>
        ))}
      </View>
    </View>
  );
}

function Summary({ title, rating, ratee }: { title: string; rating: RatingView; ratee: RateeRole }) {
  return (
    <View style={styles.summary}>
      <Text style={styles.summaryTitle}>{title}</Text>
      {criteriaFor(ratee).map((criterion) => (
        <View key={criterion.key} style={styles.summaryRow}>
          <Text style={styles.muted}>{criterion.label}</Text>
          <Text accessibilityLabel={`${criterion.label}: ${rating[criterion.key]} yıldız`} style={styles.starsSmall}>
            {starsText(rating[criterion.key])}
          </Text>
        </View>
      ))}
      {rating.comment ? <Text style={styles.text}>“{rating.comment}”</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 12 },
  text: { fontSize: 15, lineHeight: 21, color: colors.textSecondary },
  muted: { fontSize: 13, lineHeight: 18, color: colors.textMuted },
  starRow: { gap: 6 },
  starLabel: { fontSize: 14, fontWeight: '600', color: colors.textSecondary },
  stars: { flexDirection: 'row', gap: 4 },
  starButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  star: { fontSize: 30, color: colors.disabledStrong },
  starOn: { color: colors.accent },
  summary: { gap: 6, padding: 12, borderRadius: radius.md, backgroundColor: colors.surfaceRaised },
  summaryTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  starsSmall: { fontSize: 16, color: colors.accent },
});
