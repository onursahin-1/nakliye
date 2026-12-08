import { useLocalSearchParams } from 'expo-router';

import { MarketDetailScreen } from '@/features/market/MarketDetailScreen';

/** Başlangıç konumu listeden gelir; yükleme yerine uzaklık bununla hesaplanır. */
export default function PazarIlanRoute() {
  const { id, originLat, originLng } = useLocalSearchParams<{ id: string; originLat?: string; originLng?: string }>();
  const latitude = Number(originLat);
  const longitude = Number(originLng);
  const origin = originLat && originLng && Number.isFinite(latitude) && Number.isFinite(longitude) ? { latitude, longitude } : null;
  return <MarketDetailScreen id={String(id)} origin={origin} />;
}
