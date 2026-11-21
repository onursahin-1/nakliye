import { useLocalSearchParams } from 'expo-router';

import { ChatScreen } from '@/features/messaging/ChatScreen';

/** UC-13: işin yazışması. */
export default function MesajlarRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ChatScreen jobId={String(id)} />;
}
