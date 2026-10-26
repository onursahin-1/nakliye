/**
 * Vergi kimlik numarası (VKN) kontrol hanesi. Sunucudaki Vkn sınıfıyla aynı algoritma:
 * yanlış yazılan bir rakam kayıt sırasında yakalanır.
 */
export function vknCheckDigit(first9: string): number {
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    const shifted = (Number(first9[i]) + 9 - i) % 10;
    const weighted = (shifted * 2 ** (9 - i)) % 9;
    sum += shifted !== 0 && weighted === 0 ? 9 : weighted;
  }
  return (10 - (sum % 10)) % 10;
}

export function isValidVkn(value: string): boolean {
  return /^\d{10}$/.test(value) && vknCheckDigit(value) === Number(value[9]);
}
