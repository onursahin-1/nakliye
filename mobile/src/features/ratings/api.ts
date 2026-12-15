import { apiRequest } from '@/api/client';
import { withAccessToken } from '@/stores/authStore';

/** Backend sözleşmesi (UC-06). */
export type RatingView = {
  id: string;
  overall: number;
  timeliness: number;
  communication: number;
  reliability: number;
  comment: string | null;
  createdAt: string;
};

/**
 * Bir işin puanlama durumu. `received` karşı tarafın puanıdır; kullanıcı kendi puanını verene ya da süre
 * dolana kadar sunucu bunu boş gönderir.
 */
export type JobRating = {
  canRate: boolean;
  deadline: string | null;
  given: RatingView | null;
  received: RatingView | null;
};

export type RatingInput = {
  overall: number;
  timeliness: number;
  communication: number;
  reliability: number;
  comment: string | null;
};

export type RatingProfile = {
  userId: string;
  displayName: string;
  role: 'driver' | 'shipper';
  average: number | null;
  count: number;
  timeliness: number | null;
  communication: number | null;
  reliability: number | null;
  comments: { overall: number; comment: string; createdAt: string }[];
  /** 1–5 yıldız alan puan sayıları (yorumsuzlar dahil). Eski sunucu göndermez. */
  distribution?: number[];
};

const id = (value: string) => encodeURIComponent(value);

export const ratingApi = {
  forJob: (jobId: string) => withAccessToken((token) => apiRequest<JobRating>(`/jobs/${id(jobId)}/rating`, { token })),
  give: (jobId: string, input: RatingInput) =>
    withAccessToken((token) => apiRequest<JobRating>(`/jobs/${id(jobId)}/rating`, { method: 'POST', body: input, token })),
  profile: (userId: string) => withAccessToken((token) => apiRequest<RatingProfile>(`/users/${id(userId)}/ratings`, { token })),
};
