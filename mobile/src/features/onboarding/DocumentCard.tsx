import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import {
  Alert,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { ApiError } from "@/api/client";
import { ErrorNote, Pill, SecondaryButton } from "@/ui/components";
import {
  CameraIcon,
  CheckIcon,
  CloseIcon,
  FileIcon,
  FolderIcon,
} from "@/ui/icons";
import { colors, radius } from "@/ui/theme";

import { onboardingApi, type DocumentSlot, type PickedFile } from "./api";
import { fromIsoDate, maskDate } from "./dates";
import { DOCUMENT_TEXTS } from "./documentTexts";
import { PickError, pickFile, pickPhoto, takePhoto } from "./filePicker";
import { useDocumentDraft } from "./useDocumentDraft";

type Props = { slot: DocumentSlot; canEdit: boolean; onUploaded: () => void };

/** Tasarımdaki belge kartı: başlık ve durum etiketi; yüklüyse özet, değilse dosya ve tarih seçimi. */
export function DocumentCard({ slot, canEdit, onUploaded }: Props) {
  const current = slot.current;
  const uploaded = current !== null && current.status !== "rejected";
  // Yüklenmemiş veya reddedilmiş belge her zaman düzenlenir; yüklenmiş belge yalnızca "Değiştir" ile.
  // Durum türetilir: veri sonradan yenilense de (ör. önbellekteki eski hâl) kart doğru moda geçer.
  const [changeRequested, setChangeRequested] = useState(false);
  const editing = !uploaded || changeRequested;

  return (
    <View
      testID={`document-${slot.type}`}
      style={[styles.card, uploaded && !editing && styles.cardDone]}
    >
      <CardHeader slot={slot} />
      <RejectionReason slot={slot} />
      <CardBody
        slot={slot}
        canEdit={canEdit}
        editing={editing}
        onEdit={setChangeRequested}
        onUploaded={() => {
          setChangeRequested(false);
          onUploaded();
        }}
      />
    </View>
  );
}

type BodyProps = {
  slot: DocumentSlot;
  canEdit: boolean;
  editing: boolean;
  onEdit: (editing: boolean) => void;
  onUploaded: () => void;
};

function CardBody({ slot, canEdit, editing, onEdit, onUploaded }: BodyProps) {
  const current = slot.current;
  const uploaded = current !== null && current.status !== "rejected";
  if (editing && canEdit) {
    return (
      <DraftEditor
        slot={slot}
        onCancel={uploaded ? () => onEdit(false) : undefined}
        onUploaded={onUploaded}
      />
    );
  }
  if (!current) return null;
  return (
    <UploadedSummary
      slot={slot}
      canChange={canEdit && current.status !== "approved"}
      onChange={() => onEdit(true)}
    />
  );
}

function RejectionReason({ slot }: { slot: DocumentSlot }) {
  const reason =
    slot.current?.status === "rejected" ? slot.current.rejectionReason : null;
  return reason ? <Text style={styles.reason}>Gerekçe: {reason}</Text> : null;
}

function tagFor(slot: DocumentSlot) {
  switch (slot.current?.status) {
    case "approved":
      return {
        label: "Onaylandı",
        color: colors.success,
        background: colors.successSoft,
      };
    case "rejected":
      return {
        label: "Reddedildi",
        color: colors.dangerText,
        background: colors.dangerSoft,
      };
    case "pending":
      return {
        label: "Yüklendi",
        color: colors.success,
        background: colors.successSoft,
      };
    default:
      return slot.required
        ? {
            label: "Zorunlu",
            color: colors.link,
            background: colors.accentSoft,
          }
        : {
            label: "İsteğe bağlı",
            color: colors.textSecondary,
            background: colors.surfaceRaised,
          };
  }
}

function CardHeader({ slot }: { slot: DocumentSlot }) {
  const texts = DOCUMENT_TEXTS[slot.type];
  const done = slot.current !== null && slot.current.status !== "rejected";
  return (
    <View style={styles.header}>
      <View style={[styles.iconBox, done && styles.iconBoxDone]}>
        {done ? (
          <CheckIcon size={20} color={colors.success} />
        ) : (
          <FileIcon size={20} color={colors.textSecondary} />
        )}
      </View>
      <View style={styles.headerText}>
        <Text style={styles.title}>{texts.title}</Text>
        <Text style={styles.subtitle}>{texts.subtitle}</Text>
      </View>
      <Pill {...tagFor(slot)} />
    </View>
  );
}

function UploadedSummary({
  slot,
  canChange,
  onChange,
}: {
  slot: DocumentSlot;
  canChange: boolean;
  onChange: () => void;
}) {
  const current = slot.current!;
  const validity = current.validUntil
    ? fromIsoDate(current.validUntil)
    : "Süresiz";
  return (
    <View style={styles.summary}>
      <View style={styles.summaryText}>
        <Text style={styles.summaryTitle}>
          {current.fileCount === 1 ? "1 dosya" : `${current.fileCount} dosya`}
        </Text>
        {slot.asksValidity ? (
          <Text style={styles.summaryMeta}>Geçerlilik: {validity}</Text>
        ) : null}
      </View>
      {canChange ? (
        <Pressable
          accessibilityRole="button"
          onPress={onChange}
          style={styles.change}
          hitSlop={6}
        >
          <Text style={styles.changeText}>Değiştir</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

type EditorProps = {
  slot: DocumentSlot;
  onCancel?: () => void;
  onUploaded: () => void;
};

function DraftEditor({ slot, onCancel, onUploaded }: EditorProps) {
  const draft = useDocumentDraft(slot);
  const [pickError, setPickError] = useState<string | null>(null);
  const upload = useMutation({
    mutationFn: () =>
      onboardingApi.upload(slot.type, draft.validUntil, draft.pickedFiles),
    onSuccess: onUploaded,
  });

  const pick = async (
    index: number,
    source: () => Promise<PickedFile | null>,
  ) => {
    setPickError(null);
    try {
      const file = await source();
      if (file) draft.setFile(index, file);
    } catch (error) {
      setPickError(
        error instanceof PickError
          ? error.message
          : "Dosya açılamadı. Başka bir dosya dene.",
      );
    }
  };

  const uploadError =
    upload.error instanceof ApiError
      ? upload.error.message
      : upload.error
        ? "Yükleme başarısız oldu."
        : null;
  const error = pickError ?? uploadError;

  return (
    <View style={styles.editor}>
      {slot.asksValidity ? <ValidityField slot={slot} draft={draft} /> : null}
      {draft.files.map((file, index) => (
        <FileSlot
          key={index}
          label={DOCUMENT_TEXTS[slot.type].fileLabels[index]}
          showLabel={draft.files.length > 1}
          file={file}
          onCamera={() => void pick(index, takePhoto)}
          onFiles={() => chooseFileSource((source) => void pick(index, source))}
          onRemove={() => draft.removeFile(index)}
        />
      ))}
      {draft.canAddPage ? (
        <Pressable
          accessibilityRole="button"
          onPress={draft.addPage}
          hitSlop={6}
        >
          <Text style={styles.link}>+ İkinci sayfa ekle</Text>
        </Pressable>
      ) : null}
      {error ? <ErrorNote>{error}</ErrorNote> : null}
      <View style={styles.row}>
        {onCancel ? (
          <SecondaryButton label="Vazgeç" onPress={onCancel} />
        ) : null}
        <SecondaryButton
          label="Yükle"
          icon={<CheckIcon size={18} color={colors.text} />}
          disabled={!draft.ready}
          loading={upload.isPending}
          onPress={() => upload.mutate()}
        />
      </View>
    </View>
  );
}

/** "Dosya seç": iOS'ta fotoğraflar Galeri'de, PDF'ler Dosyalar'da durduğu için kaynak sorulur. */
function chooseFileSource(
  onChoose: (source: () => Promise<PickedFile | null>) => void,
) {
  Alert.alert("Dosya seç", undefined, [
    { text: "Galeriden fotoğraf", onPress: () => onChoose(pickPhoto) },
    {
      text: "Dosyalardan (PDF veya görsel)",
      onPress: () => onChoose(pickFile),
    },
    { text: "Vazgeç", style: "cancel" },
  ]);
}

type DraftState = ReturnType<typeof useDocumentDraft>;

function ValidityField({
  slot,
  draft,
}: {
  slot: DocumentSlot;
  draft: DraftState;
}) {
  return (
    <View>
      <Text style={styles.fieldLabel}>Geçerlilik tarihi</Text>
      <View style={styles.row}>
        <View style={styles.dateBox}>
          <TextInput
            accessibilityLabel={`${DOCUMENT_TEXTS[slot.type].title} geçerlilik tarihi`}
            value={draft.noExpiry ? "" : draft.date}
            onChangeText={(text) => draft.setDate(maskDate(text))}
            editable={!draft.noExpiry}
            keyboardType="number-pad"
            placeholder={draft.noExpiry ? "Süresiz" : "GG.AA.YYYY"}
            placeholderTextColor={colors.disabledStrong}
            maxLength={10}
            style={[
              styles.dateInput,
              draft.dateError ? styles.dateInputError : null,
              draft.noExpiry && styles.dateInputOff,
            ]}
          />
        </View>
        {slot.validityRequired ? null : (
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: draft.noExpiry }}
            onPress={draft.toggleNoExpiry}
            style={[styles.chip, draft.noExpiry && styles.chipOn]}
          >
            <Text
              style={[styles.chipText, draft.noExpiry && styles.chipTextOn]}
            >
              Süresiz
            </Text>
          </Pressable>
        )}
      </View>
      {draft.dateError ? (
        <Text style={styles.dateError}>{draft.dateError}</Text>
      ) : null}
    </View>
  );
}

type FileSlotProps = {
  label: string;
  showLabel: boolean;
  file: PickedFile | null;
  onCamera: () => void;
  onFiles: () => void;
  onRemove: () => void;
};

function FileSlot({
  label,
  showLabel,
  file,
  onCamera,
  onFiles,
  onRemove,
}: FileSlotProps) {
  if (file) {
    return (
      <View style={styles.picked}>
        <CheckIcon size={18} color={colors.success} />
        <Text style={styles.pickedText} numberOfLines={1}>
          {showLabel ? `${label} · ` : ""}
          {file.mimeType === "application/pdf" ? file.name : "Fotoğraf hazır"}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${label} dosyasını kaldır`}
          onPress={onRemove}
          hitSlop={8}
        >
          <CloseIcon size={18} color={colors.textMuted} />
        </Pressable>
      </View>
    );
  }

  return (
    <View>
      {showLabel ? <Text style={styles.fieldLabel}>{label}</Text> : null}
      <View style={styles.row}>
        <SecondaryButton
          label="Fotoğraf çek"
          icon={<CameraIcon size={18} color={colors.text} />}
          onPress={onCamera}
        />
        <SecondaryButton
          label="Dosya seç"
          icon={<FolderIcon size={18} color={colors.text} />}
          onPress={onFiles}
        />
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
  header: { flexDirection: "row", alignItems: "center", gap: 10 },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.surfaceRaised,
    alignItems: "center",
    justifyContent: "center",
  },
  iconBoxDone: { backgroundColor: colors.successSoft },
  headerText: { flex: 1, gap: 1 },
  title: { fontSize: 16, fontWeight: "600", color: colors.text },
  subtitle: { fontSize: 13, color: colors.textMuted },
  reason: { fontSize: 13, lineHeight: 18, color: colors.dangerText },
  summary: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceRaised,
  },
  summaryText: { gap: 1 },
  summaryTitle: { fontSize: 14, fontWeight: "600", color: colors.text },
  summaryMeta: { fontSize: 13, color: colors.textSecondary },
  change: { height: 44, justifyContent: "center", paddingHorizontal: 4 },
  changeText: { fontSize: 14, fontWeight: "600", color: colors.link },
  editor: { gap: 10 },
  row: { flexDirection: "row", gap: 8, alignItems: "center" },
  fieldLabel: {
    marginBottom: 6,
    fontSize: 13,
    fontWeight: "600",
    color: colors.textSecondary,
  },
  dateBox: { flex: 1, minWidth: 0 },
  dateInput: {
    width: "100%",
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
    justifyContent: "center",
  },
  chipOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  chipText: { fontSize: 14, fontWeight: "600", color: colors.textSecondary },
  chipTextOn: { color: colors.link },
  picked: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    height: 44,
    paddingHorizontal: 12,
    borderRadius: radius.md,
    backgroundColor: colors.successSoft,
  },
  pickedText: { flex: 1, fontSize: 14, fontWeight: "600", color: colors.text },
  link: { fontSize: 14, fontWeight: "600", color: colors.link },
});
