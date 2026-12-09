import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/ui/Text';
import { ApiError } from '@/api/client';
import { ErrorNote, PrimaryButton, SecondaryButton, TextField } from '@/ui/components';
import { colors } from '@/ui/theme';

import type { ListingView } from './api';
import { CANCEL_REASON_MAX, cancelReasonProblem } from './editModel';
import { Card, SectionTitle } from './ListingUi';
import { useCancelListing } from './useListings';

/** UC-09: yayındaki, eşleşmemiş ilanda "Düzenle" ve gerekçeli "İptal et". Eşleşmiş ilanda görünmez (1a). */
export function ListingActions({ listing }: { listing: ListingView }) {
  const router = useRouter();
  const [cancelling, setCancelling] = useState(false);
  if (listing.status !== 'published') return null;
  return (
    <Card>
      <SectionTitle>İLANI YÖNET</SectionTitle>
      {cancelling ? (
        <CancelForm id={listing.id} onClose={() => setCancelling(false)} />
      ) : (
        <View style={styles.gap}>
          <Text style={styles.text}>Tarihi, yükü ya da navlunu değiştirebilirsin. Talep gönderen şoförlerden yeniden onay istenir.</Text>
          <PrimaryButton label="Düzenle" onPress={() => router.push({ pathname: '/ilan/duzenle/[id]', params: { id: listing.id } })} />
          <SecondaryButton label="İlanı iptal et" onPress={() => setCancelling(true)} />
        </View>
      )}
    </Card>
  );
}

function CancelForm({ id, onClose }: { id: string; onClose: () => void }) {
  const cancel = useCancelListing(id);
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);
  const problem = cancelReasonProblem(reason);
  const submit = () => {
    setTried(true);
    if (!problem) cancel.mutate(reason.trim(), { onSuccess: onClose });
  };
  return (
    <View style={styles.gap}>
      <Text style={styles.text}>İlan yük pazarından kalkar; talep gönderen şoförlere gerekçen gösterilir. Bu geri alınamaz.</Text>
      <TextField label="İptal gerekçesi" value={reason} onChangeText={setReason} multiline maxLength={CANCEL_REASON_MAX} error={tried ? problem : null} />
      {cancel.error ? <ErrorNote>{cancel.error instanceof ApiError ? cancel.error.message : 'İlan iptal edilemedi. Tekrar dene.'}</ErrorNote> : null}
      <PrimaryButton label="İlanı iptal et" loading={cancel.isPending} onPress={submit} />
      <SecondaryButton label="Vazgeç" disabled={cancel.isPending} onPress={onClose} />
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 8 },
  text: { fontSize: 14, lineHeight: 20, color: colors.textSecondary },
});
