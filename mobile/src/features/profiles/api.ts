import { useQuery } from '@tanstack/react-query';

import { apiRequest } from '@/api/client';
import type { DocumentType } from '@/features/onboarding/api';
import type { TrailerType } from '@/features/preferences/api';
import type { RatingProfile } from '@/features/ratings/api';
import { withAccessToken } from '@/stores/authStore';

/** Backend sözleşmesi (UC-15). Telefon ve plaka gelmez (NFR-03). */
export type Profile = {
  userId: string;
  displayName: string;
  role: 'driver' | 'shipper';
  memberSince: string;
  completedJobs: number;
  verifiedDocuments: DocumentType[];
  isNewMember: boolean;
  trailer: TrailerType | null;
  capacityTons: number | null;
  ratings: RatingProfile;
};

export const profileApi = {
  get: (userId: string) => withAccessToken((token) => apiRequest<Profile>(`/users/${encodeURIComponent(userId)}/profile`, { token })),
};

export function useProfile(userId: string) {
  return useQuery({ queryKey: ['profiles', userId], queryFn: () => profileApi.get(userId) });
}
