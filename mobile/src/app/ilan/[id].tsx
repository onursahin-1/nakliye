import { useLocalSearchParams } from 'expo-router';

import { ListingDetailScreen } from '@/features/listings/ListingDetailScreen';

export default function IlanRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ListingDetailScreen id={String(id)} />;
}
