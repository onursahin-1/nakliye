import { keepPreviousData, useQuery } from '@tanstack/react-query';
import * as Location from 'expo-location';
import { useEffect, useState } from 'react';

import type { Province } from '@/features/listings/api';

import { marketApi, type Coordinates } from './api';
import { nearestDistrict, placeOf, type Place } from './searchModel';

export function useMarketSearch(params: Record<string, string> | null) {
  return useQuery({
    queryKey: ['market', 'search', params],
    queryFn: () => marketApi.search(params!),
    enabled: params !== null,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
}

/** UC-11 adım 2–3. */
export function useReturnLoads(jobId: string) {
  return useQuery({ queryKey: ['market', 'returnLoads', jobId], queryFn: () => marketApi.returnLoads(jobId) });
}

export function useMarketDetail(id: string, origin: Coordinates | null) {
  return useQuery({ queryKey: ['market', 'detail', id, origin], queryFn: () => marketApi.detail(id, origin) });
}

export type StartPlace = { status: 'locating' } | { status: 'ready'; place: Place } | { status: 'denied' };

/**
 * UC-03 adım 1: izin verilirse telefonun konumu başlangıç olur ve en yakın ilçenin adıyla yazılır.
 * İzin yoksa ya da konum alınamazsa şoför il/ilçe seçer (1a).
 */
export function useStartPlace(provinces: Province[] | undefined): StartPlace {
  const [state, setState] = useState<StartPlace>({ status: 'locating' });

  useEffect(() => {
    if (!provinces) return;
    let cancelled = false;
    const locate = async () => {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) return null;
      const known = await Location.getLastKnownPositionAsync();
      return known ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
    };
    locate()
      .then((position) => {
        if (cancelled) return;
        const district = position ? nearestDistrict(provinces, position.coords) : null;
        if (!position || !district) {
          setState({ status: 'denied' });
          return;
        }
        setState({ status: 'ready', place: { ...placeOf(district, 'gps'), latitude: position.coords.latitude, longitude: position.coords.longitude } });
      })
      .catch(() => {
        if (!cancelled) setState({ status: 'denied' });
      });
    return () => {
      cancelled = true;
    };
  }, [provinces]);

  return state;
}
