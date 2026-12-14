import { useMutation, type UseMutationResult } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { ApiError } from '@/api/client';
import { WizardLayout } from '@/features/listings/ListingUi';
import { ErrorNote, PrimaryButton, Screen } from '@/ui/components';
import { DarkHero, heroText } from '@/ui/DarkHero';
import { CheckIcon, LockIcon, ShieldIcon } from '@/ui/icons';
import { Tappable } from '@/ui/Tappable';
import { Text } from '@/ui/Text';
import { colors, radius } from '@/ui/theme';

import { onboardingApi, type DocumentSlot, type DocumentType, type OnboardingView } from './api';
import { DocumentCard, tagFor } from './DocumentCard';
import { DOCUMENT_TEXTS } from './documentTexts';
import { evaluateDraft, initialDraft, type Draft, type DraftUpdate } from './draftModel';
import { useOnboarding, useOnboardingCache } from './useOnboarding';
import { initialSelection, stackOrder, validityOf, WALLET_NAMES } from './walletModel';

/**
 * Yön 1 "belge cüzdanı": belgeler üst üste kartlar; dokunulan kart öne gelir, altında o belgenin yükleme kartı
 * ve tüm belgelerin geçerlilik çubukları durur.
 *
 * UC-01 4a: aktif hesap eksik, reddedilmiş ya da süresi dolmuş belgesini sonradan yükler.
 * Her belge kendi düğmesiyle gönderilir; hesap açık kalır, belge yönetici kuyruğuna "belge güncelleme" olarak düşer.
 */
export function MyDocumentsScreen() {
  const onboarding = useOnboarding();

  if (onboarding.isPending) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }
  if (onboarding.isError) {
    return (
      <Screen>
        <ErrorNote>{onboarding.error instanceof ApiError ? onboarding.error.message : 'Belgeler yüklenemedi.'}</ErrorNote>
      </Screen>
    );
  }
  return (
    <MyDocuments view={onboarding.data} refreshing={onboarding.isRefetching} onRefresh={() => void onboarding.refetch()} />
  );
}

type Drafts = Partial<Record<DocumentType, Draft>>;

type UploadRequest = { type: DocumentType; validUntil: string | null; files: Parameters<typeof onboardingApi.upload>[2] };

function MyDocuments({ view, refreshing, onRefresh }: { view: OnboardingView; refreshing: boolean; onRefresh: () => void }) {
  const router = useRouter();
  const cache = useOnboardingCache();
  const [drafts, setDrafts] = useState<Drafts>({});
  const [sent, setSent] = useState<DocumentType | null>(null);
  const [selected, setSelected] = useState<DocumentType | null>(() => initialSelection(view.documents));

  const upload = useMutation({
    mutationFn: ({ type, validUntil, files }: UploadRequest) => onboardingApi.upload(type, validUntil, files),
    onSuccess: (_, { type }) => {
      setDrafts((current) => {
        const next = { ...current };
        delete next[type];
        return next;
      });
      setSent(type);
      void cache.refresh();
    },
  });

  const updateDraft = (slot: DocumentSlot, update: DraftUpdate) => {
    setSent(null);
    setDrafts((current) => ({ ...current, [slot.type]: update(current[slot.type] ?? initialDraft(slot)) }));
  };

  const slot = view.documents.find((s) => s.type === selected) ?? null;

  const header = (
    <DarkHero large title="Belge cüzdanım" backLabel="Geri dön" onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))}>
      <Text style={heroText.line}>Bir karta dokun, öne gelsin.</Text>
    </DarkHero>
  );

  return (
    <WizardLayout header={header} page={0} refreshing={refreshing} onRefresh={onRefresh}>
      <Wallet slots={view.documents} selected={selected} onSelect={setSelected} />

      {sent ? (
        <View testID="upload-sent" style={styles.sent}>
          <CheckIcon size={18} color={colors.success} />
          <Text style={styles.sentText}>{DOCUMENT_TEXTS[sent].title} onaya gönderildi. Sonucu bu ekranda görürsün.</Text>
        </View>
      ) : null}

      {slot ? (
        <SelectedDocument slot={slot} draft={drafts[slot.type] ?? initialDraft(slot)} onDraftChange={(update) => updateDraft(slot, update)} upload={upload} />
      ) : null}

      <ValidityList slots={view.documents} />

      <View style={styles.note}>
        <LockIcon size={16} color={colors.info} />
        <Text style={styles.noteText}>Belgelerin şifreli saklanır. İncelenen belge değiştirilemez; onaylı belge süresi dolunca buradan yenilenir.</Text>
      </View>
    </WizardLayout>
  );
}

type Upload = UseMutationResult<unknown, Error, UploadRequest>;

/** Öne gelen kartın yükleme kartı: tarih, dosya seçici ve "Onaya gönder" (DocumentCard). */
function SelectedDocument({ slot, draft, onDraftChange, upload }: { slot: DocumentSlot; draft: Draft; onDraftChange: (update: DraftUpdate) => void; upload: Upload }) {
  const state = evaluateDraft(slot, draft);
  const mine = upload.variables?.type === slot.type;
  const busy = upload.isPending && mine;
  const error = upload.isError && mine ? (upload.error instanceof ApiError ? upload.error.message : 'Belge yüklenemedi. Tekrar dene.') : null;
  return (
    <View style={styles.detail}>
      <DocumentCard
        slot={slot}
        draft={draft}
        onDraftChange={onDraftChange}
        canEdit={slot.canUpload && !upload.isPending}
        uploadError={error}
        action={
          slot.canUpload && state.ready ? (
            <PrimaryButton
              label="Onaya gönder"
              loading={busy}
              disabled={upload.isPending && !busy}
              onPress={() => upload.mutate({ type: slot.type, validUntil: state.validUntil, files: state.pickedFiles })}
            />
          ) : null
        }
      />
    </View>
  );
}

type WalletProps = { slots: DocumentSlot[]; selected: DocumentType | null; onSelect: (type: DocumentType) => void };

/** Üst üste duran kartlar; seçili kart en önde ve tam boy. */
function Wallet({ slots, selected, onSelect }: WalletProps) {
  return (
    <View style={styles.wallet}>
      {stackOrder(slots, selected).map((slot) => (
        <WalletCard key={slot.type} slot={slot} front={slot.type === selected} onPress={() => onSelect(slot.type)} />
      ))}
    </View>
  );
}

function WalletCard({ slot, front, onPress }: { slot: DocumentSlot; front: boolean; onPress: () => void }) {
  const tag = tagFor(slot, false, slot.canUpload);
  const missing = slot.current === null;
  const tone = front ? 'front' : missing ? 'missing' : 'back';
  const name = WALLET_NAMES[slot.type];
  return (
    <Tappable
      testID={`wallet-${slot.type}`}
      feedback="fade"
      accessibilityRole="button"
      accessibilityLabel={`${name}: ${tag.label}`}
      accessibilityState={{ selected: front }}
      onPress={onPress}
      style={[styles.card, CARD_TONE[tone], front ? styles.cardFront : styles.cardBack]}>
      <View style={styles.cardTop}>
        <Text style={[styles.cardKicker, tone === 'back' && styles.cardKickerDark]} numberOfLines={1}>
          {DOCUMENT_TEXTS[slot.type].subtitle.toLocaleUpperCase('tr-TR')}
        </Text>
        <Text style={[styles.badge, { color: tag.color, backgroundColor: front || tone === 'back' ? colors.surface : tag.background }]}>
          {tag.label.toLocaleUpperCase('tr-TR')}
        </Text>
      </View>
      <Text style={[styles.cardName, tone === 'back' && styles.cardNameDark]}>{name}</Text>
      {front ? <FrontFooter slot={slot} /> : null}
    </Tappable>
  );
}

function FrontFooter({ slot }: { slot: DocumentSlot }) {
  const reason = slot.current?.status === 'rejected' ? slot.current.rejectionReason : null;
  const line = reason ?? (slot.current ? validityOf(slot).text : 'Henüz yüklenmedi');
  return (
    <View style={styles.cardFooter}>
      <Text style={styles.cardLine} numberOfLines={2}>
        {line}
      </Text>
      <ShieldIcon size={26} color={colors.accentText} />
    </View>
  );
}

const BAR_TONE = { ok: colors.success, soon: colors.accent, expired: colors.danger, none: colors.border } as const;

function ValidityList({ slots }: { slots: DocumentSlot[] }) {
  return (
    <View>
      <Text accessibilityRole="header" style={styles.section}>
        GEÇERLİLİK
      </Text>
      <View style={styles.validity}>
        {slots.map((slot) => {
          const validity = validityOf(slot);
          return (
            <View key={slot.type} accessible accessibilityLabel={`${WALLET_NAMES[slot.type]} geçerlilik: ${validity.text}`} style={styles.validityRow}>
              <View style={styles.validityTop}>
                <Text style={styles.validityName}>{WALLET_NAMES[slot.type]}</Text>
                <Text style={styles.validityText}>{validity.text}</Text>
              </View>
              <View style={styles.bar}>
                <View style={[styles.barFill, { width: `${validity.fill * 100}%`, backgroundColor: BAR_TONE[validity.tone] }]} />
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const PEEK = 92;

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  wallet: { paddingTop: 2 },
  card: { borderRadius: 24, padding: 18, gap: 6 },
  cardBack: { height: PEEK + 26, marginBottom: -26 },
  cardFront: { minHeight: 200, justifyContent: 'flex-start' },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardKicker: { flex: 1, fontSize: 11, fontWeight: '800', letterSpacing: 1.2, color: colors.textSecondary },
  cardKickerDark: { color: colors.inkMuted },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, overflow: 'hidden', fontSize: 11, fontWeight: '800', letterSpacing: 0.6 },
  cardName: { fontSize: 24, fontWeight: '800', letterSpacing: -0.6, color: colors.text },
  cardNameDark: { color: colors.inkText },
  cardFooter: { marginTop: 'auto', paddingTop: 24, flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  cardLine: { flex: 1, fontSize: 13, lineHeight: 18, color: colors.accentText },
  detail: { marginTop: 14 },
  sent: { marginTop: 14, flexDirection: 'row', alignItems: 'flex-start', gap: 8, padding: 12, borderRadius: radius.md, backgroundColor: colors.successSoft },
  sentText: { flex: 1, fontSize: 14, lineHeight: 20, color: colors.text },
  section: { marginTop: 24, marginBottom: 10, fontSize: 12, fontWeight: '700', letterSpacing: 1.2, color: colors.textMuted },
  validity: { padding: 16, gap: 14, borderRadius: 24, backgroundColor: colors.surface },
  validityRow: { gap: 6 },
  validityTop: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  validityName: { fontSize: 15, fontWeight: '700', color: colors.text },
  validityText: { flex: 1, fontSize: 12, color: colors.textMuted, textAlign: 'right' },
  bar: { height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: colors.border },
  barFill: { height: 8, borderRadius: 4 },
  note: { marginTop: 16, flexDirection: 'row', gap: 10, paddingHorizontal: 4 },
  noteText: { flex: 1, fontSize: 13, lineHeight: 19, color: colors.textSecondary },
});

const CARD_TONE = StyleSheet.create({
  front: { backgroundColor: colors.accent },
  back: { backgroundColor: colors.ink, borderWidth: 1, borderColor: colors.inkRaised },
  missing: { backgroundColor: colors.surface, borderWidth: 2, borderStyle: 'dashed', borderColor: colors.inputBorder },
});
