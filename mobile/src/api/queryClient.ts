import { QueryClient } from '@tanstack/react-query';

/** Sunucu verisinin önbelleği. Uygulama genelinde tek örnek kullanılır. */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: 1,
      },
    },
  });
}
