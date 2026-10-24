import { useQuery } from '@tanstack/react-query'

import { apiGetText } from '../../api/client'

/** Backend ve veritabanı ayakta mı? (/health/ready) */
export function useApiHealth() {
  return useQuery({
    queryKey: ['system', 'health'],
    queryFn: async ({ signal }) => (await apiGetText('/health/ready', signal)) === 'Healthy',
  })
}
