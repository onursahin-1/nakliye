import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';

import type { DocumentSlot } from '@/features/onboarding/api';
import { DocumentCard } from '@/features/onboarding/DocumentCard';
import { PickError, pickFile, pickPhoto, takePhoto } from '@/features/onboarding/filePicker';
import { useAuthStore } from '@/stores/authStore';
import { mockApi, problem, sampleDocument, sampleOnboarding, sampleSession } from '@/test/fetchMock';
import { renderWithQuery } from '@/test/render';

jest.mock('@/features/onboarding/filePicker', () => {
  const actual = jest.requireActual('@/features/onboarding/filePicker');
  return { ...actual, takePhoto: jest.fn(), pickPhoto: jest.fn(), pickFile: jest.fn() };
});

const photo = { uri: 'file:///cache/belge.jpg', name: 'belge.jpg', mimeType: 'image/jpeg' };
const pdf = { uri: 'file:///cache/src.pdf', name: 'src4.pdf', mimeType: 'application/pdf' };
const slots = sampleOnboarding().documents as DocumentSlot[];
const [licenseSlot, srcSlot] = slots;
const initial = useAuthStore.getState();

type FormPart = { fieldName: string; string?: string; uri?: string };

function formParts(fetchMock: jest.Mock): FormPart[] {
  const form = (fetchMock.mock.calls[0][1] as { body: FormData & { getParts: () => FormPart[] } }).body;
  return form.getParts();
}

async function renderCard(slot: DocumentSlot, onUploaded = jest.fn()) {
  await useAuthStore.getState().setSession(sampleSession());
  await renderWithQuery(<DocumentCard slot={slot} canEdit onUploaded={onUploaded} />);
  return onUploaded;
}

describe('DocumentCard (UC-07 adım 5)', () => {
  afterEach(async () => {
    await cleanup();
    useAuthStore.setState(initial, true);
    jest.clearAllMocks();
    jest.restoreAllMocks();
  });

  it('asks for front and back of the license and a validity date before uploading', async () => {
    jest.mocked(takePhoto).mockResolvedValue(photo);
    const fetchMock = mockApi({ 'POST /me/documents/driverLicense': { status: 200, body: sampleDocument('driverLicense') } });
    const onUploaded = await renderCard(licenseSlot);

    expect(screen.getByText('Zorunlu')).toBeTruthy();
    expect(screen.getByText('Ön yüz')).toBeTruthy();
    expect(screen.getByText('Arka yüz')).toBeTruthy();
    const upload = screen.getByRole('button', { name: 'Yükle' });

    await fireEvent.press(screen.getAllByRole('button', { name: 'Fotoğraf çek' })[0]);
    await waitFor(() => expect(screen.getByText('Ön yüz · Fotoğraf hazır')).toBeTruthy());
    await fireEvent.press(screen.getByRole('button', { name: 'Fotoğraf çek' }));
    await waitFor(() => expect(screen.getByText('Arka yüz · Fotoğraf hazır')).toBeTruthy());
    expect(upload).toBeDisabled();

    await fireEvent.changeText(screen.getByLabelText('Sürücü belgesi (ehliyet) geçerlilik tarihi'), '12082031');
    expect(upload).toBeEnabled();
    await fireEvent.press(upload);

    await waitFor(() => expect(onUploaded).toHaveBeenCalled());
    const parts = formParts(fetchMock);
    expect(parts.find((p) => p.fieldName === 'validUntil')?.string).toBe('2031-08-12');
    expect(parts.filter((p) => p.fieldName === 'files').map((p) => p.uri)).toEqual([photo.uri, photo.uri]);
  });

  it('warns about an expired date', async () => {
    await renderCard(licenseSlot);

    await fireEvent.changeText(screen.getByLabelText('Sürücü belgesi (ehliyet) geçerlilik tarihi'), '01012020');

    expect(screen.getByText('Belgenin süresi geçmiş; geçerli bir belge yükle.')).toBeTruthy();
  });

  it('lets SRC be uploaded without an expiry date', async () => {
    jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => buttons?.[1].onPress?.());
    jest.mocked(pickFile).mockResolvedValue(pdf);
    const fetchMock = mockApi({ 'POST /me/documents/src': { status: 200, body: sampleDocument('src', { validUntil: null }) } });
    await renderCard(srcSlot);

    await fireEvent.press(screen.getByRole('button', { name: 'Dosya seç' }));
    await waitFor(() => expect(screen.getByText('src4.pdf')).toBeTruthy());
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Süresiz' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Yükle' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(formParts(fetchMock).some((p) => p.fieldName === 'validUntil')).toBe(false);
  });

  it('offers gallery and files when choosing a file', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => buttons?.[0].onPress?.());
    jest.mocked(pickPhoto).mockResolvedValue(photo);
    await renderCard(srcSlot);

    await fireEvent.press(screen.getByRole('button', { name: 'Dosya seç' }));

    expect(alert.mock.calls[0][2]?.map((b) => b.text)).toEqual(['Galeriden fotoğraf', 'Dosyalardan (PDF veya görsel)', 'Vazgeç']);
    await waitFor(() => expect(screen.getByText('Fotoğraf hazır')).toBeTruthy());
  });

  it('adds an optional second page and removes a picked file', async () => {
    jest.mocked(takePhoto).mockResolvedValue(photo);
    await renderCard(srcSlot);

    await fireEvent.press(screen.getByRole('button', { name: 'Fotoğraf çek' }));
    await fireEvent.press(await screen.findByRole('button', { name: '+ İkinci sayfa ekle' }));
    expect(screen.getByText('2. sayfa')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Belge dosyasını kaldır' }));
    expect(screen.queryByText('Belge · Fotoğraf hazır')).toBeNull();
  });

  it('explains a denied camera permission', async () => {
    jest.mocked(takePhoto).mockRejectedValue(new PickError('Kamera izni verilmedi.'));
    await renderCard(srcSlot);

    await fireEvent.press(screen.getByRole('button', { name: 'Fotoğraf çek' }));

    expect(await screen.findByText('Kamera izni verilmedi.')).toBeTruthy();
  });

  it('shows the server message when the upload is rejected', async () => {
    jest.mocked(takePhoto).mockResolvedValue(photo);
    mockApi({ 'POST /me/documents/src': problem(400, 'validation', 'Yalnızca JPEG, PNG veya PDF dosyası yüklenebilir.') });
    await renderCard(srcSlot);

    await fireEvent.press(screen.getByRole('button', { name: 'Fotoğraf çek' }));
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Süresiz' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Yükle' }));

    expect(await screen.findByText('Yalnızca JPEG, PNG veya PDF dosyası yüklenebilir.')).toBeTruthy();
  });

  it('summarizes an uploaded document and lets it be changed', async () => {
    await renderCard({ ...srcSlot, current: sampleDocument('src', { validUntil: null }) as DocumentSlot['current'] });

    expect(screen.getByText('Yüklendi')).toBeTruthy();
    expect(screen.getByText('Geçerlilik: Süresiz')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Değiştir' }));
    expect(screen.getByRole('button', { name: 'Vazgeç' })).toBeTruthy();
  });

  it('switches to the summary when fresh data shows the document was uploaded', async () => {
    await useAuthStore.getState().setSession(sampleSession());
    const view = await renderWithQuery(<DocumentCard slot={srcSlot} canEdit onUploaded={jest.fn()} />);
    expect(screen.getByRole('button', { name: 'Fotoğraf çek' })).toBeTruthy();

    const uploaded = { ...srcSlot, current: sampleDocument('src') as DocumentSlot['current'] };
    await view.rerender(<DocumentCard slot={uploaded} canEdit onUploaded={jest.fn()} />);

    expect(screen.queryByRole('button', { name: 'Fotoğraf çek' })).toBeNull();
    expect(screen.getByText('Geçerlilik: 12.08.2031')).toBeTruthy();
  });

  it('shows why a document was rejected and asks for a new one', async () => {
    const rejected = sampleDocument('src', { status: 'rejected', rejectionReason: 'Fotoğraf bulanık.' });
    await renderCard({ ...srcSlot, current: rejected as DocumentSlot['current'] });

    expect(screen.getByText('Reddedildi')).toBeTruthy();
    expect(screen.getByText('Gerekçe: Fotoğraf bulanık.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Fotoğraf çek' })).toBeTruthy();
  });
});
