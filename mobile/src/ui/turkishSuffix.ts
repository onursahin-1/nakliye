/**
 * Türkçe ekler (H21): yer adı ve sayılardan sonra kesme işaretiyle gelen ek, sözcüğün okunuşuna göre değişir.
 * "Sincan'a", "Nilüfer'e", "Çorlu'ya"; "14:30'dan" (otuz), "14:00'ten" (on dört), "2030'a" (otuz), "2031'e" (bir).
 */
export type SuffixKind = 'dative' | 'ablative';

const VOWELS = 'aeıioöuü';
const BACK_VOWELS = 'aıou';
const VOICELESS = 'çfhkpsşt';

const ONES = ['', 'bir', 'iki', 'üç', 'dört', 'beş', 'altı', 'yedi', 'sekiz', 'dokuz'];
const TENS = ['', 'on', 'yirmi', 'otuz', 'kırk', 'elli', 'altmış', 'yetmiş', 'seksen', 'doksan'];

/** Sayının okunuşundaki son sözcük: 30 → "otuz", 2031 → "bir", 1000 → "bin", 0 → "sıfır". */
export function lastSpokenWord(value: number): string {
  if (value === 0) return 'sıfır';
  if (value % 10 !== 0) return ONES[value % 10];
  if (value % 100 !== 0) return TENS[(value % 100) / 10];
  if (value % 1000 !== 0) return 'yüz';
  return value % 1_000_000 !== 0 ? 'bin' : 'milyon';
}

/** Metnin okunuşu: sondaki sayı okunuşuyla, "14:00" saat olarak "on dört". */
function spoken(text: string): string {
  const clock = /(\d{1,2}):00$/.exec(text);
  if (clock) return lastSpokenWord(Number(clock[1]));
  const digits = /(\d+)$/.exec(text);
  return digits ? lastSpokenWord(Number(digits[1])) : text.toLocaleLowerCase('tr-TR');
}

function lastVowel(word: string): string {
  for (let i = word.length - 1; i >= 0; i--) {
    if (VOWELS.includes(word[i])) return word[i];
  }
  return 'e';
}

/** Kesme işaretinden sonraki ek: yönelme (-e/-a, ünlüden sonra -ye/-ya), ayrılma (-den/-dan, sert ünsüzden sonra -ten/-tan). */
export function suffix(text: string, kind: SuffixKind): string {
  const word = spoken(text);
  const back = BACK_VOWELS.includes(lastVowel(word));
  const last = word[word.length - 1] ?? '';
  if (kind === 'dative') return (VOWELS.includes(last) ? 'y' : '') + (back ? 'a' : 'e');
  return (VOICELESS.includes(last) ? 't' : 'd') + (back ? 'an' : 'en');
}

/** "Sincan" → "Sincan'a", "14:30" → "14:30'dan". */
export function withSuffix(text: string, kind: SuffixKind): string {
  return `${text}'${suffix(text, kind)}`;
}
