import type { DocumentSlot } from '@/features/onboarding/api';
import { focusSlot, focusTitle, remainingFraction, remainingText, slotState, uploadStep } from '@/features/onboarding/myDocumentsModel';
import { sampleDocument, sampleOnboarding } from '@/test/fetchMock';

const today = new Date('2026-12-15T09:00:00Z');
const [license, src, adr] = sampleOnboarding().documents as DocumentSlot[];

const slot = (base: DocumentSlot, current: Record<string, unknown> | null, canUpload = true): DocumentSlot =>
  ({ ...base, current: current ? sampleDocument(base.type, current) : null, canUpload }) as DocumentSlot;

describe('Belgelerim modeli', () => {
  it('reads the state of a document, expiry included', () => {
    expect(slotState(slot(adr, null), today)).toBe('missing');
    expect(slotState(slot(src, { status: 'pending' }), today)).toBe('pending');
    expect(slotState(slot(src, { status: 'rejected' }), today)).toBe('rejected');
    expect(slotState(slot(license, { status: 'approved', validUntil: '2026-12-14' }), today)).toBe('expired');
    expect(slotState(slot(license, { status: 'approved', validUntil: '2026-12-15' }), today)).toBe('approved');
  });

  it('focuses the rejected, then the expired, then a missing required document', () => {
    const expired = slot(license, { status: 'approved', validUntil: '2026-01-31' });
    const rejected = slot(src, { status: 'rejected' });
    const optional = slot(adr, null);
    expect(focusSlot([expired, rejected, optional], today)?.type).toBe('src');
    expect(focusSlot([expired, slot(src, { status: 'approved', validUntil: '2030-01-01' }, false), optional], today)?.type).toBe('driverLicense');
    // İsteğe bağlı ADR eksik olsa da öne çıkmaz.
    expect(focusSlot([slot(license, { status: 'approved', validUntil: '2030-01-01' }, false), optional], today)).toBeNull();
    expect(focusTitle(rejected, today)).toBe('SRC belgen yeniden yüklenmeli');
    expect(focusTitle(expired, today)).toBe('Sürücü belgen yenilenmeli');
    expect(focusTitle(optional, today)).toBe('ADR belgesi yükle');
  });

  it('writes how long a document stays valid', () => {
    expect(remainingText('2031-09-20', today)).toBe('4 yıl 9 ay geçerli');
    expect(remainingText('2027-03-20', today)).toBe('3 ay geçerli');
    expect(remainingText('2026-12-27', today)).toBe('12 gün geçerli');
    expect(remainingText('2026-12-01', today)).toBe('Süresi doldu');
    expect(remainingFraction('2036-01-01', today)).toBe(1);
    expect(remainingFraction('2026-12-01', today)).toBe(0);
  });

  it('counts the upload steps', () => {
    expect(uploadStep(false, false)).toBe(1);
    expect(uploadStep(true, false)).toBe(2);
    expect(uploadStep(true, true)).toBe(3);
  });
});
