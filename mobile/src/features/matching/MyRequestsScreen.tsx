import { useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { ApiError } from '@/api/client';
import { money, windowText } from '@/features/listings/format';
import { FormLayout, TopBar } from '@/features/listings/ListingUi';
import { ErrorNote, Pill } from '@/ui/components';
import { ChevronRightIcon } from '@/ui/icons';
import { colors, radius } from '@/ui/theme';

import type { MyRequest } from './api';
import { REQUEST_STATUS, remainingText } from './matchingModel';
import { useMyRequests } from './useMatching';

/** Şoförün talepleri ve onaylanmış işleri (UC-04). */
export function MyRequestsScreen() {
  const router = useRouter();
  const mine = useMyRequests();
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const open = (request: MyRequest) =>
    request.jobId
      ? router.push({ pathname: '/is/[id]', params: { id: request.jobId } })
      : router.push({ pathname: '/pazar/[id]', params: { id: request.listingId } });

  return (
    <FormLayout>
      <TopBar title="Taleplerim" backLabel="Ana ekrana dön" onBack={back} />
      {mine.isPending ? <ActivityIndicator style={styles.top} color={colors.accent} /> : null}
      {mine.error ? <ErrorNote>{mine.error instanceof ApiError ? mine.error.message : 'Talepler yüklenemedi.'}</ErrorNote> : null}
      {mine.data?.length === 0 ? <Text style={[styles.muted, styles.top]}>Henüz bir ilana talep göndermedin. Yük pazarında bir ilan açıp “İşi al”a dokun.</Text> : null}
      <View style={styles.list}>
        {mine.data?.map((request) => <RequestRow key={request.id} request={request} onOpen={() => open(request)} />)}
      </View>
    </FormLayout>
  );
}

function noteOf(request: MyRequest): string {
  if (request.status === 'pending' && request.direction === 'shipperOffer') return `İşverenden teklif · ${remainingText(request.expiresAt)} · yanıtlamak için dokun`;
  if (request.status === 'pending') return remainingText(request.expiresAt);
  if (request.status === 'superseded') return 'İlan değişti; yeni koşullara bakıp yeniden gönderebilirsin.';
  return request.jobId ? 'İşi açmak için dokun' : '';
}

function RequestRow({ request, onOpen }: { request: MyRequest; onOpen: () => void }) {
  const route = request.route;
  const note = noteOf(request);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${route.pickupProvince} → ${route.deliveryProvince}`} onPress={onOpen} style={styles.card}>
      <View style={styles.flex}>
        <View style={styles.head}>
          <Text style={styles.route}>
            {route.pickupProvince} → {route.deliveryProvince}
          </Text>
          <Pill {...REQUEST_STATUS[request.status]} />
        </View>
        <Text style={styles.muted}>{request.companyName} · {windowText(route.pickupFrom, route.pickupTo)}</Text>
        <Text style={styles.payout}>{money(request.driverPayout)}</Text>
        {note ? <Text style={styles.muted}>{note}</Text> : null}
      </View>
      <ChevronRightIcon size={18} color={colors.textMuted} />
    </Pressable>
  );
}

/** Ana ekrandaki giriş kartı. */
export function MyRequestsEntry({ onOpen }: { onOpen: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Taleplerim" onPress={onOpen} style={[styles.card, styles.entry]}>
      <View style={styles.flex}>
        <Text style={styles.route}>Taleplerim</Text>
        <Text style={styles.muted}>Gönderdiğin talepler ve onaylanan işler</Text>
      </View>
      <ChevronRightIcon size={18} color={colors.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 4 },
  top: { marginTop: 24 },
  list: { marginTop: 20, gap: 10 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  entry: { marginTop: 12 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  route: { fontSize: 16, fontWeight: '600', color: colors.text },
  muted: { fontSize: 13, lineHeight: 18, color: colors.textMuted },
  payout: { fontSize: 17, fontWeight: '700', color: colors.success },
});
