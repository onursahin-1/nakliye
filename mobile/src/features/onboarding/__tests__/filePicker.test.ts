import * as DocumentPicker from 'expo-document-picker';
import { ImageManipulator } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { MAX_FILE_BYTES, PickError, pickFile, pickPhoto, takePhoto } from '@/features/onboarding/filePicker';

jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg' },
  ImageManipulator: { manipulate: jest.fn() },
}));

/** Sahte görüntü işleme: boyutları verilen bir görsel ve yapılan küçültme kaydı. */
function fakeImage(width: number, height: number) {
  const resize = jest.fn();
  const saveAsync = jest.fn().mockResolvedValue({ uri: 'file:///cache/out.jpg', width, height });
  const image = { width, height, saveAsync };
  jest.mocked(ImageManipulator.manipulate).mockImplementation(() => {
    const context = {
      resize: (size: object) => {
        resize(size);
        return context;
      },
      renderAsync: () => Promise.resolve(image),
    };
    return context as never;
  });
  return { resize, saveAsync };
}

describe('filePicker', () => {
  afterEach(() => jest.clearAllMocks());

  it('shrinks large camera photos to 2000 px and saves them as JPEG', async () => {
    jest.mocked(ImagePicker.requestCameraPermissionsAsync).mockResolvedValue({ granted: true } as never);
    jest.mocked(ImagePicker.launchCameraAsync).mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///photo.heic' }] } as never);
    const { resize, saveAsync } = fakeImage(4032, 3024);

    const file = await takePhoto();

    expect(resize).toHaveBeenCalledWith({ width: 2000 });
    expect(saveAsync).toHaveBeenCalledWith({ compress: 0.8, format: 'jpeg' });
    expect(file).toEqual({ uri: 'file:///cache/out.jpg', name: 'belge.jpg', mimeType: 'image/jpeg' });
  });

  it('resizes portrait photos by height and leaves small ones alone', async () => {
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///p.jpg' }] } as never);

    const portrait = fakeImage(3000, 4000);
    await pickPhoto();
    expect(portrait.resize).toHaveBeenCalledWith({ height: 2000 });

    const small = fakeImage(1200, 900);
    await pickPhoto();
    expect(small.resize).not.toHaveBeenCalled();
  });

  it('explains a denied camera permission', async () => {
    jest.mocked(ImagePicker.requestCameraPermissionsAsync).mockResolvedValue({ granted: false } as never);

    await expect(takePhoto()).rejects.toBeInstanceOf(PickError);
    expect(ImagePicker.launchCameraAsync).not.toHaveBeenCalled();
  });

  it('returns null when the user cancels', async () => {
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({ canceled: true, assets: null } as never);
    jest.mocked(DocumentPicker.getDocumentAsync).mockResolvedValue({ canceled: true, assets: null } as never);

    await expect(pickPhoto()).resolves.toBeNull();
    await expect(pickFile()).resolves.toBeNull();
  });

  it('passes PDFs through and refuses files over 10 MB', async () => {
    const pdf = { uri: 'file:///src.pdf', name: 'src4.pdf', mimeType: 'application/pdf', size: 200_000 };
    jest.mocked(DocumentPicker.getDocumentAsync).mockResolvedValueOnce({ canceled: false, assets: [pdf] } as never);
    await expect(pickFile()).resolves.toEqual({ uri: pdf.uri, name: 'src4.pdf', mimeType: 'application/pdf' });

    jest.mocked(DocumentPicker.getDocumentAsync).mockResolvedValueOnce({
      canceled: false,
      assets: [{ ...pdf, size: MAX_FILE_BYTES + 1 }],
    } as never);
    await expect(pickFile()).rejects.toThrow('Dosya en fazla 10 MB olabilir.');
  });

  it('converts images picked from Files like photos', async () => {
    jest.mocked(DocumentPicker.getDocumentAsync).mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///scan.png', name: 'scan.png', mimeType: 'image/png', size: 100 }],
    } as never);
    fakeImage(800, 600);

    await expect(pickFile()).resolves.toMatchObject({ mimeType: 'image/jpeg' });
  });
});
