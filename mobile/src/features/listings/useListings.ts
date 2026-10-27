import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { listingsApi, type CreateListingInput, type District, type Province, type QuoteInput } from './api';

export const MY_LISTINGS_KEY = ['listings', 'mine'] as const;

/** 81 il ve ilçeleri; uygulama açık kaldıkça bir kez alınır. */
export function usePlaces() {
  const query = useQuery({ queryKey: ['places'], queryFn: listingsApi.places, staleTime: Infinity, gcTime: Infinity });
  return { ...query, findDistrict: (id: number | null) => findDistrict(query.data, id) };
}

export function findDistrict(provinces: Province[] | undefined, id: number | null): District | null {
  if (!provinces || id === null) return null;
  const province = provinces.find((p) => p.code === Math.floor(id / 100));
  return province?.districts.find((d) => d.id === id) ?? null;
}

/**
 * Mesafe ve önerilen fiyat. Navlun gönderilmez (pay telefonda hesaplanır); böylece her tuşta istek gitmez.
 * Konumlar değişirken önceki sonuç ekranda kalır.
 */
export function useQuote(input: Omit<QuoteInput, 'freight'> | null) {
  return useQuery({
    queryKey: ['listings', 'quote', input],
    queryFn: () => listingsApi.quote({ ...input!, freight: null }),
    enabled: input !== null,
    placeholderData: keepPreviousData,
    staleTime: 5 * 60_000,
  });
}

export function useMyListings(enabled: boolean) {
  return useQuery({ queryKey: MY_LISTINGS_KEY, queryFn: listingsApi.mine, enabled });
}

export function useCreateListing() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateListingInput) => listingsApi.create(input),
    onSuccess: () => client.invalidateQueries({ queryKey: MY_LISTINGS_KEY }),
  });
}
