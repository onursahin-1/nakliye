import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Keyboard, StyleSheet, View } from 'react-native';

import { Text, TextInput } from '@/ui/Text';
import { ApiError } from '@/api/client';
import { WizardLayout } from '@/features/listings/ListingUi';
import { ErrorNote, PrimaryButton, Screen } from '@/ui/components';
import { DarkHero, heroText } from '@/ui/DarkHero';
import { CameraIcon, CheckIcon, ClockIcon, CloseIcon, LockIcon } from '@/ui/icons';
import { colors, radius, shadow } from '@/ui/theme';

import { onboardingApi, type DocumentSlot, type DocumentType, type OnboardingView, type PickedFile } from './api';
import { chooseFileSource, FileLinks } from './DocumentCard';
import { formatDay, fromIsoDate, maskDate } from './dates';
import { DOCUMENT_TEXTS } from './documentTexts';
import { draftActions, evaluateDraft, initialDraft, type Draft, type DraftUpdate } from './draftModel';
import { PickError, takePhoto } from './filePicker';
import { DOCUMENT_SHORT, focusSlot, focusTitle, remainingFraction, remainingText, slotState, type SlotState, uploadStep } from './myDocumentsModel';
import { useOnboarding, useOnboardingCache } from './useOnboarding';
import { Tappable } from '@/ui/Tappable';

/**
 * UC-01 4a: aktif hesap eksik, reddedilmiş ya da süresi dolmuş belgesini sonradan yükler (tasarım: Belgelerim).
 * Düzeltilmesi gereken belge koyu üst alanda öne çıkar: fotoğraf, tarih, gönder. Diğer belgeler altta bilet kartlarda;
 * hesap açık kalır, belge yönetici kuyruğuna "belge güncelleme" olarak düşer.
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
  return <MyDocuments view={onboarding.data} />;
}

type UploadRequest = { type: DocumentType; validUntil: string | null; files: PickedFile[] };

function MyDocuments({ view }: { view: OnboardingView }) {
  const router = useRouter();
  const cache = useOnboardingCache();
  // Kullanıcı "Yükle"ye bastığı belge öne geçer; yoksa ekran düzeltilmesi gerekeni seçer.
  const [chosen, setChosen] = useState<DocumentType | null>(null);
  const [drafts, setDrafts] = useState<Partial<Record<DocumentType, Draft>>>({});
  const [sent, setSent] = useState<DocumentType | null>(null);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const focus = view.documents.find((slot) => slot.type === chosen && slot.canUpload) ?? focusSlot(view.documents);

  const upload = useMutation({
    mutationFn: ({ type, validUntil, files }: UploadRequest) => onboardingApi.upload(type, validUntil, files),
    onSuccess: (_, { type }) => {
      setDrafts((current) => ({ ...current, [type]: undefined }));
      setChosen(null);
      setSent(type);
      void cache.refresh();
    },
  });

  const updateDraft = (slot: DocumentSlot, update: DraftUpdate) => {
    setSent(null);
    setDrafts((current) => ({ ...current, [slot.type]: update(current[slot.type] ?? initialDraft(slot)) }));
  };

  const header = (
    <DarkHero backLabel="Geri dön" onBack={back} title="Belgelerim" large>
      {focus ? (
        <FocusUpload
          slot={focus}
          draft={drafts[focus.type] ?? initialDraft(focus)}
          onChange={(update) => updateDraft(focus, update)}
          busy={upload.isPending}
          error={upload.isError && upload.variables?.type === focus.type ? errorText(upload.error) : null}
          onSend={(validUntil, files) => upload.mutate({ type: focus.type, validUntil, files })}
        />
      ) : (
        <AllGood />
      )}
    </DarkHero>
  );

  const others = view.documents.filter((slot) => slot.type !== focus?.type);

  return (
    <WizardLayout header={header} page={0}>
      {sent ? (
        <View testID="upload-sent" style={styles.sent}>
          <CheckIcon size={18} color={colors.success} />
          <Text style={styles.sentText}>{DOCUMENT_TEXTS[sent].title} onaya gönderildi. Sonucu bu ekranda görürsün.</Text>
        </View>
      ) : null}

      {others.length > 0 ? <Text style={styles.section}>{focus ? 'DİĞER BELGELERİN' : 'BELGELERİN'}</Text> : null}
      <View style={styles.cards}>
        {others.map((slot) => (
          <DocumentTicket key={slot.type} slot={slot} onUpload={slot.canUpload ? () => setChosen(slot.type) : undefined} />
        ))}
      </View>

      <View style={styles.note}>
        <LockIcon size={18} color={colors.info} />
        <Text style={styles.noteText}>İncelenen belge değiştirilemez; onaylı belge süresi dolunca yenilenir. Belgelerin şifreli saklanır.</Text>
      </View>
    </WizardLayout>
  );
}

function errorText(error: unknown): string {
  return error instanceof ApiError ? error.message : 'Belge yüklenemedi. Tekrar dene.';
}

function AllGood() {
  return (
    <View style={styles.focusHead}>
      <View style={styles.inline}>
        <View style={[styles.redDot, styles.greenDot]} />
        <Text style={styles.focusTitle}>Belgelerin güncel</Text>
      </View>
      <Text style={heroText.line}>Yüklemen gereken belge yok. Süresi dolan belge burada öne çıkar.</Text>
    </View>
  );
}

type FocusProps = {
  slot: DocumentSlot;
  draft: Draft;
  onChange: (update: DraftUpdate) => void;
  busy: boolean;
  error: string | null;
  onSend: (validUntil: string | null, files: PickedFile[]) => void;
};

/** Öne çıkan belge: yönetici notu, çerçeve, fotoğraf/dosya, tarih ve gönder. */
function FocusUpload({ slot, draft, onChange, busy, error, onSend }: FocusProps) {
  const [pickError, setPickError] = useState<string | null>(null);
  const state = evaluateDraft(slot, draft);
  const filesOk = draft.files.slice(0, slot.minFiles).every((file) => file !== null);
  const step = uploadStep(filesOk, state.ready);
  const pick = async (source: () => Promise<PickedFile | null>) => {
    setPickError(null);
    try {
      const file = await source();
      if (file) onChange((current) => draftActions.setFile(current, Math.max(0, current.files.findIndex((f) => f === null)), file));
    } catch (failure) {
      setPickError(failure instanceof PickError ? failure.message : 'Dosya açılamadı. Başka bir dosya dene.');
    }
  };

  return (
    <View testID={`document-${slot.type}`} style={styles.focus}>
      <FocusHead slot={slot} />

      <Frame slot={slot} draft={draft} onRemove={(index) => onChange((current) => draftActions.removeFile(current, slot, index))} />

      {!filesOk || state.canAddPage ? <PickButtons onPick={(source) => void pick(source)} /> : null}
      {filesOk && state.canAddPage ? <PageHint slot={slot} draft={draft} /> : null}

      {slot.asksValidity ? <DateField slot={slot} draft={draft} error={state.dateError} onChange={onChange} /> : null}

      <Steps step={step} asksDate={slot.asksValidity} />
      {pickError ? <ErrorNote>{pickError}</ErrorNote> : null}
      {error ? <ErrorNote>{error}</ErrorNote> : null}
      {state.ready ? <PrimaryButton label="Onaya gönder" loading={busy} onPress={() => onSend(state.validUntil, state.pickedFiles)} /> : null}
    </View>
  );
}

function FocusHead({ slot }: { slot: DocumentSlot }) {
  const reason = slot.current?.status === 'rejected' ? slot.current.rejectionReason : null;
  return (
    <View style={styles.focusHead}>
      <View style={styles.inline}>
        <View style={styles.redDot} />
        <Text accessibilityRole="header" style={styles.focusTitle}>
          {focusTitle(slot)}
        </Text>
      </View>
      <Text style={heroText.line}>{reason ? `Yönetici notu: “${reason}”` : DOCUMENT_SHORT[slot.type].hint}</Text>
    </View>
  );
}

function PickButtons({ onPick }: { onPick: (source: () => Promise<PickedFile | null>) => void }) {
  return (
    <View style={styles.pickRow}>
      <Tappable accessibilityRole="button" accessibilityLabel="Fotoğraf çek" onPress={() => onPick(takePhoto)} style={[styles.pick, styles.pickPrimary]}>
        <CameraIcon size={20} color={colors.accentText} />
        <Text style={styles.pickPrimaryText}>Fotoğraf çek</Text>
      </Tappable>
      <Tappable accessibilityRole="button" accessibilityLabel="Dosyadan seç" onPress={() => chooseFileSource(onPick)} style={[styles.pick, styles.pickDark]}>
        <Text style={styles.pickDarkText}>Dosyadan seç</Text>
      </Tappable>
    </View>
  );
}

/** Zorunlu sayfa seçildikten sonra isteğe bağlı sayfa (ör. arka yüz) önerisi. */
function PageHint({ slot, draft }: { slot: DocumentSlot; draft: Draft }) {
  const nextEmpty = Math.max(0, draft.files.findIndex((file) => file === null));
  const label = DOCUMENT_TEXTS[slot.type].fileLabels[nextEmpty === 0 ? draft.files.length : nextEmpty];
  return <Text style={styles.pageHint}>İstersen {label.toLocaleLowerCase('tr-TR')} de ekleyebilirsin.</Text>;
}

/** Belge çerçevesi: seçilen sayfalar içinde; boşken nasıl çekileceğini anlatır. */
function Frame({ slot, draft, onRemove }: { slot: DocumentSlot; draft: Draft; onRemove: (index: number) => void }) {
  const picked = draft.files.filter(Boolean).length;
  return (
    <View style={styles.frame}>
      <View style={[styles.corner, styles.cornerTL]} />
      <View style={[styles.corner, styles.cornerTR]} />
      <View style={[styles.corner, styles.cornerBL]} />
      <View style={[styles.corner, styles.cornerBR]} />
      <View style={styles.paper}>
        {picked === 0 ? (
          <>
            <View style={[styles.line, styles.lineShort]} />
            <View style={styles.line} />
            <View style={[styles.line, styles.lineMid]} />
          </>
        ) : (
          draft.files.map((file, index) =>
            file ? (
              <View key={index} style={styles.fileChip}>
                <CheckIcon size={16} color={colors.accent} />
                <View style={styles.flex}>
                  <Text style={styles.fileChipTitle}>
                    {draft.files.length > 1 ? `${DOCUMENT_TEXTS[slot.type].fileLabels[index]}: ` : ''}Fotoğraf seçildi
                  </Text>
                  <Text style={styles.fileChipName} numberOfLines={1}>
                    {file.name}
                  </Text>
                </View>
                <Tappable accessibilityRole="button" accessibilityLabel={`${file.name} kaldır`} onPress={() => onRemove(index)} hitSlop={10} style={styles.remove}>
                  <CloseIcon size={16} color={colors.inkMuted} />
                </Tappable>
              </View>
            ) : (
              <Text key={index} style={styles.fileWaiting}>
                {DOCUMENT_TEXTS[slot.type].fileLabels[index]}: bekleniyor
              </Text>
            ),
          )
        )}
      </View>
      <Text style={styles.frameHint}>Belgeyi çerçeveye sığdır, ışık yansımasın</Text>
    </View>
  );
}

function DateField({ slot, draft, error, onChange }: { slot: DocumentSlot; draft: Draft; error: string | null; onChange: (update: DraftUpdate) => void }) {
  return (
    <View style={styles.dateRow}>
      <View style={styles.flex}>
        <Text style={styles.dateLabel}>Geçerlilik tarihi</Text>
        <TextInput
          accessibilityLabel={`${DOCUMENT_TEXTS[slot.type].title} geçerlilik tarihi`}
          value={draft.noExpiry ? '' : draft.date}
          onChangeText={(text) => {
            const masked = maskDate(text);
            onChange((current) => draftActions.setDate(current, masked));
            if (masked.length === 10) setTimeout(Keyboard.dismiss, 0);
          }}
          onBlur={() => onChange(draftActions.finishDate)}
          editable={!draft.noExpiry}
          keyboardType="number-pad"
          placeholder={draft.noExpiry ? 'Süresiz' : 'GG.AA.YYYY'}
          placeholderTextColor={colors.inkMuted}
          maxLength={10}
          style={[styles.dateInput, error ? styles.dateInputError : null]}
        />
        {error ? <Text style={styles.dateError}>{error}</Text> : null}
      </View>
      {slot.validityRequired ? null : (
        <Tappable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: draft.noExpiry }}
          onPress={() => onChange(draftActions.toggleNoExpiry)}
          style={[styles.noExpiry, draft.noExpiry && styles.noExpiryOn]}>
          <Text style={[styles.noExpiryText, draft.noExpiry && styles.noExpiryTextOn]}>Süresiz</Text>
        </Tappable>
      )}
    </View>
  );
}

function Steps({ step, asksDate }: { step: 1 | 2 | 3; asksDate: boolean }) {
  const steps = asksDate ? ['Fotoğraf', 'Tarih', 'Gönder'] : ['Fotoğraf', 'Gönder'];
  const current = asksDate ? step : step === 1 ? 1 : 2;
  return (
    <View style={styles.steps} accessible accessibilityLabel={`Adım ${current} / ${steps.length}: ${steps[current - 1]}`}>
      {steps.map((label, i) => (
        <View key={label} style={styles.inline}>
          {i > 0 ? <Text style={styles.stepArrow}>›</Text> : null}
          <View style={[styles.step, i + 1 === current && styles.stepOn, i + 1 < current && styles.stepDone]}>
            <Text style={[styles.stepText, i + 1 === current && styles.stepTextOn]}>
              {i + 1} {label}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

/** Diğer belgeler: solda adı ve geçerliliği, sağ koçanda durumu (onaylı yeşil, yüklenecekse koyu "Yükle"). */
function DocumentTicket({ slot, onUpload }: { slot: DocumentSlot; onUpload?: () => void }) {
  const short = DOCUMENT_SHORT[slot.type];
  const state = slotState(slot);
  const kicker = slot.required ? short.kicker : `${short.kicker} · İSTEĞE BAĞLI`;
  return (
    <View testID={`document-${slot.type}`} style={styles.ticket}>
      <View style={styles.ticketMain}>
        <Text style={styles.kicker}>{kicker}</Text>
        <Text style={styles.ticketTitle}>{short.name}</Text>
        <TicketMeta slot={slot} state={state} />
        <FileLinks slot={slot} />
      </View>
      <Stub state={state} onUpload={onUpload} name={short.name} />
    </View>
  );
}

/** Biletin alt satırı: kalan süre çubuğu, inceleme, süresi dolma, ret gerekçesi ya da ne yükleneceği. */
function TicketMeta({ slot, state }: { slot: DocumentSlot; state: SlotState }) {
  const current = slot.current;
  if (!current) return <Text style={styles.ticketMeta}>{DOCUMENT_SHORT[slot.type].hint}</Text>;
  const until = current.validUntil;
  switch (state) {
    case 'approved':
      return until ? (
        <>
          <View style={styles.bar}>
            <View style={[styles.barFill, { width: `${Math.round(remainingFraction(until) * 100)}%` }]} />
          </View>
          <Text style={styles.ticketMeta}>
            {remainingText(until)} · {fromIsoDate(until)}
          </Text>
        </>
      ) : (
        <Text style={styles.ticketMeta}>Süresiz · onaylı</Text>
      );
    case 'pending':
      return <Text style={styles.ticketMeta}>İnceleniyor · yüklendi {formatDay(current.uploadedAt)}</Text>;
    case 'expired':
      return <Text style={[styles.ticketMeta, styles.danger]}>Süresi doldu · {until ? fromIsoDate(until) : ''}</Text>;
    case 'rejected':
      return current.rejectionReason ? <Text style={[styles.ticketMeta, styles.danger]}>Gerekçe: {current.rejectionReason}</Text> : null;
    default:
      return null;
  }
}

function Stub({ state, onUpload, name }: { state: SlotState; onUpload?: () => void; name: string }) {
  if (state === 'approved') {
    return (
      <View style={[styles.stub, styles.stubOk]}>
        <Notches />
        <CheckIcon size={22} color={colors.surface} />
        <Text style={styles.stubTextLight}>ONAYLI</Text>
      </View>
    );
  }
  if (state === 'pending' || !onUpload) {
    return (
      <View style={[styles.stub, styles.stubWait]}>
        <Notches />
        <ClockIcon size={20} color={colors.link} />
        <Text style={styles.stubTextWait}>{state === 'pending' ? 'İNCELENİYOR' : 'KİLİTLİ'}</Text>
      </View>
    );
  }
  return (
    <Tappable accessibilityRole="button" accessibilityLabel={`${name} yükle`} onPress={onUpload} style={[styles.stub, styles.stubDark]}>
      <Notches />
      <Text style={styles.upArrow}>↑</Text>
      <Text style={styles.stubTextLight}>YÜKLE</Text>
    </Tappable>
  );
}

function Notches() {
  return (
    <>
      <View style={[styles.notch, styles.notchTop]} />
      <View style={[styles.notch, styles.notchBottom]} />
    </>
  );
}

const NOTCH = 18;
const CORNER = 34;

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  flex: { flex: 1 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  focus: { gap: 14 },
  focusHead: { gap: 4 },
  redDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.danger },
  greenDot: { backgroundColor: '#5BD08A' },
  focusTitle: { flexShrink: 1, fontSize: 20, fontWeight: '800', color: colors.inkText },
  frame: { height: 210, borderRadius: radius.sheet - 4, backgroundColor: '#1E2025', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 40, paddingBottom: 24 },
  corner: { position: 'absolute', width: CORNER, height: CORNER, borderColor: colors.accent },
  cornerTL: { top: 22, left: 40, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 10 },
  cornerTR: { top: 22, right: 40, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 10 },
  cornerBL: { bottom: 40, left: 40, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 10 },
  cornerBR: { bottom: 40, right: 40, borderBottomWidth: 4, borderRightWidth: 4, borderBottomRightRadius: 10 },
  paper: { alignSelf: 'stretch', marginHorizontal: 14, marginTop: 8, minHeight: 104, borderRadius: 12, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.inkMuted, padding: 16, gap: 10, justifyContent: 'center' },
  line: { height: 8, width: '70%', borderRadius: 4, backgroundColor: colors.inkRaised },
  lineShort: { width: '50%' },
  lineMid: { width: '35%' },
  fileChip: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  fileChipTitle: { fontSize: 14, fontWeight: '700', color: colors.inkText },
  fileChipName: { fontSize: 12, color: colors.inkMuted },
  fileWaiting: { fontSize: 13, color: colors.inkMuted },
  remove: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  frameHint: { position: 'absolute', bottom: 12, fontSize: 13, color: colors.inkMuted },
  pickRow: { flexDirection: 'row', gap: 10 },
  pick: { flex: 1, minHeight: 56, borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  pickPrimary: { backgroundColor: colors.accent },
  pickPrimaryText: { fontSize: 17, fontWeight: '800', color: colors.accentText },
  pickDark: { backgroundColor: colors.inkRaised },
  pickDarkText: { fontSize: 17, fontWeight: '700', color: colors.inkText },
  pageHint: { fontSize: 13, color: colors.inkMuted },
  dateRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  dateLabel: { marginBottom: 6, fontSize: 13, fontWeight: '700', color: colors.inkMuted },
  dateInput: { minHeight: 48, paddingHorizontal: 14, borderRadius: radius.md, backgroundColor: colors.inkRaised, color: colors.inkText, fontSize: 17 },
  dateInputError: { borderWidth: 1.5, borderColor: colors.danger },
  dateError: { marginTop: 4, fontSize: 13, color: '#FF8A80' },
  noExpiry: { minHeight: 48, paddingHorizontal: 14, borderRadius: radius.md, borderWidth: 1, borderColor: colors.inkRaised, justifyContent: 'center' },
  noExpiryOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  noExpiryText: { fontSize: 15, fontWeight: '700', color: colors.inkText },
  noExpiryTextOn: { color: colors.accentText },
  steps: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  step: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: colors.inkRaised },
  stepOn: { backgroundColor: colors.accent },
  stepDone: { backgroundColor: 'rgba(91,208,138,0.25)' },
  stepText: { fontSize: 14, fontWeight: '700', color: colors.inkMuted },
  stepTextOn: { color: colors.accentText },
  stepArrow: { fontSize: 14, color: colors.inkMuted },
  sent: { marginBottom: 16, flexDirection: 'row', alignItems: 'flex-start', gap: 8, padding: 12, borderRadius: radius.md, backgroundColor: colors.successSoft },
  sentText: { flex: 1, fontSize: 14, lineHeight: 20, color: colors.text },
  section: { marginBottom: 12, fontSize: 13, fontWeight: '800', letterSpacing: 1.2, color: colors.textMuted },
  cards: { gap: 14 },
  ticket: { flexDirection: 'row', borderRadius: radius.sheet - 4, overflow: 'hidden', backgroundColor: colors.surface, ...shadow },
  ticketMain: { flex: 1, padding: 18, gap: 6 },
  kicker: { fontSize: 13, fontWeight: '800', letterSpacing: 1.2, color: colors.textMuted },
  ticketTitle: { fontSize: 24, fontWeight: '800', letterSpacing: -0.5, color: colors.text },
  ticketMeta: { fontSize: 14, lineHeight: 19, color: colors.textMuted },
  danger: { color: colors.dangerText },
  bar: { marginTop: 4, height: 8, borderRadius: 4, backgroundColor: colors.border, overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 4, backgroundColor: colors.success },
  stub: { width: 112, minHeight: 96, alignItems: 'center', justifyContent: 'center', gap: 6, borderLeftWidth: 2, borderStyle: 'dashed' },
  stubOk: { backgroundColor: colors.success, borderLeftColor: 'rgba(255,255,255,0.35)' },
  stubWait: { backgroundColor: colors.accentSoft, borderLeftColor: colors.border },
  stubDark: { backgroundColor: colors.ink, borderLeftColor: colors.inkRaised },
  stubTextLight: { fontSize: 14, fontWeight: '800', letterSpacing: 1.2, color: colors.surface },
  stubTextWait: { fontSize: 12, fontWeight: '800', letterSpacing: 1, color: colors.link },
  upArrow: { fontSize: 22, fontWeight: '800', color: colors.surface },
  notch: { position: 'absolute', left: -NOTCH / 2 - 1, width: NOTCH, height: NOTCH, borderRadius: NOTCH / 2, backgroundColor: colors.background },
  notchTop: { top: -NOTCH / 2 },
  notchBottom: { bottom: -NOTCH / 2 },
  note: { marginTop: 18, flexDirection: 'row', gap: 10, paddingHorizontal: 4 },
  noteText: { flex: 1, fontSize: 14, lineHeight: 20, color: colors.textSecondary },
});
