import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/ui/Text';
import { ApiError } from '@/api/client';
import { dateTime } from '@/features/listings/format';
import { Card, SectionTitle } from '@/features/listings/ListingUi';
import { PickError, pickPhoto, takePhoto } from '@/features/onboarding/filePicker';
import type { PickedFile } from '@/features/onboarding/api';
import { ErrorNote, PrimaryButton, SecondaryButton, TextField } from '@/ui/components';
import { colors, radius } from '@/ui/theme';

import type { DisputeReason, Job } from './api';
import { DelayForm } from './DelayForm';
import { DisputeStep, DisputeSummary } from './DisputePanel';
import { OFFLINE_LABELS, type QueuedStep, useOfflineQueue, withPendingSteps } from './offlineQueue';
import { type DeliveryAction, useDeliveryStep } from './useMatching';
import { Tappable } from '@/ui/Tappable';

type Role = 'driver' | 'shipper';
type Run = (action: DeliveryAction) => void;

const REASONS: { value: DisputeReason; label: string }[] = [
  { value: 'missingOrDamaged', label: 'Eksik ya da hasarlı' },
  { value: 'delay', label: 'Gecikme' },
  { value: 'paymentDisagreement', label: 'Ücret anlaşmazlığı' },
  { value: 'other', label: 'Diğer' },
];

function errorText(error: unknown): string {
  if (error instanceof ApiError || error instanceof PickError) return error.message;
  return 'İşlem tamamlanamadı. Tekrar dene.';
}

/** UC-05 ve UC-12: işin durumuna ve kullanıcının rolüne göre sıradaki adım. */
export function JobActions({ job: serverJob, role }: { job: Job; role: Role }) {
  const step = useDeliveryStep(serverJob.id);
  const pending = usePendingSteps(serverJob.id);
  // UC-12 4a: cihazda bekleyen adımlar uygulanmış gibi gösterilir; şoför sıradaki adıma geçebilir.
  const job = withPendingSteps(serverJob, pending);
  const [pickError, setPickError] = useState<unknown>(null);
  const run: Run = (action) => {
    setPickError(null);
    step.mutate(action);
  };
  const withPhoto = (kind: 'loaded' | 'delivered', source: () => Promise<PickedFile | null>) => () => {
    setPickError(null);
    source()
      .then((photo) => (photo ? step.mutate({ kind, photo }) : undefined))
      .catch(setPickError);
  };

  return (
    <Card>
      <SectionTitle>SIRADAKİ ADIM</SectionTitle>
      <OfflineNote jobId={job.id} pending={pending} />
      {step.error || pickError ? <ErrorNote>{errorText(step.error ?? pickError)}</ErrorNote> : null}
      {job.status === 'disputed' && job.dispute?.status === 'open' ? (
        <DisputeStep dispute={job.dispute} role={role} busy={step.isPending} run={run} version={job.events.length} />
      ) : role === 'driver' ? (
        <DriverStep job={job} busy={step.isPending} run={run} withPhoto={withPhoto} />
      ) : (
        <ShipperStep job={job} busy={step.isPending} run={run} />
      )}
    </Card>
  );
}

const EMPTY: QueuedStep[] = [];

function usePendingSteps(jobId: string): QueuedStep[] {
  const items = useOfflineQueue((state) => state.items);
  const mine = items.filter((item) => item.jobId === jobId);
  return mine.length > 0 ? mine : EMPTY;
}

/** UC-12 4a: bekleyen adımlar ve sunucunun reddettiği çevrimdışı adım. */
function OfflineNote({ jobId, pending }: { jobId: string; pending: QueuedStep[] }) {
  const failure = useOfflineQueue((state) => state.failures.find((item) => item.jobId === jobId));
  const dismiss = useOfflineQueue((state) => state.dismiss);
  if (failure) {
    return (
      <View style={styles.gap}>
        <ErrorNote>{`Bağlantı yokken kaydettiğin "${OFFLINE_LABELS[failure.kind]}" adımı gönderilemedi: ${failure.message}`}</ErrorNote>
        <SecondaryButton label="Tamam" onPress={() => dismiss(jobId)} />
      </View>
    );
  }
  if (pending.length === 0) return null;
  const names = pending.map((item) => `${OFFLINE_LABELS[item.kind]} (${dateTime(item.occurredAt)})`).join(', ');
  return (
    <View accessibilityRole="alert" style={styles.offline}>
      <Text style={styles.offlineText}>{`Bağlantı yok. Cihazda bekleyen adımlar: ${names}. Bağlantı gelince bu saatlerle gönderilecek.`}</Text>
    </View>
  );
}

type PhotoStarter = (kind: 'loaded' | 'delivered', source: () => Promise<PickedFile | null>) => () => void;

function PhotoButtons({ kind, label, busy, withPhoto }: { kind: 'loaded' | 'delivered'; label: string; busy: boolean; withPhoto: PhotoStarter }) {
  return (
    <View style={styles.gap}>
      <Text style={styles.text}>{label}</Text>
      <PrimaryButton label="Fotoğraf çek" loading={busy} onPress={withPhoto(kind, takePhoto)} />
      <SecondaryButton label="Galeriden seç" disabled={busy} onPress={withPhoto(kind, pickPhoto)} />
    </View>
  );
}

type StepProps = { job: Job; busy: boolean; run: Run; withPhoto: PhotoStarter };

/** UC-12: teslimden önceki her adımda "Gecikme bildir" de açılır (3a). */
function DriverStep(props: StepProps) {
  const [delaying, setDelaying] = useState(false);
  const { job, busy, run } = props;
  if (delaying) {
    return (
      <DelayForm
        busy={busy}
        onCancel={() => setDelaying(false)}
        onSubmit={(estimatedArrival, reason) => {
          run({ kind: 'delay', estimatedArrival, reason });
          setDelaying(false);
        }}
      />
    );
  }
  const before = job.status === 'matched' || job.status === 'loaded' || job.status === 'inTransit';
  return (
    <View style={styles.gap}>
      <DriverMainStep {...props} />
      {before ? <SecondaryButton label="Gecikme bildir" disabled={busy} onPress={() => setDelaying(true)} /> : null}
    </View>
  );
}

function DriverMainStep({ job, busy, run, withPhoto }: StepProps) {
  switch (job.status) {
    case 'matched':
      return <BeforeLoading job={job} busy={busy} run={run} withPhoto={withPhoto} />;
    case 'loaded':
      return <PrimaryButton label="Yola çıktım" loading={busy} onPress={() => run({ kind: 'inTransit' })} />;
    case 'inTransit':
      return <PhotoButtons kind="delivered" label="Teslim edince teslim fotoğrafını ekle." busy={busy} withPhoto={withPhoto} />;
    case 'delivered':
      return <DriverDelivered job={job} busy={busy} run={run} />;
    default:
      return <Closed job={job} />;
  }
}

/** UC-12 adım 1–2: önce "Yükleme noktasındayım", yükleme bitince fotoğraf. */
function BeforeLoading({ job, busy, run, withPhoto }: StepProps) {
  if (!job.arrivedAtPickupAt) {
    return (
      <View style={styles.gap}>
        <PrimaryButton label="Yükleme noktasındayım" loading={busy} onPress={() => run({ kind: 'arrived' })} />
        <Text style={styles.text}>İşverene vardığın bildirilir. Yükleme bitince fotoğrafla işaretleyeceksin.</Text>
        <SecondaryButton label="Yükleme bitti, fotoğraf ekle" disabled={busy} onPress={withPhoto('loaded', takePhoto)} />
      </View>
    );
  }
  return <PhotoButtons kind="loaded" label="Yükleme bitince yüklenmiş aracın fotoğrafını ekle." busy={busy} withPhoto={withPhoto} />;
}

/** UC-14: teslimden sonra şoför de itiraz açabilir (ör. ödeme anlaşmazlığı). */
function DriverDelivered({ job, busy, run }: { job: Job; busy: boolean; run: Run }) {
  const [disputing, setDisputing] = useState(false);
  if (disputing) return <DisputeForm busy={busy} run={run} onCancel={() => setDisputing(false)} />;
  return (
    <View style={styles.gap}>
      <Text style={styles.text}>İşverenin onayı bekleniyor. {autoConfirmText(job)}</Text>
      <SecondaryButton label="Sorun var, itiraz et" disabled={busy} onPress={() => setDisputing(true)} />
    </View>
  );
}

function autoConfirmText(job: Job): string {
  return job.autoConfirmAt ? `Yanıt gelmezse ${dateTime(job.autoConfirmAt)} itibarıyla otomatik onaylanır.` : '';
}

function ShipperStep({ job, busy, run }: { job: Job; busy: boolean; run: Run }) {
  const [disputing, setDisputing] = useState(false);
  if (job.status !== 'delivered') {
    return job.status === 'completed' || job.status === 'disputed' ? <Closed job={job} /> : <Text style={styles.text}>Şoför teslim edince onayın istenecek.</Text>;
  }
  if (disputing) return <DisputeForm busy={busy} run={run} onCancel={() => setDisputing(false)} />;
  return (
    <View style={styles.gap}>
      <Text style={styles.text}>Şoför teslim ettiğini bildirdi. {autoConfirmText(job)}</Text>
      <PrimaryButton label="Teslimi onayla" loading={busy} onPress={() => run({ kind: 'confirm' })} />
      <SecondaryButton label="Sorun var, itiraz et" disabled={busy} onPress={() => setDisputing(true)} />
    </View>
  );
}

function DisputeForm({ busy, run, onCancel }: { busy: boolean; run: Run; onCancel: () => void }) {
  const [reason, setReason] = useState<DisputeReason>('missingOrDamaged');
  const [description, setDescription] = useState('');
  const ready = description.trim().length >= 10;
  return (
    <View style={styles.gap}>
      <View style={styles.chips}>
        {REASONS.map((item) => (
          <ReasonChip key={item.value} label={item.label} selected={reason === item.value} onPress={() => setReason(item.value)} />
        ))}
      </View>
      <TextField label="Ne oldu?" value={description} onChangeText={setDescription} multiline hint="En az 10 karakter." />
      <PrimaryButton label="İtirazı gönder" loading={busy} disabled={!ready} onPress={() => run({ kind: 'dispute', reason, description: description.trim() })} />
      <SecondaryButton label="Vazgeç" disabled={busy} onPress={onCancel} />
    </View>
  );
}

function ReasonChip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Tappable accessibilityRole="radio" accessibilityState={{ checked: selected }} accessibilityLabel={label} onPress={onPress} style={[styles.chip, selected && styles.chipOn]}>
      <Text style={[styles.chipText, selected && styles.chipTextOn]}>{label}</Text>
    </Tappable>
  );
}

function Closed({ job }: { job: Job }) {
  if (job.dispute) return <DisputeSummary dispute={job.dispute} />;
  const text: Partial<Record<Job['status'], string>> = {
    completed: 'İş tamamlandı; ödeme şoföre aktarıldı.',
    disputed: 'İtiraz incelemede; ödeme yönetici kararına kadar emanette.',
    cancelled: 'İş iptal edildi.',
  };
  return <Text style={styles.text}>{text[job.status] ?? ''}</Text>;
}

const styles = StyleSheet.create({
  gap: { gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  text: { fontSize: 14, lineHeight: 20, color: colors.textSecondary },
  offline: { padding: 12, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceRaised },
  offlineText: { fontSize: 14, lineHeight: 20, color: colors.text },
  chip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceRaised },
  chipOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  chipText: { fontSize: 14, fontWeight: '600', color: colors.text },
  chipTextOn: { color: colors.link },
});
