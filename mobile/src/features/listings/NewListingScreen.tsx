import { useRouter } from 'expo-router';
import { useState, type Dispatch, type SetStateAction } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Text } from '@/ui/Text';
import { ApiError } from '@/api/client';
import { trailerLabel } from '@/features/preferences/texts';
import { ErrorNote, PrimaryButton, Screen, textStyles } from '@/ui/components';
import { CheckIcon } from '@/ui/icons';
import { colors } from '@/ui/theme';

import type { District, Province, PublishResult, QuoteView } from './api';
import { CargoStep } from './CargoStep';
import { km } from './format';
import { FreightStep } from './FreightStep';
import { FormLayout, listingStyles, StepHeader } from './ListingUi';
import {
  buildInput,
  cargoLabel,
  cargoProblems,
  emptyDraft,
  freightProblems,
  parseNumber,
  placesProblems,
  scheduleProblems,
  transitProblem,
  type ListingDraft,
  type StopDraft,
} from './listingModel';
import { ReviewStep } from './ReviewStep';
import { RouteStep } from './RouteStep';
import { ScheduleStep } from './ScheduleStep';
import { useCreateListing, usePlaces, useQuote } from './useListings';
import { Tappable } from '@/ui/Tappable';

const STEPS = [
  { title: 'Nereden nereye?', next: 'Devam: Zaman', hint: 'Gün ve saatleri bir sonraki adımda seçeceksin.' },
  { title: 'Ne zaman?', next: 'Devam: Yük bilgileri', hint: 'Saatler Türkiye saatiyle.' },
  { title: 'Ne taşınacak?', next: 'Devam: Navlun', hint: '' },
  { title: 'Ne kadar ödeyeceksin?', next: 'Devam: Kontrol et', hint: '' },
  { title: 'Her şey doğru mu?', next: 'İlanı yayınla', hint: 'Dorsesi, belgesi ve tercihleri uyan şoförler ilanı yük pazarında görür.' },
];
const LAST = STEPS.length - 1;

/** UC-02: işverenin yeni yük ilanı (5 adım; tasarım: pano 23–28). */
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
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));

  if (published) {
    return (
      <Published
        result={published}
        onHome={leave}
        onAnother={() => {
          setPublished(null);
          setDraft(emptyDraft());
          setStep(0);
        }}
      />
    );
  }

  const problems = problemsFor(step, draft, now, quote.data ?? null);
  const next = () => (step < LAST ? setStep(step + 1) : create.mutate(buildInput(draft, now), { onSuccess: setPublished }));

  const footer = (
    <View>
      <PrimaryButton label={STEPS[step].next} disabled={problems.length > 0} loading={create.isPending} onPress={next} />
      <FooterHint step={step} problem={problems[0]} late={transitProblem(draft, now, quote.data ?? null)} />
    </View>
  );

  return (
    <FormLayout footer={footer}>
      <StepHeader
        step={step}
        title={STEPS[step].title}
        subtitle={subtitleFor(step, draft, pickup, delivery, quote.data)}
        backLabel={step > 0 ? 'Önceki adım' : 'Geri dön'}
        onBack={() => (step > 0 ? setStep(step - 1) : leave())}
      />
      <StepBody step={step} draft={draft} setDraft={setDraft} setStep={setStep} provinces={provinces} pickup={pickup} delivery={delivery} now={now} quote={quote} />
      {create.error ? (
        <View style={styles.errorBox}>
          <ErrorNote>{create.error instanceof ApiError ? create.error.message : 'İlan yayınlanamadı. Tekrar dene.'}</ErrorNote>
        </View>
      ) : null}
    </FormLayout>
  );
}

function FooterHint({ step, problem, late }: { step: number; problem: string | undefined; late: string | null }) {
  // Yetişmeyen teslimin uzun açıklaması zaten kartın altında; burada kısa hâli yeter.
  const text = problem ? (problem === late ? 'Teslim zamanını düzeltince devam edebilirsin.' : problem) : STEPS[step].hint;
  return text ? <Text style={listingStyles.hint}>{text}</Text> : null;
}

function routeText(pickup: District | null, delivery: District | null, quote: QuoteView | undefined): string {
  const distance = quote ? ` · ≈ ${km(quote.roadKm)}` : '';
  return `${pickup?.provinceName}, ${pickup?.name} → ${delivery?.provinceName}, ${delivery?.name}${distance}`;
}

function subtitleFor(step: number, draft: ListingDraft, pickup: District | null, delivery: District | null, quote: QuoteView | undefined): string | undefined {
  if (step === 1) return routeText(pickup, delivery, quote);
  if (step !== 3) return undefined;
  const cargo = draft.cargo ? cargoLabel(draft.cargo) : '';
  const trailer = draft.trailer ? trailerLabel(draft.trailer).toLocaleLowerCase('tr-TR') : '';
  const weight = String(parseNumber(draft.weight) ?? '').replace('.', ',');
  return `${pickup?.provinceName} → ${delivery?.provinceName}${quote ? ` · ≈ ${km(quote.roadKm)}` : ''} · ${cargo}, ${weight} t, ${trailer}`;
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
  const updateStop = (key: 'pickup' | 'delivery', update: (stop: StopDraft) => StopDraft) => setDraft((d) => ({ ...d, [key]: update(d[key]) }));
  switch (step) {
    case 0:
      return <RouteStep draft={draft} provinces={provinces} pickup={pickup} delivery={delivery} quote={quote.data} quoteLoading={quote.isFetching} onChange={updateStop} />;
    case 1:
      return <ScheduleStep draft={draft} now={now} quote={quote.data} onChange={updateStop} />;
    case 2:
      return <CargoStep draft={draft} onChange={setDraft} />;
    case 3:
      return <FreightStep draft={draft} quote={quote.data} onChange={setDraft} />;
    default:
      return <ReviewStep draft={draft} quote={quote.data} pickup={pickup} delivery={delivery} now={now} onEdit={setStep} />;
  }
}

function problemsFor(step: number, draft: ListingDraft, now: Date, quote: QuoteView | null): string[] {
  const schedule = () => [...scheduleProblems(draft, now, quote), ...(quote ? [] : ['Mesafe hesaplanıyor…'])];
  if (step === 0) return placesProblems(draft);
  if (step === 1) return schedule();
  if (step === 2) return cargoProblems(draft);
  if (step === 3) return freightProblems(draft);
  return [...placesProblems(draft), ...schedule(), ...cargoProblems(draft), ...freightProblems(draft)];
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
      <Tappable accessibilityRole="button" onPress={onAnother} style={styles.secondary}>
        <Text style={styles.secondaryText}>Yeni ilan oluştur</Text>
      </Tappable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  errorBox: { marginTop: 16 },
  spacer: { flex: 1, minHeight: 24 },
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
