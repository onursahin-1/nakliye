import { Directory, File, Paths } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';

import { ApiError } from '@/api/client';
import type { PickedFile } from '@/features/onboarding/api';

import type { Job, JobStatus } from './api';

/**
 * UC-12 4a: bağlantı yokken şoförün adımları cihazda, dokunduğu anla birlikte sıraya alınır ve bağlantı gelince
 * aynı sırayla gönderilir. Sunucu adımı bu zamanla geçmişe yazar (?occurredAt=); süreler yine sunucunun aldığı
 * andan sayılır. Gecikme bildirimi ve işveren adımları kuyruğa girmez: onlar o anki duruma göre karar verir.
 */
export type OfflineKind = 'arrived' | 'loaded' | 'inTransit' | 'delivered';

export type QueuedStep = {
  id: string;
  userId: string;
  jobId: string;
  kind: OfflineKind;
  occurredAt: string;
  photo: PickedFile | null;
};

export type OfflineFailure = { jobId: string; kind: OfflineKind; message: string };

export const OFFLINE_KINDS: readonly OfflineKind[] = ['arrived', 'loaded', 'inTransit', 'delivered'];

export const OFFLINE_LABELS: Record<OfflineKind, string> = {
  arrived: 'Yükleme noktasındayım',
  loaded: 'Yüklendi',
  inTransit: 'Yola çıktım',
  delivered: 'Teslim edildi',
};

const STORAGE_KEY = 'nakliye.offlineSteps';

/** Ağ hatası mı (kuyruğa alınır), yoksa sunucunun verdiği bir yanıt mı (kuyruktan düşer, şoföre gösterilir)? */
export function isOffline(error: unknown): boolean {
  return error instanceof ApiError && error.code === 'network';
}

export function isOfflineKind(kind: string): kind is OfflineKind {
  return (OFFLINE_KINDS as readonly string[]).includes(kind);
}

const NEXT_STATUS: Record<OfflineKind, JobStatus | null> = {
  arrived: null,
  loaded: 'loaded',
  inTransit: 'inTransit',
  delivered: 'delivered',
};

/** Bekleyen adımlar uygulanmış gibi iş: ekran sıradaki adımı gösterir, aynı adıma iki kez basılmaz. */
export function withPendingSteps(job: Job, pending: readonly QueuedStep[]): Job {
  return pending.reduce<Job>((current, step) => {
    const status = NEXT_STATUS[step.kind];
    if (status) return { ...current, status };
    return { ...current, arrivedAtPickupAt: current.arrivedAtPickupAt ?? step.occurredAt };
  }, job);
}

/**
 * Fotoğraf kalıcı klasöre kopyalanır: kamera ve galeri dosyaları önbellekte durur, uygulama kapanınca silinebilir.
 * Kopyalanamazsa (ör. web) asıl dosya kullanılır.
 */
export function keepPhoto(photo: PickedFile | null): PickedFile | null {
  if (!photo) return null;
  try {
    const folder = new Directory(Paths.document, 'bekleyen-adimlar');
    if (!folder.exists) folder.create({ intermediates: true });
    const target = new File(folder, `${Date.now()}-${photo.name}`);
    new File(photo.uri).copy(target);
    return { ...photo, uri: target.uri };
  } catch {
    return photo;
  }
}

function forgetPhoto(photo: PickedFile | null) {
  if (!photo?.uri.includes('bekleyen-adimlar')) return;
  try {
    new File(photo.uri).delete();
  } catch {
    // Silinemeyen kopya bir sonraki gönderimi etkilemez.
  }
}

type OfflineState = {
  items: QueuedStep[];
  failures: OfflineFailure[];
  loaded: boolean;
  load: () => Promise<void>;
  enqueue: (step: Omit<QueuedStep, 'id'>) => void;
  remove: (id: string) => void;
  fail: (step: QueuedStep, message: string) => void;
  dismiss: (jobId: string) => void;
};

function save(items: QueuedStep[]) {
  void SecureStore.setItemAsync(STORAGE_KEY, JSON.stringify(items)).catch(() => undefined);
}

let sequence = 0;

export const useOfflineQueue = create<OfflineState>((set, get) => ({
  items: [],
  failures: [],
  loaded: false,
  load: async () => {
    if (get().loaded) return;
    const text = await SecureStore.getItemAsync(STORAGE_KEY).catch(() => null);
    const stored = text ? (JSON.parse(text) as QueuedStep[]) : [];
    set((state) => ({ loaded: true, items: [...stored, ...state.items.filter((item) => !stored.some((s) => s.id === item.id))] }));
  },
  enqueue: (step) => {
    sequence += 1;
    const items = [...get().items, { ...step, id: `${Date.now()}-${sequence}` }];
    set({ items, failures: get().failures.filter((failure) => failure.jobId !== step.jobId) });
    save(items);
  },
  remove: (id) => {
    const gone = get().items.find((item) => item.id === id);
    const items = get().items.filter((item) => item.id !== id);
    set({ items });
    save(items);
    forgetPhoto(gone?.photo ?? null);
  },
  fail: (step, message) => {
    // Sunucu adımı kabul etmediyse aynı işin sonraki adımları da geçersizdir; hepsi düşer.
    const dropped = get().items.filter((item) => item.jobId === step.jobId);
    const items = get().items.filter((item) => item.jobId !== step.jobId);
    set({ items, failures: [...get().failures.filter((f) => f.jobId !== step.jobId), { jobId: step.jobId, kind: step.kind, message }] });
    save(items);
    dropped.forEach((item) => forgetPhoto(item.photo));
  },
  dismiss: (jobId) => set({ failures: get().failures.filter((failure) => failure.jobId !== jobId) }),
}));

export type SendStep = (step: QueuedStep) => Promise<Job>;

let flushing: Promise<void> | null = null;

/**
 * Kuyruktaki adımları sırayla gönderir. Bağlantı yine yoksa durur ve kalanlar bekler; sunucu reddederse o işin
 * bekleyen adımları düşer ve neden şoföre gösterilir. Aynı anda tek gönderim çalışır.
 */
export function flushOfflineSteps(userId: string, send: SendStep, onSent: (job: Job) => void): Promise<void> {
  if (flushing) return flushing;
  const run = (async () => {
    for (;;) {
      const step = useOfflineQueue.getState().items.find((item) => item.userId === userId);
      if (!step) return;
      const ok = await sendOne(step, send, onSent);
      if (!ok) return;
    }
  })();
  // H25: kilit, atamadan sonra çalışan .finally ile açılır. Önceden async gövdenin kendi finally'si vardı; kuyruk
  // boşken gövde ilk await'ten önce bitiyor, kilit atamadan önce açılıp ardından bitmiş sözle kapanıyordu.
  // Uygulama açılışındaki boş gönderimden sonra kuyruk bir daha hiç gönderilmiyordu.
  flushing = run.finally(() => {
    flushing = null;
  });
  return flushing;
}

async function sendOne(step: QueuedStep, send: SendStep, onSent: (job: Job) => void): Promise<boolean> {
  const queue = useOfflineQueue.getState();
  try {
    onSent(await send(step));
    queue.remove(step.id);
    return true;
  } catch (error) {
    if (isOffline(error)) return false;
    queue.fail(step, error instanceof Error ? error.message : 'Adım gönderilemedi.');
    return true;
  }
}
