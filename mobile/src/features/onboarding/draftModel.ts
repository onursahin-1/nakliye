import type { DocumentSlot, DocumentType, OnboardingView, PickedFile } from './api';
import { completeYear, isNotPast, toIsoDate } from './dates';

/**
 * Bir belgenin henüz gönderilmemiş taslağı: seçilen dosyalar ve geçerlilik tarihi.
 * Taslaklar belge ekranında tutulur ve "Onaya gönder"e basınca birlikte yüklenir;
 * kullanıcı her kart için ayrı bir "yükle" adımı düşünmek zorunda kalmaz.
 */
export type Draft = {
  files: (PickedFile | null)[];
  date: string;
  noExpiry: boolean;
  /** Tarih kutusundan çıkıldı mı (eksik tarih uyarısı bundan sonra gösterilir). */
  dateTouched: boolean;
  /** Yüklenmiş belge "Değiştir" ile yeniden düzenleniyor. */
  changing: boolean;
};

/** Taslağa uygulanacak değişiklik; her zaman en güncel taslak üzerinde çalışır. */
export type DraftUpdate = (draft: Draft) => Draft;

export function initialDraft(slot: DocumentSlot): Draft {
  return {
    files: Array.from({ length: slot.minFiles }, () => null),
    date: '',
    noExpiry: false,
    dateTouched: false,
    changing: false,
  };
}

export type DraftState = {
  /** Gönderilmeye hazır: zorunlu dosyalar seçili, tarih (istenmişse) geçerli. */
  ready: boolean;
  /** Hiçbir şey girilmemiş. */
  empty: boolean;
  dateError: string | null;
  /** Hazır değilse eksik olan, kullanıcıya kartta gösterilir. */
  todo: string | null;
  validUntil: string | null;
  pickedFiles: PickedFile[];
  canAddPage: boolean;
};

export function evaluateDraft(slot: DocumentSlot, draft: Draft): DraftState {
  const iso = toIsoDate(draft.date);
  const dateError = draft.noExpiry ? null : validateDate(draft.date, iso, draft.dateTouched);
  const dateOk = isDateOk(slot, draft, iso, dateError);
  const pickedFiles = draft.files.filter((file): file is PickedFile => file !== null);
  const filesOk = draft.files.slice(0, slot.minFiles).every((file) => file !== null);

  return {
    ready: filesOk && dateOk,
    empty: pickedFiles.length === 0 && draft.date === '' && !draft.noExpiry,
    dateError,
    todo: todoFor(slot, filesOk, dateOk),
    validUntil: slot.asksValidity && !draft.noExpiry ? iso : null,
    pickedFiles,
    canAddPage: draft.files.length < slot.maxFiles && pickedFiles.length === draft.files.length,
  };
}

function isDateOk(slot: DocumentSlot, draft: Draft, iso: string | null, dateError: string | null): boolean {
  if (!slot.asksValidity) return true;
  if (draft.noExpiry) return !slot.validityRequired;
  return iso !== null && dateError === null;
}

/** Taslak üzerinde yapılan değişiklikler (saf fonksiyonlar; test edilmesi kolay). */
export const draftActions = {
  setDate: (draft: Draft, date: string): Draft => ({ ...draft, date }),
  /** Kutudan çıkınca iki haneli yılı tamamlar: 11.12.32 → 11.12.2032. */
  finishDate: (draft: Draft): Draft => ({ ...draft, date: completeYear(draft.date), dateTouched: true }),
  toggleNoExpiry: (draft: Draft): Draft => ({ ...draft, noExpiry: !draft.noExpiry }),
  setFile: (draft: Draft, index: number, file: PickedFile): Draft => ({
    ...draft,
    files: draft.files.map((item, i) => (i === index ? file : item)),
  }),
  /** Zorunlu sayfa boşaltılır; isteğe bağlı (eklenmiş) sayfa tamamen kaldırılır. */
  removeFile: (draft: Draft, slot: DocumentSlot, index: number): Draft => ({
    ...draft,
    files:
      index >= slot.minFiles
        ? draft.files.filter((_, i) => i !== index)
        : draft.files.map((item, i) => (i === index ? null : item)),
  }),
  addPage: (draft: Draft): Draft => ({ ...draft, files: [...draft.files, null] }),
  startChange: (slot: DocumentSlot): Draft => ({ ...initialDraft(slot), changing: true }),
  clear: (slot: DocumentSlot): Draft => initialDraft(slot),
};

export type SubmissionPlan = {
  /** Gönderirken yüklenecek belgeler, ekrandaki sırayla. */
  uploads: { type: DocumentType; validUntil: string | null; files: PickedFile[] }[];
  /** Zorunlu olup ne yüklenmiş ne de hazır olan belgeler. */
  missing: DocumentType[];
  /** Başlanmış ama yarım kalmış isteğe bağlı belgeler (tamamlanmalı ya da temizlenmeli). */
  incomplete: DocumentType[];
};

/** Ekrandaki belgeler ve taslaklardan, "Onaya gönder"in ne yapacağını çıkarır. */
export function planSubmission(view: OnboardingView, drafts: Partial<Record<DocumentType, Draft>>): SubmissionPlan {
  const plan: SubmissionPlan = { uploads: [], missing: [], incomplete: [] };
  for (const slot of view.documents) {
    const draft = drafts[slot.type] ?? initialDraft(slot);
    const state = evaluateDraft(slot, draft);
    const uploaded = slot.current !== null && slot.current.status !== 'rejected';

    const needed = !uploaded && (slot.required || slot.current?.status === 'rejected');
    if (state.ready) plan.uploads.push({ type: slot.type, validUntil: state.validUntil, files: state.pickedFiles });
    // Zorunlu belge yarım kalmışsa "eksik" sayılır (temizlenemez, tamamlanmalı).
    else if (needed) plan.missing.push(slot.type);
    // İsteğe bağlı belgeye başlanıp yarım bırakılmışsa: tamamlanmalı ya da temizlenmeli.
    else if (!state.empty) plan.incomplete.push(slot.type);
  }
  return plan;
}

function todoFor(slot: DocumentSlot, filesOk: boolean, dateOk: boolean): string | null {
  if (!filesOk && !dateOk) {
    return slot.minFiles > 1 ? 'Geçerlilik tarihini yaz, ön ve arka yüzü ekle.' : 'Geçerlilik tarihini yaz ve belgeyi ekle.';
  }
  if (!dateOk) return slot.validityRequired ? 'Geçerlilik tarihini yaz.' : 'Geçerlilik tarihini yaz ya da "Süresiz"i seç.';
  if (!filesOk) return slot.minFiles > 1 ? 'Ön ve arka yüzün fotoğrafını ekle.' : 'Belgenin fotoğrafını ya da dosyasını ekle.';
  return null;
}

function validateDate(display: string, iso: string | null, touched: boolean): string | null {
  if (display.length === 0) return null;
  if (display.length < 10) return touched ? 'Tarihi GG.AA.YYYY biçiminde tamamla, ör. 12.08.2031.' : null;
  if (iso === null) return 'Tarih geçersiz. GG.AA.YYYY biçiminde yaz.';
  return isNotPast(iso) ? null : 'Belgenin süresi geçmiş; geçerli bir belge yükle.';
}
