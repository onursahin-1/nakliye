import { useState } from 'react';

import type { DocumentSlot, PickedFile } from './api';
import { completeYear, isNotPast, toIsoDate } from './dates';

/**
 * Bir belgenin yüklenmeden önceki taslağı: seçilen dosyalar ve geçerlilik tarihi.
 * Kurallar sunucudakiyle aynı (DocumentRules); burada kullanıcıya erken geri bildirim için.
 */
export function useDocumentDraft(slot: DocumentSlot) {
  const [files, setFiles] = useState<(PickedFile | null)[]>(() => Array.from({ length: slot.minFiles }, () => null));
  const [date, setDate] = useState('');
  const [noExpiry, setNoExpiry] = useState(false);
  const [dateTouched, setDateTouched] = useState(false);

  const iso = toIsoDate(date);
  const dateError = validateDate(date, iso, dateTouched);
  const dateOk = !slot.asksValidity || (noExpiry && !slot.validityRequired) || (iso !== null && dateError === null);
  const requiredFilesPicked = files.slice(0, slot.minFiles).every((file) => file !== null);

  return {
    files,
    date,
    noExpiry,
    dateError: noExpiry ? null : dateError,
    ready: requiredFilesPicked && dateOk,
    /** "Yükle" neden kapalı: kullanıcıya düğmenin altında gösterilir. */
    blockReason: blockReason(slot, requiredFilesPicked, dateOk),
    canAddPage: files.length < slot.maxFiles && files.every((file) => file !== null),
    /** API'ye gidecek tarih: sorulmuyorsa veya "süresiz" seçildiyse null */
    validUntil: slot.asksValidity && !noExpiry ? iso : null,
    pickedFiles: files.filter((file): file is PickedFile => file !== null),
    setDate,
    /** Kutudan çıkınca: iki haneli yılı tamamlar ve eksik tarih uyarısını açar. */
    finishDate: () => {
      setDate((value) => completeYear(value));
      setDateTouched(true);
    },
    toggleNoExpiry: () => setNoExpiry((value) => !value),
    setFile: (index: number, file: PickedFile) => setFiles((list) => list.map((item, i) => (i === index ? file : item))),
    removeFile: (index: number) =>
      setFiles((list) => (index >= slot.minFiles ? list.filter((_, i) => i !== index) : list.map((item, i) => (i === index ? null : item)))),
    addPage: () => setFiles((list) => [...list, null]),
  };
}

function blockReason(slot: DocumentSlot, filesPicked: boolean, dateOk: boolean): string | null {
  if (!dateOk) {
    return slot.validityRequired
      ? 'Yüklemek için geçerlilik tarihini yaz.'
      : 'Yüklemek için geçerlilik tarihini yaz ya da "Süresiz"i seç.';
  }
  if (!filesPicked) {
    return slot.minFiles > 1 ? 'Yüklemek için ön ve arka yüzü ekle.' : 'Yüklemek için bir fotoğraf ya da dosya ekle.';
  }
  return null;
}

function validateDate(display: string, iso: string | null, touched: boolean): string | null {
  if (display.length === 0) return null;
  if (display.length < 10) return touched ? 'Tarihi GG.AA.YYYY biçiminde tamamla, ör. 12.08.2031.' : null;
  if (iso === null) return 'Tarih geçersiz. GG.AA.YYYY biçiminde yaz.';
  return isNotPast(iso) ? null : 'Belgenin süresi geçmiş; geçerli bir belge yükle.';
}
