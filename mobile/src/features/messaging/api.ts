import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { apiRequest } from '@/api/client';
import { buildPhotoForm } from '@/features/matching/api';
import type { PickedFile } from '@/features/onboarding/api';
import { withAccessToken } from '@/stores/authStore';

/** Backend sözleşmesi (UC-13). */
export type MessageView = {
  id: string;
  mine: boolean;
  sender: 'driver' | 'shipper';
  body: string;
  hasPhoto: boolean;
  sentAt: string;
  readAt: string | null;
};

export type Conversation = { jobId: string; readOnly: boolean; messages: MessageView[] };

export type SentMessage = { message: MessageView; paymentWarning: boolean };

export const MESSAGE_MAX = 2000;

/** Açık yazışma kısa aralıklarla yenilenir; ekran dışındayken yeni mesaj bildirimle (FR-16) haber verilir. */
const REFRESH_MS = 10_000;

const id = (value: string) => encodeURIComponent(value);

export function buildMessageForm(text: string, photo: PickedFile | null): FormData {
  const form = photo ? buildPhotoForm(photo) : new FormData();
  form.append('text', text);
  return form;
}

export const messagingApi = {
  get: (jobId: string) => withAccessToken((token) => apiRequest<Conversation>(`/jobs/${id(jobId)}/messages`, { token })),
  send: (jobId: string, text: string, photo: PickedFile | null) =>
    withAccessToken((token) => apiRequest<SentMessage>(`/jobs/${id(jobId)}/messages`, { method: 'POST', form: buildMessageForm(text, photo), token })),
};

const key = (jobId: string) => ['messaging', jobId] as const;

export function useConversation(jobId: string) {
  return useQuery({ queryKey: key(jobId), queryFn: () => messagingApi.get(jobId), refetchInterval: REFRESH_MS });
}

export function useSendMessage(jobId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ text, photo }: { text: string; photo: PickedFile | null }) => messagingApi.send(jobId, text, photo),
    onSuccess: () => client.invalidateQueries({ queryKey: key(jobId) }),
  });
}
