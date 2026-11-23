import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { listingsApi, type CreateListingInput, type District, type Province, type QuoteInput, type ReviseListingInput } from './api';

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

/** UC-09: düzenleme ve iptalden sonra "İlanlarım" ve ilanın talep listesi yeniden okunur. */
export function useReviseListing(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: ReviseListingInput) => listingsApi.revise(id, input),
    onSuccess: () => Promise.all([client.invalidateQueries({ queryKey: MY_LISTINGS_KEY }), client.invalidateQueries({ queryKey: ['matching', 'listingRequests', id] })]),
  });
}

export function useCancelListing(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (reason: string) => listingsApi.cancel(id, reason),
    onSuccess: () => Promise.all([client.invalidateQueries({ queryKey: MY_LISTINGS_KEY }), client.invalidateQueries({ queryKey: ['matching', 'listingRequests', id] })]),
  });
}
