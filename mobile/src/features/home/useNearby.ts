import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { listingsApi } from '@/features/listings/api';
import { defaultSearch, toParams, type DateRange } from '@/features/market/searchModel';
import { useMarketSearch, useStartPlace } from '@/features/market/useMarket';

/** Ana ekranda aranan yarıçap (km). */
export const HOME_RADIUS_KM = 100;

/**
 * Ana ekrandaki "Sana yakın" listesi: telefonun konumu çevresinde, tercihlere uyan ilanlar.
 * Yalnızca onaylı şoförde çalışır; diğerlerinde konum izni istenmez.
 */
export function useNearbyLoads(enabled: boolean, range: DateRange) {
  const places = useQuery({ queryKey: ['places'], queryFn: listingsApi.places, staleTime: Infinity, gcTime: Infinity, enabled });
  const start = useStartPlace(enabled ? places.data : undefined);
  const [now] = useState(() => new Date());
  const origin = start.status === 'ready' ? start.place : null;
  const params = enabled ? toParams({ ...defaultSearch(), origin, radiusKm: HOME_RADIUS_KM, range }, now) : null;
  const results = useMarketSearch(params);
  return { start, origin, results, now };
}
