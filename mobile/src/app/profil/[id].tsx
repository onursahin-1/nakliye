import { useLocalSearchParams } from 'expo-router';

import { ProfileScreen } from '@/features/profiles/ProfileScreen';

/** UC-15: kullanıcı profili. */
export default function ProfilRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ProfileScreen id={String(id)} />;
}
