import { focusManager, QueryClient } from '@tanstack/react-query';
import { AppState } from 'react-native';

/**
 * Uygulama arka plandan öne gelince eskimiş sorgular yeniden sorulur
 * (ör. yönetici başvuruyu onayladıysa durum ekranı kendiliğinden güncellenir).
 */
focusManager.setEventListener((handleFocus) => {
  const subscription = AppState.addEventListener('change', (state) => handleFocus(state === 'active'));
  return () => subscription.remove();
});

/** Sunucu verisinin önbelleği. Uygulama genelinde tek örnek kullanılır. */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: 1,
      },
      // H24: bağlantı yokken işlemler duraklatılıp sonsuza dek "yükleniyor"da kalmasın; denenir ve
      // "sunucuya ulaşılamıyor" hatası gösterilir (şoför adımları ayrıca çevrimdışı kuyruğa girer).
      mutations: { networkMode: 'always' },
    },
  });
}
