import { notificationTarget, targetOfPushData } from '@/features/notifications/targets';

describe('bildirim hedefi', () => {
  it('opens the job, the conversation or the listing the notification is about', () => {
    expect(notificationTarget('matched', 'job-1', null)).toEqual({ pathname: '/is/[id]', params: { id: 'job-1' } });
    expect(notificationTarget('paymentReleased', 'job-1', null)).toEqual({ pathname: '/is/[id]', params: { id: 'job-1' } });
    expect(notificationTarget('messageReceived', 'job-1', null)).toEqual({ pathname: '/mesajlar/[id]', params: { id: 'job-1' } });
    expect(notificationTarget('listingMatch', null, 'listing-1')).toEqual({ pathname: '/pazar/[id]', params: { id: 'listing-1' } });
    expect(notificationTarget('returnLoadMatch', 'job-1', 'listing-2')).toEqual({ pathname: '/donus/[id]', params: { id: 'job-1' } });
    expect(notificationTarget('requestReceived', null, 'listing-1')).toEqual({ pathname: '/ilan/[id]', params: { id: 'listing-1' } });
  });

  it('sends request and offer news to "Taleplerim" and account decisions to the application screen', () => {
    expect(notificationTarget('offerReceived', null, 'listing-1')).toBe('/taleplerim');
    expect(notificationTarget('listingCancelled', null, 'listing-1')).toBe('/taleplerim');
    expect(notificationTarget('accountReviewed', null, null)).toBe('/basvuru');
  });

  it('has no target for an unknown kind or a missing id', () => {
    expect(notificationTarget('somethingNew', 'job-1', null)).toBeNull();
    expect(notificationTarget('matched', null, null)).toBeNull();
  });

  it('reads the target from the push payload', () => {
    expect(targetOfPushData({ kind: 'jobProgress', jobId: 'job-9', notificationId: 'n-1' })).toEqual({ pathname: '/is/[id]', params: { id: 'job-9' } });
    expect(targetOfPushData({ kind: 42 })).toBeNull();
    expect(targetOfPushData(undefined)).toBeNull();
  });
});
