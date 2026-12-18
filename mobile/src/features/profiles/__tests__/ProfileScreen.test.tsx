import { cleanup, fireEvent, screen } from '@testing-library/react-native';

import type { Profile } from '@/features/profiles/api';
import { filterComments, memberSinceText } from '@/features/profiles/profileModel';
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
    expect(screen.getByText("İşveren · Ekim 2026'dan beri üye")).toBeTruthy();
    expect(screen.getByText('7')).toBeTruthy();
    expect(screen.getByText('tamamlanan iş')).toBeTruthy();
    expect(screen.getByLabelText('Vergi levhası doğrulandı')).toBeTruthy();
    expect(screen.getByText('4,3★')).toBeTruthy();
    expect(screen.getByText('7 puan')).toBeTruthy();
    expect(screen.getByText('ŞOFÖRLER NE DEDİ')).toBeTruthy();
    // Başkasının profilinde "İşveren gözüyle" rozeti yok.
    expect(screen.queryByText(/gözüyle/)).toBeNull();
    expect(screen.getByText('Ödeme hızı')).toBeTruthy();
    expect(screen.getByText('4,2')).toBeTruthy();
    expect(screen.getByText('Yük tam zamanında hazırdı.')).toBeTruthy();
    expect(screen.queryByText(/\+90/)).toBeNull();
  });

  it('shows the "as employers see it" badge only on your own profile', async () => {
    const me = sampleSession().user.id;
    mockApi({ [`GET /users/${me}/profile`]: { status: 200, body: sampleProfile({ userId: me, role: 'driver', displayName: 'Test Şoför' }) } });
    await renderWithQuery(<ProfileScreen id={me} />);

    expect(await screen.findByText('TŞ')).toBeTruthy();
    expect(screen.getByText('Profilim')).toBeTruthy();
    expect(screen.getByLabelText('İşveren gözüyle görüyorsun')).toBeTruthy();
    expect(screen.getByText('Telefon numaran ve plakan profilinde gösterilmez.')).toBeTruthy();
  });

  it('filters the comments by stars (step 5)', async () => {
    mockApi({ 'GET /users/shipper-1/profile': { status: 200, body: sampleProfile() } });
    await renderWithQuery(<ProfileScreen id="shipper-1" />);

    await fireEvent.press(await screen.findByRole('radio', { name: 'Yorumlar: 2 ★' }));

    expect(screen.getByText('Ödeme bir gün gecikti.')).toBeTruthy();
    expect(screen.queryByText('Yük tam zamanında hazırdı.')).toBeNull();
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

    expect(await screen.findByText('Yeni üye')).toBeTruthy();
    expect(screen.getByLabelText('Ehliyet doğrulandı')).toBeTruthy();
    expect(screen.getByLabelText('Araç: Tenteli dorse · 26 t')).toBeTruthy();
    expect(screen.getByText('Henüz puan yok. Doğrulanmış belgelerine göz atabilirsin.')).toBeTruthy();
    expect(screen.queryByText('İŞVERENLER NE DEDİ')).toBeNull();
  });
});
