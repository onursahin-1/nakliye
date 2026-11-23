import * as DocumentPicker from 'expo-document-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

import type { PickedFile } from './api';

/** Fotoğraflar yüklenmeden önce uzun kenarı en fazla bu kadar piksele küçültülür. */
const MAX_IMAGE_EDGE = 2000;
const JPEG_QUALITY = 0.8;
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

export class PickError extends Error {}

/** Web'de seçilen dosyanın blob: adresi okunup içerik dosyayla taşınır; forma o eklenir (H18). */
async function withContent(file: PickedFile): Promise<PickedFile> {
  if (Platform.OS !== 'web') return file;
  const blob = await (await fetch(file.uri)).blob();
  return { ...file, blob };
}

/**
 * Fotoğrafı küçültüp JPEG'e çevirir (iPhone'un HEIC biçimi dahil). Belge okunur kalır,
 * dosya genelde 1 MB'ın altına iner; mobil veride hızlı yüklenir. Küçük görseller büyütülmez.
 */
async function prepareImage(uri: string): Promise<PickedFile> {
  const original = await ImageManipulator.manipulate(uri).renderAsync();
  const longEdge = Math.max(original.width, original.height);
  const image =
    longEdge > MAX_IMAGE_EDGE
      ? await ImageManipulator.manipulate(original)
          .resize(original.width >= original.height ? { width: MAX_IMAGE_EDGE } : { height: MAX_IMAGE_EDGE })
          .renderAsync()
      : original;
  const saved = await image.saveAsync({ compress: JPEG_QUALITY, format: SaveFormat.JPEG });
  return withContent({ uri: saved.uri, name: 'belge.jpg', mimeType: 'image/jpeg' });
}

export async function takePhoto(): Promise<PickedFile | null> {
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) {
    throw new PickError('Kamera izni verilmedi. Ayarlar → Expo Go (veya Nakliye) → Kamera iznini aç.');
  }
  const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 });
  return result.canceled ? null : prepareImage(result.assets[0].uri);
}

export async function pickPhoto(): Promise<PickedFile | null> {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
  return result.canceled ? null : prepareImage(result.assets[0].uri);
}

/** Dosyalar uygulamasından PDF veya görsel. Görseller fotoğraf gibi küçültülür. */
export async function pickFile(): Promise<PickedFile | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/*'], copyToCacheDirectory: true });
  if (result.canceled) return null;
  const asset = result.assets[0];
  if (asset.size !== undefined && asset.size > MAX_FILE_BYTES) {
    throw new PickError('Dosya en fazla 10 MB olabilir.');
  }
  if (asset.mimeType === 'application/pdf') {
    return withContent({ uri: asset.uri, name: asset.name || 'belge.pdf', mimeType: 'application/pdf' });
  }
  return prepareImage(asset.uri);
}
