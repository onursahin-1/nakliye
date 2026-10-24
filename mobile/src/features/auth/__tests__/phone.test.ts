import { cleanNationalNumber, formatPhone, isValidNationalNumber, toE164 } from '@/features/auth/phone';
import { formatClock, formatSeconds, secondsUntil } from '@/features/auth/useCountdown';

describe('phone helpers', () => {
  it.each([
    ['532 123 45 67', '5321234567'],
    ['0532 123 45 67', '5321234567'],
    ['+90 532 123 45 67', '5321234567'],
    ['53212345678999', '5321234567'],
  ])('cleans %s', (input, expected) => {
    expect(cleanNationalNumber(input)).toBe(expected);
  });

  it('accepts only 10-digit numbers starting with 5', () => {
    expect(isValidNationalNumber('5321234567')).toBe(true);
    expect(isValidNationalNumber('2121234567')).toBe(false);
    expect(isValidNationalNumber('532123456')).toBe(false);
  });

  it('builds and formats the international number', () => {
    expect(toE164('5321234567')).toBe('+905321234567');
    expect(formatPhone('+905321234567')).toBe('+90 532 123 45 67');
    expect(formatPhone('unexpected')).toBe('unexpected');
  });
});

describe('countdown helpers', () => {
  it('formats remaining time', () => {
    expect(formatSeconds(42)).toBe('0:42');
    expect(formatSeconds(125)).toBe('2:05');
    expect(formatClock(new Date(2026, 10, 10, 9, 5))).toBe('09:05');
  });

  it('never goes below zero', () => {
    const now = Date.parse('2026-11-10T09:00:00Z');
    expect(secondsUntil('2026-11-10T09:00:42Z', now)).toBe(42);
    expect(secondsUntil('2026-11-10T08:59:00Z', now)).toBe(0);
    expect(secondsUntil(null, now)).toBe(0);
  });
});
