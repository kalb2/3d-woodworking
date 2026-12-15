// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const updates = vi.hoisted(() => ({ cb: null as null | (() => void), stop: vi.fn() }));
vi.mock('./iap', async (orig) => ({
  ...(await orig<object>()),
  onStoreTransactionUpdated: (cb: () => void) => { updates.cb = cb; return updates.stop; },
  refreshPlusFromStore: vi.fn(async () => ({ lifetime: false, expiresAt: null })),
  restorePlusPurchases: vi.fn(async () => ({ lifetime: false, expiresAt: null })),
}));
const iap = await import('./iap');
const { usePlusStore } = await import('./usePlusStore');
const { startPlusAutoRefresh } = await import('./autoRefresh');

const setVisibility = (state: 'visible' | 'hidden') => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
  document.dispatchEvent(new Event('visibilitychange'));
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.mocked(iap.refreshPlusFromStore).mockClear();
  vi.mocked(iap.restorePlusPurchases).mockClear();
  usePlusStore.setState({ initialized: true, purchasing: null, restoring: false, local: { lifetime: false, expiresAt: null } });
});
afterEach(() => { vi.useRealTimers(); });

describe('Plus auto refresh', () => {
  it('re-reads the store once, debounced, when the app returns to the foreground', async () => {
    const stop = startPlusAutoRefresh(500);
    setVisibility('visible'); setVisibility('visible'); setVisibility('visible');
    expect(iap.refreshPlusFromStore).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(500);
    expect(iap.refreshPlusFromStore).toHaveBeenCalledTimes(1);
    expect(iap.restorePlusPurchases).not.toHaveBeenCalled();
    stop();
  });

  it('does nothing when the app goes to the background', async () => {
    const stop = startPlusAutoRefresh(500);
    setVisibility('hidden');
    await vi.advanceTimersByTimeAsync(2000);
    expect(iap.refreshPlusFromStore).not.toHaveBeenCalled();
    stop();
  });

  it('refreshes (debounced) on a StoreKit transaction update, and never restores', async () => {
    const stop = startPlusAutoRefresh(500);
    updates.cb?.(); updates.cb?.();
    await vi.advanceTimersByTimeAsync(500);
    expect(iap.refreshPlusFromStore).toHaveBeenCalledTimes(1);
    expect(iap.restorePlusPurchases).not.toHaveBeenCalled();
    stop();
  });

  it('a refund seen on return to the foreground takes Plus away', async () => {
    usePlusStore.setState({ local: { lifetime: true, expiresAt: null } });
    const stop = startPlusAutoRefresh(100);
    setVisibility('visible');
    await vi.advanceTimersByTimeAsync(100);
    expect(usePlusStore.getState().local).toEqual({ lifetime: false, expiresAt: null });
    stop();
  });

  it('a failed read keeps the last known Plus', async () => {
    vi.mocked(iap.refreshPlusFromStore).mockRejectedValueOnce(new Error('offline'));
    usePlusStore.setState({ local: { lifetime: true, expiresAt: null } });
    const stop = startPlusAutoRefresh(100);
    setVisibility('visible');
    await vi.advanceTimersByTimeAsync(100);
    expect(usePlusStore.getState().local.lifetime).toBe(true);
    stop();
  });

  it('does not read while a purchase or restore is in progress', async () => {
    usePlusStore.setState({ purchasing: 'com.k24corp.workbench.plus.yearly' });
    const stop = startPlusAutoRefresh(100);
    setVisibility('visible');
    await vi.advanceTimersByTimeAsync(100);
    expect(iap.refreshPlusFromStore).not.toHaveBeenCalled();
    stop();
  });

  it('stops listening after cleanup', async () => {
    const stop = startPlusAutoRefresh(100);
    stop();
    setVisibility('visible');
    await vi.advanceTimersByTimeAsync(500);
    expect(iap.refreshPlusFromStore).not.toHaveBeenCalled();
    expect(updates.stop).toHaveBeenCalled();
  });
});
