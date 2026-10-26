import { isValidVkn, vknCheckDigit } from '../vkn';

describe('VKN kontrol hanesi', () => {
  it.each(['1234567890', '0987654322', '4567890128', '6340192786'])('%s geçerli', (vkn) => {
    expect(isValidVkn(vkn)).toBe(true);
    expect(vknCheckDigit(vkn)).toBe(Number(vkn[9]));
  });

  it.each(['1234567891', '1243567890', '123456789', '12345678901', '12345abcde', ''])('%s geçersiz', (vkn) => {
    expect(isValidVkn(vkn)).toBe(false);
  });
});
