import { QueryClient } from '@tanstack/react-query';

import { CONNECTED_REFRESH_MS, useRealtimeStore } from '../realtimeStore';
import { refreshFor } from '../useRealtime';

describe('refreshFor', () => {
  it('refreshes the inbox, jobs, requests and own listings on a notification signal', async () => {
    const client = new QueryClient();
    const invalidate = jest.spyOn(client, 'invalidateQueries').mockResolvedValue();

    await refreshFor(client, { kind: 'notification', jobId: 'job-1' });

    expect(invalidate.mock.calls.map(([filters]) => filters?.queryKey)).toEqual([['notifications'], ['matching'], ['listings', 'mine']]);
  });

  it('refreshes only that conversation and the bell on a message signal', async () => {
    const client = new QueryClient();
    const invalidate = jest.spyOn(client, 'invalidateQueries').mockResolvedValue();

    await refreshFor(client, { kind: 'message', jobId: 'job-1' });

    expect(invalidate.mock.calls.map(([filters]) => filters?.queryKey)).toEqual([['notifications'], ['messaging', 'job-1']]);
  });
});

describe('realtime store', () => {
  it('starts disconnected and keeps the backup polling interval at two minutes', () => {
    expect(useRealtimeStore.getState().connected).toBe(false);
    expect(CONNECTED_REFRESH_MS).toBe(120_000);
  });
});
