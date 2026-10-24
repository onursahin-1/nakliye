import { useSessionStore } from '@/stores/sessionStore';

describe('sessionStore', () => {
  afterEach(() => useSessionStore.getState().reset());

  it('starts without a role', () => {
    expect(useSessionStore.getState().role).toBeNull();
  });

  it('stores the selected role and resets it', () => {
    useSessionStore.getState().setRole('driver');
    expect(useSessionStore.getState().role).toBe('driver');

    useSessionStore.getState().reset();
    expect(useSessionStore.getState().role).toBeNull();
  });
});
