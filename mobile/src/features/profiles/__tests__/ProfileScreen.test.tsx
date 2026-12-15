import { cleanup, fireEvent, screen } from '@testing-library/react-native';

import type { Profile } from '@/features/profiles/api';
import { agoText, distributionOf, filterComments, memberSinceText, membershipText } from '@/features/profiles/profileModel';
import { ProfileScreen } from '@/features/profiles/ProfileScreen';
import { useAuthStore } from '@/stores/authStore';
import { mockApi, sampleSession } from '@/test/fetchMock';
import { renderWithQuery } from '@/test/render';

jest.mock('expo-router', () => jest.requireActual('@/test/routerMock').expoRouterMock());

const initial = useAuthStore.getState();

const comments = [
  { overall: 5, comment: 'Yük tam zamanında hazırdı.', createdAt: '2026-11-12T10:00:00Z' },
  { overall: 2, comment: 'Ödeme bir gün gecikti.', createdAt: '2026-11-05T10:00:00Z' },
];

function sampleProfile(overrides: Partial<Profile> = {}): Profile {
  return {
    userId: 'shipper-1',
    displayName: 'Kuzey Lojistik Ltd. Şti.',
    role: 'shipper',
    memberSince: '2026-10-25T09:00:00Z',
    completedJobs: 7,
    verifiedDocuments: ['taxCertificate'],
    isNewMember: false,
    trailer: null,
    capacityTons: null,
    ratings: {
      userId: 'shipper-1',
      displayName: 'Kuzey Lojistik Ltd. Şti.',
      role: 'shipper',
      average: 4.3,
      count: 7,
      timeliness: 4.5,
      communication: 4.1,
      reliability: 4.2,
      comments,
    },
    ...overrides,
  };
}

describe('UC-15 profil modeli', () => {
  it('writes the membership month in Turkish', () => {
    expect(memberSinceText('2026-10-25T09:00:00Z')).toBe('Üyelik: Ekim 2026');
    expect(memberSinceText('2026-12-31T22:30:00Z')).toBe('Üyelik: Ocak 2027');
  });

  it('filters comments by stars and keeps the newest first', () => {
    expect(filterComments(comments, 'all')).toEqual(comments);
    expect(filterComments(comments, 2)).toEqual([comments[1]]);
    expect(filterComments(comments, 3)).toEqual([]);
  });

  it('uses the server star distribution and falls back to the comments', () => {
    expect(distributionOf({ distribution: [0, 1, 0, 2, 4], comments })).toEqual([0, 1, 0, 2, 4]);
    expect(distributionOf({ comments })).toEqual([0, 1, 0, 0, 1]);
  });

  it('writes membership length and comment age briefly', () => {
    const now = new Date('2026-12-15T12:00:00Z');
    expect(membershipText('2026-12-01T09:00:00Z', now)).toBe('Yeni');
    expect(membershipText('2026-03-10T09:00:00Z', now)).toBe('9 ay');
    expect(membershipText('2024-11-10T09:00:00Z', now)).toBe('2 yıl');
    expect(agoText('2026-12-15T08:00:00Z', now)).toBe('Bugün');
    expect(agoText('2026-12-12T10:00:00Z', now)).toBe('3 gün önce');
    expect(agoText('2026-11-30T10:00:00Z', now)).toBe('2 hafta önce');
    expect(agoText('2026-08-10T10:00:00Z', now)).toBe('4 ay önce');
  });
});

describe('UC-15 profil ekranı', () => {
  beforeEach(async () => {
    await useAuthStore.getState().setSession(sampleSession());
  });

  afterEach(async () => {
    await cleanup();
    useAuthStore.setState(initial, true);
    jest.clearAllMocks();
  });

  it('shows badges, membership, jobs, scores and comments without contact details', async () => {
    mockApi({ 'GET /users/shipper-1/profile': { status: 200, body: sampleProfile() } });
    await renderWithQuery(<ProfileScreen id="shipper-1" />);

    expect(await screen.findByText('Kuzey Lojistik Ltd. Şti.')).toBeTruthy();
    expect(screen.getByText('İŞVEREN')).toBeTruthy();
    expect(screen.getByText('7')).toBeTruthy();
    expect(screen.getByText('Vergi levhası doğrulandı')).toBeTruthy();
    expect(screen.getByLabelText('Ortalama 4,3')).toBeTruthy();
    expect(screen.getByText('7 puan')).toBeTruthy();
    expect(screen.getByText('Ödeme hızı')).toBeTruthy();
    expect(screen.getByText('4,2')).toBeTruthy();
    expect(screen.getByText('Yük tam zamanında hazırdı.')).toBeTruthy();
    expect(screen.queryByText(/\+90/)).toBeNull();
  });

  it('filters the comments by stars (step 5)', async () => {
    mockApi({ 'GET /users/shipper-1/profile': { status: 200, body: sampleProfile() } });
    await renderWithQuery(<ProfileScreen id="shipper-1" />);

    await fireEvent.press(await screen.findByRole('radio', { name: 'Yorumlar: 2 yıldız, 1 puan' }));

    expect(screen.getByText('Ödeme bir gün gecikti.')).toBeTruthy();
    expect(screen.queryByText('Yük tam zamanında hazırdı.')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Süzgeci kaldır' }));
    expect(screen.getByText('Yük tam zamanında hazırdı.')).toBeTruthy();
  });

  it('labels a new member and shows the driver’s vehicle (3a)', async () => {
    const empty = { ...sampleProfile().ratings, average: null, count: 0, timeliness: null, communication: null, reliability: null, comments: [] };
    mockApi({
      'GET /users/driver-1/profile': {
        status: 200,
        body: sampleProfile({
          userId: 'driver-1',
          displayName: 'Mehmet Demir',
          role: 'driver',
          isNewMember: true,
          completedJobs: 0,
          verifiedDocuments: ['driverLicense', 'src'],
          trailer: 'curtainsider',
          capacityTons: 26,
          ratings: empty,
        }),
      },
    });
    await renderWithQuery(<ProfileScreen id="driver-1" />);

    expect(await screen.findByText('Henüz puan yok · Yeni üye')).toBeTruthy();
    expect(screen.getByText('Ehliyet doğrulandı')).toBeTruthy();
    expect(screen.getByText('ARACI')).toBeTruthy();
    expect(screen.getByText('Tenteli')).toBeTruthy();
    expect(screen.getByText('26 t')).toBeTruthy();
    expect(screen.queryByText('ÖLÇÜTLER')).toBeNull();
    expect(screen.queryByText('YORUMLAR')).toBeNull();
  });
});
