import { useLocalSearchParams } from 'expo-router';

import { CandidatesScreen } from '@/features/matching/CandidatesScreen';

/** UC-10: işverenin ilanına uyan şoförler. */
export default function IlanSoforlerRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <CandidatesScreen listingId={String(id)} />;
}
