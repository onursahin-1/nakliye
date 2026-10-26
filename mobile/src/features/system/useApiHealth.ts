import { useQuery } from '@tanstack/react-query';

import { ApiError, apiGetText } from '@/api/client';

export type ApiHealth = 'healthy' | 'unhealthy';

/**
 * Backend ve veritabanı ayakta mı? (/health/ready)
 * 503: API çalışıyor ama veritabanı veya dosya deposu hazır değil; bu "ulaşılamıyor" değildir.
 */
export function useApiHealth() {
  return useQuery({
    queryKey: ['system', 'health'],
    queryFn: async ({ signal }): Promise<ApiHealth> => {
      try {
        const body = await apiGetText('/health/ready', signal);
        return body === 'Healthy' ? 'healthy' : 'unhealthy';
      } catch (error) {
        if (error instanceof ApiError && error.status === 503) return 'unhealthy';
        throw error;
      }
    },
  });
}
