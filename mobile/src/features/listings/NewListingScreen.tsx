import { useRouter } from 'expo-router';
import { useState, type Dispatch, type SetStateAction } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { ApiError } from '@/api/client';
import { BackButton, ErrorNote, PrimaryButton, ProgressSteps, Screen, textStyles } from '@/ui/components';
import { CheckIcon } from '@/ui/icons';
import { colors } from '@/ui/theme';

import type { District, Province, PublishResult } from './api';
import { CargoStep } from './CargoStep';
import { FreightStep } from './FreightStep';
import { listingStyles } from './ListingUi';
import { buildInput, cargoProblems, emptyDraft, freightProblems, routeProblems, transitProblem, type ListingDraft, type StopDraft } from './listingModel';
import { ReviewStep } from './ReviewStep';
import { RouteSummary, StopCard } from './RouteStep';
import { useCreateListing, usePlaces, useQuote } from './useListings';

const STEPS = [
  { name: 'Güzergah', title: 'Nereden nereye?', next: 'Devam: Yük bilgileri' },
  { name: 'Yük', title: 'Ne taşınacak?', next: 'Devam: Navlun' },
  { name: 'Navlun', title: 'Ne kadar ödeyeceksin?', next: 'Devam: Kontrol et' },
  { name: 'Kontrol et', title: 'İlanın hazır', next: 'İlanı yayınla' },
];

/** UC-02: işverenin yeni yük ilanı (4 adım; tasarım: pano 18–22). */
export function NewListingScreen() {
  const places = usePlaces();

  if (places.isPending) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }
  if (places.isError) {
    return (
      <Screen>
        <ErrorNote>{places.error instanceof ApiError ? places.error.message : 'İl ve ilçe listesi yüklenemedi.'}</ErrorNote>
      </Screen>
    );
  }
  return <ListingForm provinces={places.data} findDistrict={places.findDistrict} />;
}

type FormProps = { provinces: Province[]; findDistrict: (id: number | null) => District | null };

function ListingForm({ provinces, findDistrict }: FormProps) {
  const router = useRouter();
  const [now] = useState(() => new Date());
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<ListingDraft>(emptyDraft);
  const [published, setPublished] = useState<PublishResult | null>(null);
  const create = useCreateListing();

  const pickup = findDistrict(draft.pickup.districtId);
  const delivery = findDistrict(draft.delivery.districtId);
  const quote = useQuote(
    pickup && delivery
      ? { pickupDistrictId: pickup.id, pickupPin: draft.pickup.pin, deliveryDistrictId: delivery.id, deliveryPin: draft.delivery.pin, trailer: draft.trailer, adr: draft.adr }
      : null,
  );

  if (published) {
    return (
      <Published
        result={published}
        onHome={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        onAnother={() => {
          setPublished(null);
          setDraft(emptyDraft());
          setStep(0);
        }}
      />
    );
  }

  const problems = problemsFor(step, draft, now, quote.data ?? null, !!(pickup && delivery));
  const back = () => {
    if (step > 0) setStep(step - 1);
    else if (router.canGoBack()) router.back();
    else router.replace('/');
  };
  const next = () => {
    if (step < 3) {
      setStep(step + 1);
      return;
    }
    create.mutate(buildInput(draft, now), { onSuccess: setPublished });
  };

  return (
    <Screen>
      <View style={styles.header}>
        <BackButton label={step > 0 ? 'Önceki adım' : 'Geri dön'} onPress={back} />
        <ProgressSteps current={step + 1} />
      </View>
      <Text style={styles.stepName}>
        Adım {step + 1} / 4 · {STEPS[step].name}
      </Text>
      <Text accessibilityRole="header" style={listingStyles.stepTitle}>
        {STEPS[step].title}
      </Text>

      <StepBody step={step} draft={draft} setDraft={setDraft} setStep={setStep} provinces={provinces} pickup={pickup} delivery={delivery} now={now} quote={quote} />

      {create.error ? (
        <View style={styles.errorBox}>
          <ErrorNote>{create.error instanceof ApiError ? create.error.message : 'İlan yayınlanamadı. Tekrar dene.'}</ErrorNote>
        </View>
      ) : null}

      <View style={styles.spacer} />
      <PrimaryButton label={STEPS[step].next} disabled={problems.length > 0} loading={create.isPending} onPress={next} />
      {problems.map((problem) => (
        <Text key={problem} style={styles.hint}>
          {problem}
        </Text>
      ))}
    </Screen>
  );
}

type BodyProps = {
  step: number;
  draft: ListingDraft;
  setDraft: Dispatch<SetStateAction<ListingDraft>>;
  setStep: (step: number) => void;
  provinces: Province[];
  pickup: District | null;
  delivery: District | null;
  now: Date;
  quote: ReturnType<typeof useQuote>;
};

/** Seçili adımın içeriği. */
function StepBody({ step, draft, setDraft, setStep, provinces, pickup, delivery, now, quote }: BodyProps) {
  const updateStop = (key: 'pickup' | 'delivery') => (update: (stop: StopDraft) => StopDraft) =>
    setDraft((d) => ({ ...d, [key]: update(d[key]) }));
  switch (step) {
    case 0:
      return (
        <View style={styles.stops}>
          <StopCard mark="A" title="Yükleme yeri" timeLabel="Yükleme zamanı" stop={draft.pickup} provinces={provinces} district={pickup} now={now} error={null} onChange={updateStop('pickup')} />
          <StopCard
            mark="B"
            title="Teslim yeri"
            timeLabel="Teslim zamanı"
            stop={draft.delivery}
            provinces={provinces}
            district={delivery}
            now={now}
            error={transitProblem(draft, now, quote.data ?? null)}
            onChange={updateStop('delivery')}
          />
          <RouteSummary quote={quote.data} loading={quote.isFetching} />
        </View>
      );
    case 1:
      return <CargoStep draft={draft} onChange={setDraft} />;
    case 2:
      return <FreightStep draft={draft} quote={quote.data} pickup={pickup} delivery={delivery} onChange={setDraft} />;
    default:
      return (
        <View>
          <ReviewStep draft={draft} quote={quote.data} pickup={pickup} delivery={delivery} now={now} onEdit={setStep} />
          <Text style={styles.note}>Yayınladıktan sonra, bir şoförle eşleşene kadar ilanı düzenleyebilir veya iptal edebilirsin (UC-09).</Text>
        </View>
      );
  }
}

function problemsFor(step: number, draft: ListingDraft, now: Date, quote: Parameters<typeof routeProblems>[2], placesChosen: boolean): string[] {
  const waiting = placesChosen && !quote ? ['Mesafe hesaplanıyor…'] : [];
  if (step === 0) return [...routeProblems(draft, now, quote), ...waiting];
  if (step === 1) return cargoProblems(draft);
  if (step === 2) return freightProblems(draft);
  return [...routeProblems(draft, now, quote), ...cargoProblems(draft), ...freightProblems(draft)];
}

function Published({ result, onHome, onAnother }: { result: PublishResult; onHome: () => void; onAnother: () => void }) {
  return (
    <Screen>
      <View style={styles.doneIcon}>
        <CheckIcon size={28} color={colors.success} />
      </View>
      <Text accessibilityRole="header" style={textStyles.title}>
        İlanın yayında
      </Text>
      <Text style={textStyles.lead}>
        {result.listing.pickup.province} → {result.listing.delivery.province}. Dorsesi, belgesi ve tercihleri uyan şoförler ilanı yük pazarında
        görecek. Talep gelince İlanlarım bölümünde göreceksin.
      </Text>
      {result.belowSuggested ? (
        <Text style={styles.below}>Navlun önerilen aralığın altında; talep gelmezse teklifi artırmayı düşünebilirsin.</Text>
      ) : null}
      <View style={styles.spacer} />
      <PrimaryButton label="İlanlarıma dön" onPress={onHome} />
      <Pressable accessibilityRole="button" onPress={onAnother} style={styles.secondary}>
        <Text style={styles.secondaryText}>Yeni ilan oluştur</Text>
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepName: { marginTop: 18, fontSize: 13, color: colors.textMuted },
  stops: { marginTop: 20, gap: 16 },
  note: { marginTop: 14, fontSize: 13, lineHeight: 19, color: colors.textMuted },
  errorBox: { marginTop: 16 },
  spacer: { flex: 1, minHeight: 24 },
  hint: { marginTop: 8, fontSize: 13, color: colors.textMuted, textAlign: 'center' },
  doneIcon: {
    marginTop: 40,
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: colors.successSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  below: { marginTop: 14, fontSize: 14, lineHeight: 20, color: colors.link },
  secondary: {
    marginTop: 10,
    height: 52,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryText: { fontSize: 16, fontWeight: '600', color: colors.text },
});
