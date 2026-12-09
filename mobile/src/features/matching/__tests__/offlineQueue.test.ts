import { ApiError } from '@/api/client';
import { sampleJob } from '@/test/matchingSamples';

import type { Job } from '../api';
import { flushOfflineSteps, isOfflineKind, type QueuedStep, useOfflineQueue, withPendingSteps } from '../offlineQueue';

const ME = 'user-1';
const offline = () => new ApiError(0, 'Sunucuya ulaşılamıyor.', 'network');

function queue(jobId: string, kind: QueuedStep['kind'], occurredAt: string, userId = ME) {
  useOfflineQueue.getState().enqueue({ userId, jobId, kind, occurredAt, photo: null });
}

describe('UC-12 4a çevrimdışı adım kuyruğu', () => {
  beforeEach(() => useOfflineQueue.setState({ items: [], failures: [], loaded: true }));

  it('shows the job as if the pending steps were done, so a step cannot be pressed twice', () => {
    const job = sampleJob({ status: 'matched', arrivedAtPickupAt: null });
    queue(job.id, 'arrived', '2026-11-22T06:00:00.000Z');
    queue(job.id, 'loaded', '2026-11-22T07:00:00.000Z');

    const shown = withPendingSteps(job, useOfflineQueue.getState().items);

    expect(shown.status).toBe('loaded');
    expect(shown.arrivedAtPickupAt).toBe('2026-11-22T06:00:00.000Z');
    expect(isOfflineKind('delay')).toBe(false);
    expect(isOfflineKind('inTransit')).toBe(true);
  });

  it('keeps the waiting steps when the app is killed in the background and sends them after the next start', async () => {
    queue('job-1', 'loaded', '2026-11-22T07:00:00.000Z');
    queue('job-1', 'inTransit', '2026-11-22T07:30:00.000Z');
    await Promise.resolve();

    // Uygulama arka planda kapatıldı: bellekteki kuyruk gider, yalnızca cihazdaki güvenli depo kalır.
    useOfflineQueue.setState({ items: [], failures: [], loaded: false });
    await useOfflineQueue.getState().load();

    expect(useOfflineQueue.getState().items.map((item) => `${item.kind}@${item.occurredAt}`)).toEqual([
      'loaded@2026-11-22T07:00:00.000Z',
      'inTransit@2026-11-22T07:30:00.000Z',
    ]);
    const sent: string[] = [];
    await flushOfflineSteps(
      ME,
      (step) => {
        sent.push(`${step.kind}@${step.occurredAt}`);
        return Promise.resolve(sampleJob({ id: step.jobId }) as Job);
      },
      jest.fn(),
    );
    expect(sent).toEqual(['loaded@2026-11-22T07:00:00.000Z', 'inTransit@2026-11-22T07:30:00.000Z']);

    // Gönderilenler depodan da silinir; bir sonraki açılışta ikinci kez gönderilmez.
    useOfflineQueue.setState({ items: [], failures: [], loaded: false });
    await useOfflineQueue.getState().load();
    expect(useOfflineQueue.getState().items).toEqual([]);
  });

  it('H25: a flush with an empty queue (as on app start) does not block later flushes', async () => {
    const send = jest.fn((step: QueuedStep) => Promise.resolve(sampleJob({ id: step.jobId }) as Job));

    await flushOfflineSteps(ME, send, jest.fn());
    queue('job-1', 'inTransit', '2026-11-22T07:30:00.000Z');
    await flushOfflineSteps(ME, send, jest.fn());

    expect(send).toHaveBeenCalledTimes(1);
    expect(useOfflineQueue.getState().items).toEqual([]);
  });

  it('sends the steps in order with their device time, and keeps them while there is still no connection', async () => {
    queue('job-1', 'loaded', '2026-11-22T07:00:00.000Z');
    queue('job-1', 'inTransit', '2026-11-22T07:30:00.000Z');
    const sent: string[] = [];
    const onSent = jest.fn();

    await flushOfflineSteps(ME, () => Promise.reject(offline()), onSent);
    expect(useOfflineQueue.getState().items).toHaveLength(2);

    await flushOfflineSteps(
      ME,
      (step) => {
        sent.push(`${step.kind}@${step.occurredAt}`);
        return Promise.resolve(sampleJob({ id: step.jobId }) as Job);
      },
      onSent,
    );

    expect(sent).toEqual(['loaded@2026-11-22T07:00:00.000Z', 'inTransit@2026-11-22T07:30:00.000Z']);
    expect(onSent).toHaveBeenCalledTimes(2);
    expect(useOfflineQueue.getState().items).toEqual([]);
  });

  it('drops the rest of a job when the server refuses a step, tells why, and goes on with other jobs', async () => {
    queue('job-1', 'loaded', '2026-11-22T07:00:00.000Z');
    queue('job-1', 'inTransit', '2026-11-22T07:30:00.000Z');
    queue('job-2', 'arrived', '2026-11-22T07:40:00.000Z');
    queue('job-3', 'arrived', '2026-11-22T07:50:00.000Z', 'someone-else');
    const sent: string[] = [];

    await flushOfflineSteps(
      ME,
      (step) => {
        sent.push(step.jobId);
        return step.jobId === 'job-1'
          ? Promise.reject(new ApiError(400, 'Çevrimdışı kaydedilen adım 24 saatten eski; adımı yeniden işaretle.', 'validation'))
          : Promise.resolve(sampleJob({ id: step.jobId }) as Job);
      },
      jest.fn(),
    );

    expect(sent).toEqual(['job-1', 'job-2']);
    expect(useOfflineQueue.getState().failures).toEqual([
      { jobId: 'job-1', kind: 'loaded', message: 'Çevrimdışı kaydedilen adım 24 saatten eski; adımı yeniden işaretle.' },
    ]);
    // Başka hesabın adımı bu oturumda gönderilmez, kuyrukta kalır.
    expect(useOfflineQueue.getState().items.map((item) => item.jobId)).toEqual(['job-3']);
  });
});
