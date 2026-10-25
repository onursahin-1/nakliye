import { buildUploadForm } from '@/features/onboarding/api';

// Telefondaki fetch'in (expo/fetch) formu gövdeye çeviren gerçek kodu.
const { convertFormDataAsync } = jest.requireActual('expo/src/winter/fetch/convertFormData');

const boundary = '----ExpoFetchFormBoundary0000000000000000';

describe('upload form (Expo fetch uyumluluğu)', () => {
  it('encodes picked files as multipart parts with file names', async () => {
    const form = buildUploadForm('2031-08-12', [
      { uri: 'file:///cache/ImageManipulator/on.jpg', name: 'belge.jpg', mimeType: 'image/jpeg' },
      { uri: 'file:///cache/ImageManipulator/arka.jpg', name: 'belge.jpg', mimeType: 'image/jpeg' },
    ]);

    const { body } = await convertFormDataAsync(form, boundary);
    const text = new TextDecoder().decode(body);

    expect(text).toContain('content-disposition: form-data; name="validUntil"\r\n\r\n2031-08-12');
    expect(text).toContain('content-disposition: form-data; name="files"; filename="on.jpg"');
    expect(text).toContain('content-disposition: form-data; name="files"; filename="arka.jpg"');
    expect(text).toContain('content-type: image/jpeg');
  });

  it('documents why the old React Native style failed on the phone', async () => {
    const form = new FormData();
    form.append('files', { uri: 'file:///x.jpg', name: 'x.jpg', type: 'image/jpeg' } as unknown as Blob);

    await expect(convertFormDataAsync(form, boundary)).rejects.toThrow('Unsupported FormDataPart implementation');
  });

  it('leaves out the date when the document has none', async () => {
    const form = buildUploadForm(null, [{ uri: 'file:///cache/src.pdf', name: 'src.pdf', mimeType: 'application/pdf' }]);

    const text = new TextDecoder().decode((await convertFormDataAsync(form, boundary)).body);

    expect(text).not.toContain('validUntil');
    expect(text).toContain('content-type: application/pdf');
  });
});
