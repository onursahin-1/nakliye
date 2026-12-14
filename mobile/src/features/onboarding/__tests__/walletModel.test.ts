import { initialSelection, stackOrder, validityOf } from '@/features/onboarding/walletModel';
import { sampleDocument, sampleOnboarding } from '@/test/fetchMock';

import type { DocumentSlot } from '@/features/onboarding/api';

const [license, src, adr] = sampleOnboarding().documents as DocumentSlot[];
const today = new Date('2026-12-14T10:00:00');

describe('belge cüzdanı', () => {
  it('brings the first uploadable document to the front', () => {
    const slots = [{ ...license, canUpload: false }, { ...src, canUpload: true }, adr];
    expect(initialSelection(slots)).toBe('src');
    expect(stackOrder(slots, 'src').map((slot) => slot.type)).toEqual(['driverLicense', 'adr', 'src']);
  });

  it('describes how long each document stays valid', () => {
    const approved = { ...license, current: sampleDocument('driverLicense', { status: 'approved', validUntil: '2031-09-14' }) } as DocumentSlot;
    expect(validityOf(approved, today)).toMatchObject({ text: '4 yıl 9 ay kaldı · 14.09.2031', tone: 'ok' });

    const soon = { ...src, current: sampleDocument('src', { status: 'approved', validUntil: '2027-01-20' }) } as DocumentSlot;
    expect(validityOf(soon, today)).toMatchObject({ text: '1 ay kaldı · 20.01.2027', tone: 'soon' });

    const expired = { ...src, current: sampleDocument('src', { status: 'approved', validUntil: '2026-01-31' }) } as DocumentSlot;
    expect(validityOf(expired, today)).toMatchObject({ text: 'süresi doldu · 31.01.2026', tone: 'expired' });

    expect(validityOf({ ...src, current: null }, today)).toMatchObject({ text: 'yüklenince başlar', fill: 0 });
    expect(validityOf({ ...adr, current: null }, today)).toMatchObject({ text: 'yok', fill: 0 });
  });
});
