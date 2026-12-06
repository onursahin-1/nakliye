import type { TextStyle } from 'react-native';

/**
 * Yazı tipleri: başlıklar ve tutarlar Archivo Black (Arial Black'e yakın, açık lisanslı);
 * gövde metni Archivo. Hepsi uygulamayla birlikte gelir, ağdan indirilmez.
 */
export const fonts = {
  black: 'ArchivoBlack_400Regular',
  bold: 'Archivo_700Bold',
  semibold: 'Archivo_600SemiBold',
  medium: 'Archivo_500Medium',
  regular: 'Archivo_400Regular',
} as const;

const NAMED: Record<string, number> = { normal: 400, regular: 400, medium: 500, semibold: 600, bold: 700, condensedBold: 700, heavy: 800, black: 900 };

/** Stildeki fontWeight'e karşılık gelen kesim. */
export function fontFor(weight: TextStyle['fontWeight']): string {
  const value = NAMED[String(weight)] ?? (Number(weight) || 400);
  if (value >= 800) return fonts.black;
  if (value >= 700) return fonts.bold;
  if (value >= 600) return fonts.semibold;
  if (value >= 500) return fonts.medium;
  return fonts.regular;
}
