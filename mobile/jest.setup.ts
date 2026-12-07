// Testlerde cihazın güvenli deposu yerine bellek içi sahte depo kullanılır.
jest.mock('expo-secure-store', () => {
  const store = new Map<string, string>();
  return {
    getItemAsync: jest.fn((key: string) => Promise.resolve(store.get(key) ?? null)),
    setItemAsync: jest.fn((key: string, value: string) => {
      store.set(key, value);
      return Promise.resolve();
    }),
    deleteItemAsync: jest.fn((key: string) => {
      store.delete(key);
      return Promise.resolve();
    }),
  };
});

// Telefondaki FormData ile aynısı: React Native'in FormData'sı + Expo'nun yaması (expo/src/winter/runtime.native.ts).
// Dosya gönderim biçimi bununla ve Expo'nun form kodlayıcısıyla test edilir (uploadForm.test.ts).
/* eslint-disable @typescript-eslint/no-require-imports */
const { installFormDataPatch } = jest.requireActual('expo/src/winter/FormData');
const RNFormData = require('react-native/Libraries/Network/FormData').default;
installFormDataPatch(RNFormData);
globalThis.FormData = RNFormData;
/* eslint-enable @typescript-eslint/no-require-imports */

// expo-file-system'in File nesnesi yerel modül ister; testte aynı arayüzü (name, type, bytes) taklit eder.
jest.mock('expo-file-system', () => {
  class MockFile {
    uri: string;

    constructor(uri: string) {
      this.uri = uri;
    }

    get name() {
      return this.uri.split('/').pop() ?? '';
    }

    get type() {
      return this.uri.endsWith('.pdf') ? 'application/pdf' : 'image/jpeg';
    }

    bytes() {
      return Promise.resolve(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]));
    }
  }
  return { File: MockFile };
});

// Harita yerel modül ister; testte haritayı basit bir görünüm, animateToRegion'ı boş bir işlev olarak taklit eder.
jest.mock('react-native-maps', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const MapView = React.forwardRef((props: Record<string, unknown>, ref) => {
    React.useImperativeHandle(ref, () => ({ animateToRegion: jest.fn() }));
    return React.createElement(View, { testID: 'map', ...props });
  });
  MapView.displayName = 'MapView';
  const Marker = (props: Record<string, unknown>) => React.createElement(View, props);
  const Circle = (props: Record<string, unknown>) => React.createElement(View, { testID: 'map-circle', ...props });
  const Polyline = (props: Record<string, unknown>) => React.createElement(View, { testID: 'map-route', ...props });
  return { __esModule: true, default: MapView, Marker, Circle, Polyline };
});

// Bildirimler (FR-16): varsayılan olarak izin yok; testler gerektiğinde değiştirir.
jest.mock('expo-notifications', () => ({
  AndroidImportance: { HIGH: 4 },
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(() => Promise.resolve(null)),
  getPermissionsAsync: jest.fn(() => Promise.resolve({ granted: false, canAskAgain: false, status: 'denied' })),
  requestPermissionsAsync: jest.fn(() => Promise.resolve({ granted: false, canAskAgain: false, status: 'denied' })),
  getExpoPushTokenAsync: jest.fn(() => Promise.resolve({ type: 'expo', data: 'ExponentPushToken[test0123456789]' })),
  addNotificationReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  useLastNotificationResponse: jest.fn(() => undefined),
}));

// Konum: varsayılan olarak izin verilir ve Bursa/Nilüfer'de olunur; testler gerektiğinde değiştirir.
jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  requestForegroundPermissionsAsync: jest.fn(() => Promise.resolve({ granted: true, status: 'granted' })),
  getLastKnownPositionAsync: jest.fn(() => Promise.resolve({ coords: { latitude: 40.22, longitude: 28.95 } })),
  getCurrentPositionAsync: jest.fn(() => Promise.resolve({ coords: { latitude: 40.22, longitude: 28.95 } })),
}));

// Güvenli alan: testte sağlayıcı olmadan sıfır boşluk döner (kütüphanenin kendi taklidi).
jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
