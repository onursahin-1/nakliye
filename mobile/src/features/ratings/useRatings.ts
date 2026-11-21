import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { type RatingInput, ratingApi } from './api';

const jobRatingKey = (jobId: string) => ['ratings', 'job', jobId] as const;
const profileKey = (userId: string) => ['ratings', 'profile', userId] as const;

/** İş tamamlanmadan puanlama durumu sorulmaz. */
export function useJobRating(jobId: string, enabled = true) {
  return useQuery({ queryKey: jobRatingKey(jobId), queryFn: () => ratingApi.forJob(jobId), enabled });
}

/** Gönderince sunucunun döndürdüğü güncel durum ekrana yazılır; karşı tarafın profil özeti yenilenir. */
export function useGiveRating(jobId: string, rateeId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: RatingInput) => ratingApi.give(jobId, input),
    onSuccess: (rating) => {
      client.setQueryData(jobRatingKey(jobId), rating);
      void client.invalidateQueries({ queryKey: profileKey(rateeId) });
    },
  });
}

export function useRatingProfile(userId: string, enabled = true) {
  return useQuery({ queryKey: profileKey(userId), queryFn: () => ratingApi.profile(userId), enabled });
}
