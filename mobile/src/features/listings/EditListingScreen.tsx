import { useRouter } from 'expo-router';
import { useState, type Dispatch, type SetStateAction } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Text } from '@/ui/Text';
import { ApiError } from '@/api/client';
import { ErrorNote, PrimaryButton } from '@/ui/components';
import { colors } from '@/ui/theme';

import type { District, ListingView, Province } from './api';
import { CargoStep } from './CargoStep';
import { buildRevision, draftFromListing } from './editModel';
import { FreightStep } from './FreightStep';
import { FormLayout, listingStyles, TopBar } from './ListingUi';
import { cargoProblems, freightProblems, scheduleProblems, type ListingDraft, type StopDraft } from './listingModel';
import { ScheduleStep } from './ScheduleStep';
import { useMyListings, usePlaces, useQuote, useReviseListing } from './useListings';

const STEPS = [
  { title: 'Ne zaman?', next: 'Devam: Yük bilgileri' },
  { title: 'Ne taşınacak?', next: 'Devam: Navlun' },
  { title: 'Ne kadar ödeyeceksin?', next: 'Değişiklikleri kaydet' },
];
const LAST = STEPS.length - 1;

/**
 * UC-09 adım 2–5: yayındaki ilanın zamanı, yükü ve navlunu değişir. Yükleme ve teslim yeri değişmez;
 * kaydedince ilanı talep etmiş şoförlerden yeniden onay istenir.
 */
export function EditListingScreen({ id }: { id: string }) {
  const router = useRouter();
  const places = usePlaces();
  const mine = useMyListings(true);
  const listing = mine.data?.find((l) => l.id === id);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

  if (places.isPending || mine.isPending) return <ActivityIndicator style={styles.loading} color={colors.accent} />;
  if (!places.data || !listing || listing.status !== 'published') {
    return (
      <FormLayout>
        <TopBar title="İlanı düzenle" backLabel="Geri dön" onBack={back} />
        <View style={styles.loading}>
          <ErrorNote>{listing ? 'Yalnızca yayındaki, eşleşmemiş ilan düzenlenebilir.' : 'Bu ilan bulunamadı.'}</ErrorNote>
        </View>
      </FormLayout>
    );
  }
  return <EditForm listing={listing} provinces={places.data} findDistrict={places.findDistrict} onDone={back} />;
}

type FormProps = { listing: ListingView; provinces: Province[]; findDistrict: (id: number | null) => District | null; onDone: () => void };

function EditForm({ listing, provinces, findDistrict, onDone }: FormProps) {
  const [now] = useState(() => new Date());
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<ListingDraft>(() => draftFromListing(listing, provinces, now));
  const revise = useReviseListing(listing.id);
  const pickup = findDistrict(draft.pickup.districtId);
  const delivery = findDistrict(draft.delivery.districtId);
  const quote = useQuote(
    pickup && delivery
      ? { pickupDistrictId: pickup.id, pickupPin: draft.pickup.pin, deliveryDistrictId: delivery.id, deliveryPin: draft.delivery.pin, trailer: draft.trailer, adr: draft.adr }
      : null,
  );

  const problems = problemsFor(step, draft, now, quote.data ?? null);
  const next = () => (step < LAST ? setStep(step + 1) : revise.mutate(buildRevision(draft, now), { onSuccess: onDone }));
  const footer = (
    <View>
      <PrimaryButton label={STEPS[step].next} disabled={problems.length > 0} loading={revise.isPending} onPress={next} />
      <Text style={listingStyles.hint}>{problems[0] ?? 'Kaydedince ilanı talep etmiş şoförlerden yeniden onay istenir.'}</Text>
    </View>
  );

  return (
    <FormLayout footer={footer}>
      <TopBar title="İlanı düzenle" backLabel={step > 0 ? 'Önceki adım' : 'Vazgeç'} onBack={() => (step > 0 ? setStep(step - 1) : onDone())} right={`${step + 1} / ${STEPS.length}`} />
      <Text accessibilityRole="header" style={styles.title}>
        {STEPS[step].title}
      </Text>
      <Text style={styles.muted}>
        {listing.pickup.province}, {listing.pickup.district} → {listing.delivery.province}, {listing.delivery.district} · yerler değişmez
      </Text>
      <View style={styles.body}>
        <StepBody step={step} draft={draft} setDraft={setDraft} now={now} quote={quote} />
      </View>
      {revise.error ? <ErrorNote>{revise.error instanceof ApiError ? revise.error.message : 'Değişiklikler kaydedilemedi. Tekrar dene.'}</ErrorNote> : null}
    </FormLayout>
  );
}

type BodyProps = { step: number; draft: ListingDraft; setDraft: Dispatch<SetStateAction<ListingDraft>>; now: Date; quote: ReturnType<typeof useQuote> };

function StepBody({ step, draft, setDraft, now, quote }: BodyProps) {
  const updateStop = (key: 'pickup' | 'delivery', update: (stop: StopDraft) => StopDraft) => setDraft((d) => ({ ...d, [key]: update(d[key]) }));
  if (step === 0) return <ScheduleStep draft={draft} now={now} quote={quote.data} onChange={updateStop} />;
  if (step === 1) return <CargoStep draft={draft} onChange={setDraft} />;
  return <FreightStep draft={draft} quote={quote.data} onChange={setDraft} />;
}

function problemsFor(step: number, draft: ListingDraft, now: Date, quote: Parameters<typeof scheduleProblems>[2]): string[] {
  const schedule = scheduleProblems(draft, now, quote);
  if (step === 0) return schedule;
  if (step === 1) return cargoProblems(draft);
  return [...schedule, ...cargoProblems(draft), ...freightProblems(draft)];
}

const styles = StyleSheet.create({
  loading: { marginTop: 32 },
  title: { marginTop: 16, fontSize: 28, fontWeight: '700', lineHeight: 32, color: colors.text },
  muted: { marginTop: 6, fontSize: 14, color: colors.textMuted },
  body: { marginTop: 16 },
});
