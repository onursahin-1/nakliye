import { useLocalSearchParams } from 'expo-router';

import { EditListingScreen } from '@/features/listings/EditListingScreen';

/** UC-09: işverenin yayındaki ilanını düzenlemesi. */
export default function IlanDuzenleRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <EditListingScreen id={String(id)} />;
}
