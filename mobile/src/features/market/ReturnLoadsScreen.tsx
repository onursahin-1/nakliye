import { useLocalSearchParams, useRouter } from 'expo-router';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Text } from '@/ui/Text';
import { ApiError } from '@/api/client';
import { FormLayout, TopBar } from '@/features/listings/ListingUi';
import { ErrorNote, SecondaryButton } from '@/ui/components';
import { colors, radius } from '@/ui/theme';

import { MarketCard } from './MarketCard';
import { useReturnLoads } from './useMarket';

/**
 * UC-11: devam eden işin teslim noktasından çıkan, teslimden sonra yüklenecek ve şoföre uyan ilanlar.
 * Uzaklıklar teslim noktasına göredir; ilana dokununca UC-03'ün ilan detayı açılır (adım 4).
 */
export function ReturnLoadsScreen({ jobId }: { jobId: string }) {
  const router = useRouter();
  const { lat, lng, to } = useLocalSearchParams<{ lat?: string; lng?: string; to?: string }>();
  const loads = useReturnLoads(jobId);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const open = (id: string) => router.push({ pathname: '/pazar/[id]', params: { id, ...(lat && lng ? { originLat: lat, originLng: lng } : {}) } });
  const items = loads.data ?? [];

  return (
    <FormLayout>
      <TopBar title="Dönüş yükleri" backLabel="İşe dön" onBack={back} />
      <Text style={styles.lead}>{to ? `${to} çevresinden, teslimden sonra yüklenecek ve sana uyan ilanlar.` : 'Teslim noktasının çevresinden, teslimden sonra yüklenecek ve sana uyan ilanlar.'}</Text>
      {loads.isPending ? <ActivityIndicator style={styles.top} color={colors.accent} /> : null}
      {loads.error ? <ErrorNote>{loads.error instanceof ApiError ? loads.error.message : 'Dönüş yükleri yüklenemedi.'}</ErrorNote> : null}
      {loads.isSuccess && items.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.title}>Şu an uygun dönüş yükü yok</Text>
          <Text style={styles.muted}>Aracına ve tercihlerine uyan yeni bir ilan yayınlanınca bildirim alırsın. Bildirim izni kapalıysa telefonunun ayarlarından açabilirsin.</Text>
          <SecondaryButton label="Yük pazarına git" onPress={() => router.push('/pazar')} />
        </View>
      ) : null}
      <View style={styles.list}>
        {items.map((listing) => (
          <MarketCard key={listing.id} listing={listing} onPress={() => open(listing.id)} />
        ))}
      </View>
    </FormLayout>
  );
}

const styles = StyleSheet.create({
  top: { marginTop: 24 },
  lead: { marginTop: 12, fontSize: 14, lineHeight: 20, color: colors.textMuted },
  list: { marginTop: 16, gap: 10 },
  empty: { marginTop: 16, gap: 8, padding: 16, borderRadius: radius.lg, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.inputBorder },
  title: { fontSize: 16, fontWeight: '600', color: colors.text },
  muted: { fontSize: 13, lineHeight: 18, color: colors.textMuted },
});
