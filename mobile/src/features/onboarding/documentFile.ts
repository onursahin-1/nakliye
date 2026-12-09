import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import { onboardingApi } from './api';

const EXTENSIONS: Record<string, string> = {
  'application/pdf': '.pdf',
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/heic': '.heic',
  'image/webp': '.webp',
};

export function extensionFor(contentType: string): string {
  return EXTENSIONS[contentType] ?? '';
}

/**
 * Kullanıcının kendi yüklediği belge dosyasını açar (UC-07, UC-01 4a). Dosya şifreli depodan oturum token'ıyla
 * alınır; sunucu "no-store" döndürür.
 * - Web: yeni sekmede açılır. Sekme tıklamayla aynı anda açılır, yoksa tarayıcı açılır pencereyi engeller.
 * - Telefon: geçici klasöre yazılır ve sistemin önizlemesiyle (iOS Quick Look, Android'de uygun uygulama) açılır.
 */
export async function openDocumentFile(documentId: string, index: number): Promise<void> {
  if (Platform.OS === 'web') {
    await openOnWeb(documentId, index);
    return;
  }

  const { bytes, contentType } = await onboardingApi.readFile(documentId, index);
  const file = new File(Paths.cache, `belge-${documentId}-${index}${extensionFor(contentType)}`);
  file.create({ overwrite: true });
  await file.write(new Uint8Array(bytes));
  await file.preview();
}

async function openOnWeb(documentId: string, index: number) {
  const tab = window.open('', '_blank');
  if (!tab) throw new Error('Tarayıcı yeni sekmeyi engelledi. Bu site için açılır pencerelere izin ver.');
  try {
    const { bytes, contentType } = await onboardingApi.readFile(documentId, index);
    const url = URL.createObjectURL(new Blob([bytes], { type: contentType }));
    tab.location.href = url;
    // Sekme adresi açtıktan sonra geçici adres serbest bırakılır.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (error) {
    tab.close();
    throw error;
  }
}
