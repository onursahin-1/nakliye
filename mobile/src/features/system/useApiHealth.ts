import { useQuery } from '@tanstack/react-query';

import { apiGetText } from '@/api/client';

export type ApiHealth = 'healthy' | 'unhealthy';

/** Backend ve veritabanı ayakta mı? (/health/ready) */
export function useApiHealth() {
  return useQuery({
    queryKey: ['system', 'health'],
    queryFn: async ({ signal }): Promise<ApiHealth> => {
      const body = await apiGetText('/health/ready', signal);
      return body === 'Healthy' ? 'healthy' : 'unhealthy';
    },
  });
}
