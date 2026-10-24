/** Kullanıcının yazdığı numarayı yalnızca rakamlara indirir; baştaki 0 ve 90 atılır, en fazla 10 hane. */
export function cleanNationalNumber(input: string): string {
  let digits = input.replace(/\D/g, '');
  if (digits.startsWith('90') && digits.length > 10) digits = digits.slice(2);
  if (digits.startsWith('0')) digits = digits.slice(1);
  return digits.slice(0, 10);
}

/** 5 ile başlayan 10 haneli cep numarası (backend kuralıyla aynı: +905XXXXXXXXX). */
export function isValidNationalNumber(national: string): boolean {
  return /^5\d{9}$/.test(national);
}

export function toE164(national: string): string {
  return `+90${national}`;
}

/** +905321234567 → +90 532 123 45 67 */
export function formatPhone(e164: string): string {
  const match = /^\+90(\d{3})(\d{3})(\d{2})(\d{2})$/.exec(e164);
  return match ? `+90 ${match[1]} ${match[2]} ${match[3]} ${match[4]}` : e164;
}
