import { footerKind } from '@/features/matching/RequestFooter';
import { phoneText, remainingText } from '@/features/matching/matchingModel';
import { sampleMyRequest } from '@/test/matchingSamples';

jest.mock('expo-router', () => jest.requireActual('@/test/routerMock').expoRouterMock());

describe('UC-04 yardımcıları', () => {
  it('writes the time left before a request drops', () => {
    const now = new Date('2026-11-10T09:00:00Z');
    expect(remainingText('2026-11-10T11:00:00Z', now)).toBe('2 sa kaldı');
    expect(remainingText('2026-11-10T10:20:00Z', now)).toBe('1 sa 20 dk kaldı');
    expect(remainingText('2026-11-10T09:12:00Z', now)).toBe('12 dk kaldı');
    expect(remainingText('2026-11-10T08:59:00Z', now)).toBe('Süresi doldu');
  });

  it('formats Turkish mobile numbers', () => {
    expect(phoneText('+905321234567')).toBe('+90 532 123 45 67');
    expect(phoneText('')).toBe('');
  });

  it('picks the footer from the driver’s request', () => {
    expect(footerKind(undefined, true)).toBe('open');
    expect(footerKind(undefined, false)).toBe('notFit');
    expect(footerKind(sampleMyRequest(), true)).toBe('pending');
    expect(footerKind(sampleMyRequest({ status: 'accepted', jobId: 'job-1' }), true)).toBe('accepted');
    expect(footerKind(sampleMyRequest({ status: 'rejected' }), true)).toBe('rejected');
    expect(footerKind(sampleMyRequest({ status: 'expired' }), true)).toBe('open');
  });
});
