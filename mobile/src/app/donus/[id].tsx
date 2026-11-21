import { useLocalSearchParams } from 'expo-router';

import { ReturnLoadsScreen } from '@/features/market/ReturnLoadsScreen';

/** UC-11: işin dönüş yükleri. */
export default function DonusRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ReturnLoadsScreen jobId={String(id)} />;
}
