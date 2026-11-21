import { useLocalSearchParams } from 'expo-router';

import { JobDetailScreen } from '@/features/matching/JobDetailScreen';

/** UC-04 / UC-05 / UC-06: eşleşmiş iş. Taleplerim, ilan detayı ve talep listesi buraya yönlendirir. */
export default function IsRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <JobDetailScreen id={String(id)} />;
}
