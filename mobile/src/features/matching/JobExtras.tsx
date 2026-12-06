import { StyleSheet, View } from 'react-native';

import { Text } from '@/ui/Text';
import { dateTime, money } from '@/features/listings/format';
import { Card, Divider, Row, SectionTitle } from '@/features/listings/ListingUi';
import { colors, radius } from '@/ui/theme';

import type { Job } from './api';

const BEFORE_DELIVERY: Job['status'][] = ['matched', 'loaded', 'inTransit'];

/** UC-12 adım 1 ve 3a: varış ve gecikme bilgisi iki tarafa da iş ekranının üstünde görünür. */
export function ProgressNotes({ job }: { job: Job }) {
  const arrived = job.status === 'matched' && job.arrivedAtPickupAt ? job.arrivedAtPickupAt : null;
  const delayed = BEFORE_DELIVERY.includes(job.status) && job.estimatedArrivalAt ? job.estimatedArrivalAt : null;
  if (!arrived && !delayed) return null;
  return (
    <View style={styles.notes}>
      {arrived ? <Text style={styles.note}>Şoför yükleme noktasında · {dateTime(arrived)}</Text> : null}
      {delayed ? (
        <View accessibilityRole="alert" style={styles.delay}>
          <Text style={styles.delayTitle}>Gecikme: tahmini varış {dateTime(delayed)}</Text>
          {job.delayReason ? <Text style={styles.note}>{job.delayReason}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

export type Receipt = { number: string; issuedAt: string; freight: number; platformFee: number; toDriver: number; refunded: number };

/**
 * UC-05 adım 5: iş tamamlanınca iki tarafa makbuz. İtirazla biten işte yöneticinin kararındaki tutarlar kullanılır
 * (işverene iadede platform payı alınmaz).
 */
export function receiptOf(job: Job): Receipt | null {
  if (job.status !== 'completed') return null;
  const decided = job.dispute?.status === 'resolved' ? job.dispute : null;
  const toDriver = decided ? (decided.driverAmount ?? 0) : job.driverPayout;
  const refunded = decided ? (decided.shipperRefund ?? 0) : 0;
  return {
    number: `NK-${job.id.replaceAll('-', '').slice(0, 10).toUpperCase()}`,
    issuedAt: job.statusChangedAt,
    freight: job.freight,
    platformFee: Math.round((job.freight - toDriver - refunded) * 100) / 100,
    toDriver,
    refunded,
  };
}

export function ReceiptCard({ receipt }: { receipt: Receipt }) {
  return (
    <Card>
      <SectionTitle>MAKBUZ</SectionTitle>
      <Row label="Makbuz no" value={receipt.number} />
      <Row label="Tarih" value={dateTime(receipt.issuedAt)} />
      <Divider />
      <Row label="Navlun" value={money(receipt.freight)} />
      <Row label="Platform payı" value={`−${money(receipt.platformFee)}`} />
      {receipt.refunded > 0 ? <Row label="İşverene iade" value={`−${money(receipt.refunded)}`} /> : null}
      <Divider />
      <Row label="Şoföre aktarılan" value={money(receipt.toDriver)} strong tone="success" />
      <Text style={styles.small}>Ödeme simüle edilir; gerçek para hareketi yoktur (ders projesi).</Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  notes: { gap: 8 },
  note: { fontSize: 14, lineHeight: 20, color: colors.textSecondary },
  delay: { padding: 12, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.accent, backgroundColor: colors.accentSoft, gap: 4 },
  delayTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  small: { marginTop: 6, fontSize: 12, color: colors.textMuted },
});
