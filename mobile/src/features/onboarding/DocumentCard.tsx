import { useState, type ReactNode } from 'react';
import { Alert, Keyboard, Platform, StyleSheet, View } from 'react-native';

import { Text, TextInput } from '@/ui/Text';
import { ErrorNote, Pill, SecondaryButton } from '@/ui/components';
import { CameraIcon, CheckIcon, CloseIcon, FileIcon, FolderIcon } from '@/ui/icons';
import { colors, radius } from '@/ui/theme';

import type { DocumentSlot, PickedFile } from './api';
import { formatDay, fromIsoDate, isNotPast, maskDate } from './dates';
import { openDocumentFile } from './documentFile';
import { DOCUMENT_TEXTS } from './documentTexts';
import { draftActions, evaluateDraft, type Draft, type DraftState, type DraftUpdate } from './draftModel';
import { PickError, pickFile, pickPhoto, takePhoto } from './filePicker';
import { Tappable } from '@/ui/Tappable';

type Props = {
  slot: DocumentSlot;
  draft: Draft;
  /**
   * Taslağı günceller. Değişiklik bir fonksiyon olarak verilir ve her zaman en güncel taslağa uygulanır;
   * aynı anda gelen iki olay (yazma + kutudan çıkma) birbirinin değişikliğini silmez.
   */
  onDraftChange: (update: DraftUpdate) => void;
  canEdit: boolean;
  /** Gönderim sırasında bu belgenin yüklenmesi başarısız olduysa sunucunun mesajı. */
  uploadError?: string | null;
  /** Kartın altına eklenecek düğme (Belgelerim ekranında belge tek tek gönderilir). */
  action?: ReactNode;
};

/**
 * Tasarımdaki belge kartı. Yüklenmiş belge özetle görünür; yüklenmemiş belge için tarih ve dosyalar seçilir.
 * Seçilenler "Onaya gönder"e basınca yüklenir; kart bunu "Hazır" etiketiyle gösterir.
 */
export function DocumentCard({ slot, draft, onDraftChange, canEdit, uploadError, action }: Props) {
  const state = evaluateDraft(slot, draft);
  const { uploaded, editing } = cardMode(slot, draft, canEdit);

  return (
    <View testID={`document-${slot.type}`} style={[styles.card, borderFor(uploaded && !editing && !isExpired(slot), state.ready && editing)]}>
      <CardHeader slot={slot} draftReady={editing && state.ready} canEdit={canEdit} />
      <RejectionReason slot={slot} />
      <CardBody slot={slot} draft={draft} state={state} editing={editing} canEdit={canEdit} onChange={onDraftChange} />
      {uploadError ? <ErrorNote>{uploadError}</ErrorNote> : null}
      {action}
    </View>
  );
}

/** Yüklenmiş belge özetle görünür; yüklenmemiş, reddedilmiş veya "Değiştir"e basılmış belge düzenlenir. */
function cardMode(slot: DocumentSlot, draft: Draft, canEdit: boolean) {
  const uploaded = slot.current !== null && slot.current.status !== 'rejected';
  return { uploaded, editing: canEdit && (!uploaded || draft.changing) };
}

type BodyProps = {
  slot: DocumentSlot;
  draft: Draft;
  state: DraftState;
  editing: boolean;
  canEdit: boolean;
  onChange: (update: DraftUpdate) => void;
};

function CardBody({ slot, draft, state, editing, canEdit, onChange }: BodyProps) {
  if (editing) return <DraftEditor slot={slot} draft={draft} state={state} onChange={onChange} />;
  if (!slot.current) return null;
  return (
    <UploadedSummary
      slot={slot}
      // Onaylı belge yalnızca sunucu izin veriyorsa (süresi dolmuşsa) değiştirilebilir.
      canChange={canEdit && (slot.current.status !== 'approved' || slot.canUpload)}
      onChange={() => onChange(() => draftActions.startChange(slot))}
    />
  );
}

function borderFor(done: boolean, ready: boolean) {
  if (done) return styles.cardDone;
  return ready ? styles.cardReady : null;
}

/**
 * Kartın durum etiketi. Bekleyen belge iki anlama gelir: başvuru düzenlenirken "Yüklendi" (henüz gönderilmedi),
 * düzenlenemiyorsa yöneticinin önünde: "İnceleniyor". Onaylıdan ayrılsın diye yeşil değil mavi gösterilir.
 */
export function tagFor(slot: DocumentSlot, draftReady: boolean, canEdit: boolean) {
  if (draftReady) return { label: 'Hazır', color: colors.info, background: colors.shipperSoft };
  switch (slot.current?.status) {
    case 'approved':
      return isExpired(slot)
        ? { label: 'Süresi doldu', color: colors.dangerText, background: colors.dangerSoft }
        : { label: 'Onaylandı', color: colors.success, background: colors.successSoft };
    case 'rejected':
      return { label: 'Reddedildi', color: colors.dangerText, background: colors.dangerSoft };
    case 'pending':
      return canEdit
        ? { label: 'Yüklendi', color: colors.link, background: colors.accentSoft }
        : { label: 'İnceleniyor', color: colors.link, background: colors.accentSoft };
    default:
      return slot.required
        ? { label: 'Zorunlu', color: colors.link, background: colors.accentSoft }
        : { label: 'İsteğe bağlı', color: colors.textSecondary, background: colors.surfaceRaised };
  }
}

function isExpired(slot: DocumentSlot): boolean {
  const validUntil = slot.current?.validUntil;
  return validUntil != null && !isNotPast(validUntil);
}

function CardHeader({ slot, draftReady, canEdit }: { slot: DocumentSlot; draftReady: boolean; canEdit: boolean }) {
  const texts = DOCUMENT_TEXTS[slot.type];
  const done = slot.current !== null && slot.current.status !== 'rejected' && !isExpired(slot);
  return (
    <View style={styles.header}>
      <View style={[styles.iconBox, done && styles.iconBoxDone]}>
        {done ? <CheckIcon size={20} color={colors.success} /> : <FileIcon size={20} color={colors.textSecondary} />}
      </View>
      <View style={styles.headerText}>
        <Text style={styles.title}>{texts.title}</Text>
        <Text style={styles.subtitle}>{texts.subtitle}</Text>
      </View>
      <Pill {...tagFor(slot, draftReady, canEdit)} />
    </View>
  );
}

/** Reddedilen belgenin gerekçesi ve yeniden yüklemeden önce neyin reddedildiğini görmek için dosyaları. */
function RejectionReason({ slot }: { slot: DocumentSlot }) {
  if (slot.current?.status !== 'rejected') return null;
  const reason = slot.current.rejectionReason;
  return (
    <View style={styles.rejected}>
      {reason ? <Text style={styles.reason}>Gerekçe: {reason}</Text> : null}
      <FileLinks slot={slot} />
    </View>
  );
}

/** "Yüklendi 25.10.2026 · Onaylandı 27.10.2026" */
export function historyText(slot: DocumentSlot): string {
  const current = slot.current!;
  const parts = [`Yüklendi ${formatDay(current.uploadedAt)}`];
  if (current.reviewedAt && current.status !== 'pending') {
    parts.push(`${current.status === 'approved' ? 'Onaylandı' : 'Reddedildi'} ${formatDay(current.reviewedAt)}`);
  }
  return parts.join(' · ');
}

function UploadedSummary({ slot, canChange, onChange }: { slot: DocumentSlot; canChange: boolean; onChange: () => void }) {
  const current = slot.current!;
  const validity = current.validUntil ? fromIsoDate(current.validUntil) : 'Süresiz';
  return (
    <View style={styles.summary}>
      <View style={styles.summaryRow}>
        <View style={styles.summaryText}>
          <Text style={styles.summaryTitle}>{current.fileCount === 1 ? '1 dosya' : `${current.fileCount} dosya`}</Text>
          {slot.asksValidity ? <Text style={styles.summaryMeta}>Geçerlilik: {validity}</Text> : null}
          <Text style={styles.summaryMeta}>{historyText(slot)}</Text>
        </View>
        {canChange ? (
          <Tappable feedback="fade" accessibilityRole="button" onPress={onChange} style={styles.change} hitSlop={6}>
            <Text style={styles.changeText}>Değiştir</Text>
          </Tappable>
        ) : null}
      </View>
      <FileLinks slot={slot} />
    </View>
  );
}

/**
 * Yüklenmiş belgenin dosyalarını açan bağlantılar: tek dosyada "Belgeyi aç", iki dosyada "Ön yüz" / "Arka yüz".
 * Dosya açılırken bağlantı "Açılıyor…" olur; hata kartın içinde gösterilir.
 */
export function FileLinks({ slot }: { slot: DocumentSlot }) {
  const [opening, setOpening] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const current = slot.current;
  if (!current || current.fileCount === 0) return null;

  const texts = DOCUMENT_TEXTS[slot.type];
  const indexes = Array.from({ length: current.fileCount }, (_, index) => index);
  const open = async (index: number) => {
    setError(null);
    setOpening(index);
    try {
      await openDocumentFile(current.id, index);
    } catch (failure) {
      setError(failure instanceof Error && failure.message ? failure.message : 'Belge açılamadı. Tekrar dene.');
    } finally {
      setOpening(null);
    }
  };

  return (
    <View style={styles.files}>
      <View style={styles.fileRow}>
        <Text style={styles.filesLabel}>Görüntüle:</Text>
        {indexes.map((index) => {
          const label = current.fileCount === 1 ? 'Belgeyi aç' : texts.fileLabels[index];
          return (
            <Tappable
              feedback="fade"
              key={index}
              accessibilityRole="button"
              accessibilityLabel={`${texts.title}: ${current.fileCount === 1 ? 'belgeyi aç' : `${label.toLocaleLowerCase('tr-TR')} aç`}`}
              accessibilityState={{ busy: opening === index, disabled: opening !== null }}
              disabled={opening !== null}
              onPress={() => void open(index)}
              hitSlop={12}
              style={styles.fileLink}>
              <Text style={styles.link}>{opening === index ? 'Açılıyor…' : label}</Text>
            </Tappable>
          );
        })}
      </View>
      {error ? <ErrorNote>{error}</ErrorNote> : null}
    </View>
  );
}


type EditorProps = { slot: DocumentSlot; draft: Draft; state: DraftState; onChange: (update: DraftUpdate) => void };

function DraftEditor({ slot, draft, state, onChange }: EditorProps) {
  const [pickError, setPickError] = useState<string | null>(null);

  const pick = async (index: number, source: () => Promise<PickedFile | null>) => {
    setPickError(null);
    try {
      const file = await source();
      if (file) onChange((current) => draftActions.setFile(current, index, file));
    } catch (error) {
      setPickError(error instanceof PickError ? error.message : 'Dosya açılamadı. Başka bir dosya dene.');
    }
  };

  return (
    <View style={styles.editor}>
      {slot.asksValidity ? <ValidityField slot={slot} draft={draft} state={state} onChange={onChange} /> : null}
      {draft.files.map((file, index) => (
        <FileSlot
          key={index}
          label={DOCUMENT_TEXTS[slot.type].fileLabels[index]}
          showLabel={draft.files.length > 1}
          optional={index >= slot.minFiles}
          file={file}
          onCamera={() => void pick(index, takePhoto)}
          onFiles={() => chooseFileSource((source) => void pick(index, source))}
          onRemove={() => onChange((current) => draftActions.removeFile(current, slot, index))}
        />
      ))}
      {state.canAddPage ? (
        <Tappable feedback="fade" accessibilityRole="button" onPress={() => onChange(draftActions.addPage)} hitSlop={12}>
          <Text style={styles.link}>+ İkinci sayfa ekle</Text>
        </Tappable>
      ) : null}
      {pickError ? <ErrorNote>{pickError}</ErrorNote> : null}
      <EditorFooter slot={slot} draft={draft} state={state} onChange={onChange} />
    </View>
  );
}

/** Kartın altı: ne eksik; vazgeç / temizle. */
function EditorFooter({ slot, draft, state, onChange }: EditorProps) {
  const status = footerStatus(slot, state);
  const actionLabel = draft.changing ? 'Vazgeç' : state.empty ? null : 'Temizle';

  if (!status && !actionLabel) return null;
  return (
    <View style={styles.footer}>
      {status ? <Text style={styles.status}>{status}</Text> : <View />}
      {actionLabel ? (
        <Tappable feedback="fade" accessibilityRole="button" onPress={() => onChange(() => draftActions.clear(slot))} hitSlop={12}>
          <Text style={styles.link}>{actionLabel}</Text>
        </Tappable>
      ) : null}
    </View>
  );
}

function footerStatus(slot: DocumentSlot, state: DraftState): string | null {
  // Hazır belgeyi başlıktaki "Hazır" etiketi anlatır; boş bırakılmış isteğe bağlı belge için de uyarı yok.
  if (state.ready || (state.empty && !slot.required)) return null;
  return state.todo;
}

/** "Dosya seç": iOS'ta fotoğraflar Galeri'de, PDF'ler Dosyalar'da durduğu için kaynak sorulur. */
export function chooseFileSource(onChoose: (source: () => Promise<PickedFile | null>) => void) {
  // Web'de Alert menüsü açılmaz (react-native-web'de Alert.alert boştur); tarayıcının dosya penceresi PDF'yi
  // ve görseli birlikte gösterdiği için doğrudan o açılır (H18).
  if (Platform.OS === 'web') {
    onChoose(pickFile);
    return;
  }
  Alert.alert('Dosya seç', undefined, [
    { text: 'Galeriden fotoğraf', onPress: () => onChoose(pickPhoto) },
    { text: 'Dosyalardan (PDF veya görsel)', onPress: () => onChoose(pickFile) },
    { text: 'Vazgeç', style: 'cancel' },
  ]);
}

function ValidityField({ slot, draft, state, onChange }: EditorProps) {
  return (
    <View>
      <Text style={styles.fieldLabel}>Geçerlilik tarihi</Text>
      <View style={styles.row}>
        <View style={styles.dateBox}>
          <TextInput
            accessibilityLabel={`${DOCUMENT_TEXTS[slot.type].title} geçerlilik tarihi`}
            value={draft.noExpiry ? '' : draft.date}
            onChangeText={(text) => {
              const masked = maskDate(text);
              onChange((current) => draftActions.setDate(current, masked));
              // Tarih tamamlanınca klavye kapanır (sayı klavyesinde "Bitti" yok). Kapanma, yazılan son rakam
              // ekrana işlendikten sonra yapılır; aynı anda yapılırsa son rakam kaybolabiliyor.
              if (masked.length === 10) setTimeout(Keyboard.dismiss, 0);
            }}
            onBlur={() => onChange(draftActions.finishDate)}
            editable={!draft.noExpiry}
            keyboardType="number-pad"
            placeholder={draft.noExpiry ? 'Süresiz' : 'GG.AA.YYYY'}
            placeholderTextColor={colors.disabledStrong}
            maxLength={10}
            style={[styles.dateInput, state.dateError ? styles.dateInputError : null, draft.noExpiry && styles.dateInputOff]}
          />
        </View>
        {slot.validityRequired ? null : (
          <Tappable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: draft.noExpiry }}
            onPress={() => onChange(draftActions.toggleNoExpiry)}
            style={[styles.chip, draft.noExpiry && styles.chipOn]}>
            <Text style={[styles.chipText, draft.noExpiry && styles.chipTextOn]}>Süresiz</Text>
          </Tappable>
        )}
      </View>
      {state.dateError ? <Text style={styles.dateError}>{state.dateError}</Text> : null}
    </View>
  );
}

type FileSlotProps = {
  label: string;
  showLabel: boolean;
  /** Sonradan eklenmiş isteğe bağlı sayfa: boşken de kaldırılabilir. */
  optional: boolean;
  file: PickedFile | null;
  onCamera: () => void;
  onFiles: () => void;
  onRemove: () => void;
};

function FileSlot({ label, showLabel, optional, file, onCamera, onFiles, onRemove }: FileSlotProps) {
  if (file) {
    return (
      <View style={styles.picked}>
        <CheckIcon size={18} color={colors.success} />
        <Text style={styles.pickedText} numberOfLines={1}>
          {showLabel ? `${label} · ` : ''}
          {file.mimeType === 'application/pdf' ? file.name : 'Fotoğraf seçildi'}
        </Text>
        <Tappable feedback="fade" accessibilityRole="button" accessibilityLabel={`${label} dosyasını kaldır`} onPress={onRemove} hitSlop={13}>
          <CloseIcon size={18} color={colors.textMuted} />
        </Tappable>
      </View>
    );
  }

  return (
    <View>
      {showLabel ? (
        <View style={styles.slotHeader}>
          <Text style={styles.fieldLabel}>{label}</Text>
          {optional ? (
            <Tappable feedback="fade" accessibilityRole="button" accessibilityLabel={`${label} sayfasını kaldır`} onPress={onRemove} hitSlop={12}>
              <Text style={styles.link}>Kaldır</Text>
            </Tappable>
          ) : null}
        </View>
      ) : null}
      <View style={styles.row}>
        <SecondaryButton label="Fotoğraf çek" icon={<CameraIcon size={18} color={colors.text} />} onPress={onCamera} />
        <SecondaryButton label="Dosya seç" icon={<FolderIcon size={18} color={colors.text} />} onPress={onFiles} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 14,
    gap: 10,
    borderRadius: radius.card,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  cardDone: { borderColor: colors.successBorder },
  cardReady: { borderColor: 'rgba(47,111,176,0.45)' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBoxDone: { backgroundColor: colors.successSoft },
  headerText: { flex: 1, gap: 1 },
  title: { fontSize: 16, fontWeight: '600', color: colors.text },
  subtitle: { fontSize: 13, color: colors.textMuted },
  reason: { fontSize: 13, lineHeight: 18, color: colors.dangerText },
  rejected: { gap: 4 },
  summary: {
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceRaised,
  },
  summaryRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  summaryText: { flex: 1, gap: 1 },
  files: { gap: 6 },
  fileRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 16, rowGap: 4 },
  filesLabel: { fontSize: 13, color: colors.textSecondary },
  fileLink: { minHeight: 32, justifyContent: 'center' },
  summaryTitle: { fontSize: 14, fontWeight: '600', color: colors.text },
  summaryMeta: { fontSize: 13, color: colors.textSecondary },
  change: { height: 44, justifyContent: 'center', paddingHorizontal: 4 },
  changeText: { fontSize: 14, fontWeight: '600', color: colors.link },
  editor: { gap: 10 },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  status: { flex: 1, fontSize: 13, lineHeight: 18, color: colors.textMuted },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  slotHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  fieldLabel: { marginBottom: 6, fontSize: 13, fontWeight: '600', color: colors.textSecondary },
  dateBox: { flex: 1, minWidth: 0 },
  dateInput: {
    width: '100%',
    height: 44,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.inputBorder,
    backgroundColor: colors.surfaceRaised,
    color: colors.text,
    fontSize: 16,
    paddingHorizontal: 12,
    letterSpacing: 1,
  },
  dateInputError: { borderColor: colors.danger },
  dateInputOff: { opacity: 0.5 },
  dateError: { marginTop: 6, fontSize: 13, color: colors.dangerText },
  chip: {
    flexShrink: 0,
    height: 44,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    justifyContent: 'center',
  },
  chipOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  chipText: { fontSize: 14, fontWeight: '600', color: colors.textSecondary },
  chipTextOn: { color: colors.link },
  picked: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 44,
    paddingHorizontal: 12,
    borderRadius: radius.md,
    backgroundColor: colors.successSoft,
  },
  pickedText: { flex: 1, fontSize: 14, fontWeight: '600', color: colors.text },
  link: { fontSize: 14, fontWeight: '600', color: colors.link },
});
