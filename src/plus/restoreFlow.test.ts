import { afterEach, describe, expect, it, vi } from 'vitest';

const iap = vi.hoisted(() => ({ result: { lifetime: false, expiresAt: null as number | null }, fail: false }));
vi.mock('./iap', async (orig) => ({
  ...(await orig<object>()),
  restorePlusPurchases: vi.fn(async () => { if (iap.fail) throw new Error('boom'); return iap.result; }),
}));
const { usePlusStore } = await import('./usePlusStore');
const { usePaywallStore } = await import('./usePaywallStore');
const { usePlusNotice } = await import('./usePlusNotice');
const { restorePlusWithFeedback } = await import('./restoreFlow');

afterEach(() => {
  iap.fail = false;
  iap.result = { lifetime: false, expiresAt: null };
  usePlusStore.setState({ local: { lifetime: false, expiresAt: null }, lastError: null });
  usePaywallStore.setState({ open: false });
  usePlusNotice.getState().clear();
});

describe('Restore feedback', () => {
  it('Plus found: closes the paywall and says "Plus restored"', async () => {
    iap.result = { lifetime: true, expiresAt: null };
    usePaywallStore.getState().show('upgrade');
    expect(await restorePlusWithFeedback()).toBe('restored');
    expect(usePaywallStore.getState().open).toBe(false);
    expect(usePlusNotice.getState().message).toBe('Plus restored');
  });

  it('nothing found: leaves the paywall open and says "No purchases to restore."', async () => {
    usePaywallStore.getState().show('upgrade');
    expect(await restorePlusWithFeedback()).toBe('none');
    expect(usePaywallStore.getState().open).toBe(true);
    expect(usePlusNotice.getState().message).toBe('No purchases to restore.');
  });

  it('a store error says it could not restore instead of claiming there was nothing', async () => {
    iap.fail = true;
    expect(await restorePlusWithFeedback()).toBe('error');
    expect(usePlusNotice.getState().message).toBe('Could not restore purchases. Try again.');
  });

  it('the notice clears itself after a few seconds', () => {
    vi.useFakeTimers();
    usePlusNotice.getState().show('Plus restored');
    vi.advanceTimersByTime(3100);
    expect(usePlusNotice.getState().message).toBeNull();
    vi.useRealTimers();
  });
});
