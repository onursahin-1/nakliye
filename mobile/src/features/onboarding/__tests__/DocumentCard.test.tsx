import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { useState } from 'react';
import { Alert } from 'react-native';

import type { DocumentSlot } from '@/features/onboarding/api';
import { DocumentCard } from '@/features/onboarding/DocumentCard';
import { initialDraft, type Draft } from '@/features/onboarding/draftModel';
import { PickError, pickFile, pickPhoto, takePhoto } from '@/features/onboarding/filePicker';
import { sampleDocument, sampleOnboarding } from '@/test/fetchMock';

jest.mock('@/features/onboarding/filePicker', () => {
  const actual = jest.requireActual('@/features/onboarding/filePicker');
  return { ...actual, takePhoto: jest.fn(), pickPhoto: jest.fn(), pickFile: jest.fn() };
});

const photo = { uri: 'file:///cache/belge.jpg', name: 'belge.jpg', mimeType: 'image/jpeg' };
const pdf = { uri: 'file:///cache/src.pdf', name: 'src4.pdf', mimeType: 'application/pdf' };
const slots = sampleOnboarding().documents as DocumentSlot[];
const [licenseSlot, srcSlot, adrSlot] = slots;

/** Kart artık taslağı dışarıdan alıyor; testte ekranın yaptığı gibi durum tutulur. */
function Harness({ slot, uploadError }: { slot: DocumentSlot; uploadError?: string }) {
  const [draft, setDraft] = useState<Draft>(() => initialDraft(slot));
  return <DocumentCard slot={slot} draft={draft} onDraftChange={setDraft} canEdit uploadError={uploadError} />;
}

const dateInput = (title: string) => screen.getByLabelText(`${title} geçerlilik tarihi`);

describe('DocumentCard (UC-07 adım 5)', () => {
  afterEach(async () => {
    await cleanup();
    jest.clearAllMocks();
    jest.restoreAllMocks();
  });

  it('collects a date and both sides of the license, then marks it ready', async () => {
    jest.mocked(takePhoto).mockResolvedValue(photo);
    await render(<Harness slot={licenseSlot} />);

    expect(screen.getByText('Zorunlu')).toBeTruthy();
    expect(screen.getByText('Geçerlilik tarihini yaz, ön ve arka yüzü ekle.')).toBeTruthy();

    await fireEvent.changeText(dateInput('Sürücü belgesi (ehliyet)'), '12082031');
    expect(screen.getByText('Ön ve arka yüzün fotoğrafını ekle.')).toBeTruthy();

    await fireEvent.press(screen.getAllByRole('button', { name: 'Fotoğraf çek' })[0]);
    await screen.findByText('Ön yüz · Fotoğraf seçildi');
    await fireEvent.press(screen.getByRole('button', { name: 'Fotoğraf çek' }));
    await screen.findByText('Arka yüz · Fotoğraf seçildi');

    expect(screen.getByText('Hazır')).toBeTruthy();
    expect(screen.queryByText(/fotoğrafını ekle|tarihini yaz/)).toBeNull();
  });

  it('completes a two-digit year when leaving the date field', async () => {
    await render(<Harness slot={licenseSlot} />);
    const input = dateInput('Sürücü belgesi (ehliyet)');

    await fireEvent.changeText(input, '141235');
    await fireEvent(input, 'blur');

    expect(input.props.value).toBe('14.12.2035');
  });

  it('asks to finish an incomplete date only after leaving the field', async () => {
    await render(<Harness slot={licenseSlot} />);
    const input = dateInput('Sürücü belgesi (ehliyet)');

    await fireEvent.changeText(input, '1112');
    expect(screen.queryByText(/biçiminde tamamla/)).toBeNull();
    await fireEvent(input, 'blur');

    expect(screen.getByText('Tarihi GG.AA.YYYY biçiminde tamamla, ör. 12.08.2031.')).toBeTruthy();
  });

  it('warns about an expired date', async () => {
    await render(<Harness slot={licenseSlot} />);

    await fireEvent.changeText(dateInput('Sürücü belgesi (ehliyet)'), '01012020');

    expect(screen.getByText('Belgenin süresi geçmiş; geçerli bir belge yükle.')).toBeTruthy();
  });

  it('accepts SRC without an expiry date', async () => {
    jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => buttons?.[1].onPress?.());
    jest.mocked(pickFile).mockResolvedValue(pdf);
    await render(<Harness slot={srcSlot} />);

    await fireEvent.press(screen.getByRole('button', { name: 'Dosya seç' }));
    await screen.findByText('src4.pdf');
    expect(screen.getByText('Geçerlilik tarihini yaz ya da "Süresiz"i seç.')).toBeTruthy();

    await fireEvent.press(screen.getByRole('checkbox', { name: 'Süresiz' }));
    expect(screen.getByText('Hazır')).toBeTruthy();
  });

  it('offers gallery and files when choosing a file', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => buttons?.[0].onPress?.());
    jest.mocked(pickPhoto).mockResolvedValue(photo);
    await render(<Harness slot={srcSlot} />);

    await fireEvent.press(screen.getByRole('button', { name: 'Dosya seç' }));

    expect(alert.mock.calls[0][2]?.map((b) => b.text)).toEqual(['Galeriden fotoğraf', 'Dosyalardan (PDF veya görsel)', 'Vazgeç']);
    expect(await screen.findByText('Fotoğraf seçildi')).toBeTruthy();
  });

  it('lets an accidentally added second page be removed', async () => {
    jest.mocked(takePhoto).mockResolvedValue(photo);
    await render(<Harness slot={srcSlot} />);

    await fireEvent.press(screen.getByRole('button', { name: 'Fotoğraf çek' }));
    await fireEvent.press(await screen.findByRole('button', { name: '+ İkinci sayfa ekle' }));
    expect(screen.getByText('2. sayfa')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: '2. sayfa sayfasını kaldır' }));

    expect(screen.queryByText('2. sayfa')).toBeNull();
    expect(screen.getByText('Fotoğraf seçildi')).toBeTruthy();
    expect(screen.getByRole('button', { name: '+ İkinci sayfa ekle' })).toBeTruthy();
  });

  it('removes a picked second page entirely', async () => {
    jest.mocked(takePhoto).mockResolvedValue(photo);
    await render(<Harness slot={srcSlot} />);

    await fireEvent.press(screen.getByRole('button', { name: 'Fotoğraf çek' }));
    await fireEvent.press(await screen.findByRole('button', { name: '+ İkinci sayfa ekle' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Fotoğraf çek' }));
    await screen.findByText('2. sayfa · Fotoğraf seçildi');

    await fireEvent.press(screen.getByRole('button', { name: '2. sayfa dosyasını kaldır' }));

    expect(screen.queryByText(/2\. sayfa/)).toBeNull();
  });

  it('explains a denied camera permission', async () => {
    jest.mocked(takePhoto).mockRejectedValue(new PickError('Kamera izni verilmedi.'));
    await render(<Harness slot={srcSlot} />);

    await fireEvent.press(screen.getByRole('button', { name: 'Fotoğraf çek' }));

    expect(await screen.findByText('Kamera izni verilmedi.')).toBeTruthy();
  });

  it('stays quiet for an untouched optional document but offers to clear a started one', async () => {
    await render(<Harness slot={adrSlot} />);
    expect(screen.queryByText(/Geçerlilik tarihini yaz/)).toBeNull();

    await fireEvent.changeText(dateInput('ADR belgesi'), '14122035');
    expect(screen.getByText('Belgenin fotoğrafını ya da dosyasını ekle.')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Temizle' }));

    expect(dateInput('ADR belgesi').props.value).toBe('');
    expect(screen.queryByRole('button', { name: 'Temizle' })).toBeNull();
  });

  it('summarizes an uploaded document, and "Değiştir" can be cancelled', async () => {
    await render(<Harness slot={{ ...srcSlot, current: sampleDocument('src', { validUntil: null }) as DocumentSlot['current'] }} />);

    expect(screen.getByText('Yüklendi')).toBeTruthy();
    expect(screen.getByText('Geçerlilik: Süresiz')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Değiştir' }));
    expect(screen.getByRole('button', { name: 'Fotoğraf çek' })).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Vazgeç' }));
    expect(screen.getByText('Geçerlilik: Süresiz')).toBeTruthy();
  });

  it('shows why a document was rejected and asks for a new one', async () => {
    const rejected = sampleDocument('src', { status: 'rejected', rejectionReason: 'Fotoğraf bulanık.' });
    await render(<Harness slot={{ ...srcSlot, current: rejected as DocumentSlot['current'] }} />);

    expect(screen.getByText('Reddedildi')).toBeTruthy();
    expect(screen.getByText('Gerekçe: Fotoğraf bulanık.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Fotoğraf çek' })).toBeTruthy();
  });

  it('shows the upload error for this document', async () => {
    await render(<Harness slot={srcSlot} uploadError="Yalnızca JPEG, PNG veya PDF dosyası yüklenebilir." />);

    expect(screen.getByText('Yalnızca JPEG, PNG veya PDF dosyası yüklenebilir.')).toBeTruthy();
  });

  it('switches to the summary when fresh data shows the document was uploaded', async () => {
    const view = await render(<Harness slot={srcSlot} />);
    expect(screen.getByRole('button', { name: 'Fotoğraf çek' })).toBeTruthy();

    await view.rerender(<Harness slot={{ ...srcSlot, current: sampleDocument('src') as DocumentSlot['current'] }} />);

    await waitFor(() => expect(screen.queryByRole('button', { name: 'Fotoğraf çek' })).toBeNull());
    expect(screen.getByText('Geçerlilik: 12.08.2031')).toBeTruthy();
  });
});
