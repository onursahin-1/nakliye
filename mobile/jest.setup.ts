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

// Telefondaki davranışla aynı olsun diye React Native'in kendi FormData'sı kullanılır
// (dosyalar { uri, name, type } olarak eklenir; Node'un FormData'sı bunu metne çevirir).
// eslint-disable-next-line @typescript-eslint/no-require-imports
globalThis.FormData = require('react-native/Libraries/Network/FormData').default;
