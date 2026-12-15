import { useLocalSearchParams } from 'expo-router';

import { JobDetailScreen } from '@/features/matching/JobDetailScreen';

/** UC-04 / UC-05 / UC-06: eşleşmiş iş. Taleplerim, ilan detayı ve talep listesi buraya yönlendirir. */
export default function IsRoute() {
  // puan: bildirimlerdeki yıldızdan gelinirse puanlama o yıldız seçili açılır.
  const { id, puan } = useLocalSearchParams<{ id: string; puan?: string }>();
  const stars = Number(puan);
  return <JobDetailScreen id={String(id)} initialStars={Number.isInteger(stars) && stars >= 1 && stars <= 5 ? stars : undefined} />;
}
