import { lastSpokenWord, withSuffix } from '@/ui/turkishSuffix';

describe('Türkçe ekler (H21)', () => {
  it.each([
    ['Sincan', "Sincan'a"],
    ['Nilüfer', "Nilüfer'e"],
    ['Çorlu', "Çorlu'ya"],
    ['Düzce', "Düzce'ye"],
    ['Kartal', "Kartal'a"],
    ['Üsküdar', "Üsküdar'a"],
    ['İzmit', "İzmit'e"],
    ['12.08.2031', "12.08.2031'e"],
    ['12.08.2030', "12.08.2030'a"],
    ['01.01.2040', "01.01.2040'a"],
  ])('yönelme: %s → %s', (text, expected) => {
    expect(withSuffix(text, 'dative')).toBe(expected);
  });

  it.each([
    ['14:30', "14:30'dan"],
    ['14:00', "14:00'ten"],
    ['09:15', "09:15'ten"],
    ['10:00', "10:00'dan"],
    ['13:00', "13:00'ten"],
    ['20:00', "20:00'den"],
    ['08:45', "08:45'ten"],
    ['11:20', "11:20'den"],
    ['Ankara', "Ankara'dan"],
    ['Kayseri', "Kayseri'den"],
    ['Bursa', "Bursa'dan"],
    ['Gebze', "Gebze'den"],
    ['Tokat', "Tokat'tan"],
  ])('ayrılma: %s → %s', (text, expected) => {
    expect(withSuffix(text, 'ablative')).toBe(expected);
  });

  it('reads the last spoken word of a number', () => {
    expect([0, 7, 40, 100, 300, 1000, 2000000].map(lastSpokenWord)).toEqual(['sıfır', 'yedi', 'kırk', 'yüz', 'yüz', 'bin', 'milyon']);
  });
});
