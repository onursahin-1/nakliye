import { completeYear, fromIsoDate, isNotPast, maskDate, toIsoDate } from '@/features/onboarding/dates';
import { describeMissing } from '@/features/onboarding/documentTexts';

describe('date helpers', () => {
  it('adds dots while typing', () => {
    expect(maskDate('1')).toBe('1');
    expect(maskDate('1208')).toBe('12.08');
    expect(maskDate('12082031999')).toBe('12.08.2031');
    expect(maskDate('12.08.20')).toBe('12.08.20');
  });

  it('converts to and from the API format', () => {
    expect(toIsoDate('12.08.2031')).toBe('2031-08-12');
    expect(fromIsoDate('2031-08-12')).toBe('12.08.2031');
  });

  it('rejects impossible or incomplete dates', () => {
    expect(toIsoDate('31.02.2030')).toBeNull();
    expect(toIsoDate('12.13.2030')).toBeNull();
    expect(toIsoDate('12.08.20')).toBeNull();
  });

  it('completes a two-digit year', () => {
    expect(completeYear('11.12.32')).toBe('11.12.2032');
    expect(completeYear('11.12.2032')).toBe('11.12.2032');
    expect(completeYear('11.12')).toBe('11.12');
  });

  it('knows whether a date has passed', () => {
    const today = new Date(2026, 9, 25);
    expect(isNotPast('2026-10-25', today)).toBe(true);
    expect(isNotPast('2026-10-24', today)).toBe(false);
  });
});

describe('describeMissing', () => {
  it('joins names in Turkish', () => {
    expect(describeMissing(['fullName'])).toBe('ad soyad');
    expect(describeMissing(['fullName', 'driverLicense', 'src'])).toBe('ad soyad, ehliyet ve SRC belgesi');
    expect(describeMissing([])).toBe('');
  });
});
