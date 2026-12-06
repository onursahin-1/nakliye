/** expo-router'ın testlerde kullanılan kısmı: gezinme çağrıları kaydedilir, Redirect hedefi metin olarak çizilir. */
export const router = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), dismissTo: jest.fn(), canGoBack: jest.fn(() => false) };

/** useLocalSearchParams'ın döndüreceği değerler; testte doldurulur. */
export const routeParams: Record<string, string> = {};

export function expoRouterMock() {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    useRouter: () => router,
    useLocalSearchParams: () => routeParams,
    Redirect: ({ href }: { href: string }) => <Text>{`redirect:${href}`}</Text>,
  };
}
