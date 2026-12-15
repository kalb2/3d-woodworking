import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Transaction } from '@capgo/native-purchases';
import { PLUS_PRODUCT_LIFETIME, PLUS_PRODUCT_MONTHLY, PLUS_PRODUCT_YEARLY } from './products';

const plugin = vi.hoisted(() => ({
  restorePurchases: vi.fn(async () => undefined),
  getPurchases: vi.fn(async (_o?: unknown) => ({ purchases: [] as unknown[] })),
  addListener: vi.fn(async (_e: string, _cb: () => void) => ({ remove: vi.fn(async () => undefined) })),
  getProducts: vi.fn(async () => ({ products: [] })),
}));
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true } }));
vi.mock('@capgo/native-purchases', () => ({
  NativePurchases: plugin,
  PURCHASE_TYPE: { INAPP: 'inapp', SUBS: 'subs' },
}));

const { snapshotFromTransactions, pickBestPlusSignedTransaction, refreshPlusFromStore, restorePlusPurchases, bestPlusSignedTransaction, onStoreTransactionUpdated } = await import('./iap');

const NOW = Date.parse('2026-12-14T12:00:00Z');
const DAY = 24 * 60 * 60 * 1000;
const tx = (over: Partial<Transaction>): Transaction => ({
  transactionId: '1',
  productIdentifier: PLUS_PRODUCT_YEARLY,
  jwsRepresentation: 'jws-' + (over.productIdentifier ?? 'yearly'),
  isActive: true,
  expirationDate: new Date(NOW + 30 * DAY).toISOString(),
  ...over,
}) as Transaction;

beforeEach(() => {
  plugin.restorePurchases.mockClear();
  plugin.getPurchases.mockReset();
  plugin.getPurchases.mockResolvedValue({ purchases: [] });
  plugin.addListener.mockClear();
});

describe('snapshotFromTransactions', () => {
  it('an active subscription with a future expiry is Plus until that expiry', () => {
    const exp = new Date(NOW + 10 * DAY).toISOString();
    expect(snapshotFromTransactions([tx({ expirationDate: exp })], NOW)).toEqual({ lifetime: false, expiresAt: Date.parse(exp) });
  });

  it('a refunded (revoked) subscription is not Plus even before its expiry date', () => {
    const snap = snapshotFromTransactions([tx({ revocationDate: new Date(NOW - DAY).toISOString(), revocationReason: 'other' })], NOW);
    expect(snap).toEqual({ lifetime: false, expiresAt: null });
  });

  it('a refunded lifetime purchase no longer unlocks Plus', () => {
    const snap = snapshotFromTransactions([tx({ productIdentifier: PLUS_PRODUCT_LIFETIME, revocationDate: new Date(NOW - DAY).toISOString() })], NOW);
    expect(snap).toEqual({ lifetime: false, expiresAt: null });
  });

  it('an unrefunded lifetime purchase unlocks Plus', () => {
    expect(snapshotFromTransactions([tx({ productIdentifier: PLUS_PRODUCT_LIFETIME, expirationDate: undefined })], NOW).lifetime).toBe(true);
  });

  it('an expired subscription, or one with no expiry, is not Plus', () => {
    expect(snapshotFromTransactions([tx({ expirationDate: new Date(NOW - 1000).toISOString() })], NOW).expiresAt).toBeNull();
    expect(snapshotFromTransactions([tx({ expirationDate: undefined })], NOW).expiresAt).toBeNull();
    expect(snapshotFromTransactions([tx({ isActive: false })], NOW).expiresAt).toBeNull();
  });

  it('a revoked lifetime does not hide a still-valid subscription, and the latest expiry wins', () => {
    const later = new Date(NOW + 60 * DAY).toISOString();
    const snap = snapshotFromTransactions([
      tx({ productIdentifier: PLUS_PRODUCT_LIFETIME, revocationDate: new Date(NOW - DAY).toISOString() }),
      tx({ productIdentifier: PLUS_PRODUCT_MONTHLY, expirationDate: new Date(NOW + 5 * DAY).toISOString() }),
      tx({ expirationDate: later }),
    ], NOW);
    expect(snap).toEqual({ lifetime: false, expiresAt: Date.parse(later) });
  });

  it('ignores products that are not Plus', () => {
    expect(snapshotFromTransactions([tx({ productIdentifier: 'com.other.thing' })], NOW)).toEqual({ lifetime: false, expiresAt: null });
  });
});

describe('pickBestPlusSignedTransaction', () => {
  it('skips revoked and expired transactions and prefers a valid lifetime', () => {
    const revokedLifetime = tx({ productIdentifier: PLUS_PRODUCT_LIFETIME, jwsRepresentation: 'revoked-life', revocationDate: new Date(NOW - DAY).toISOString() });
    const expiredSub = tx({ jwsRepresentation: 'expired-sub', expirationDate: new Date(NOW - DAY).toISOString() });
    const validSub = tx({ jwsRepresentation: 'valid-sub' });
    expect(pickBestPlusSignedTransaction([revokedLifetime, expiredSub], NOW)).toBeNull();
    expect(pickBestPlusSignedTransaction([revokedLifetime, expiredSub, validSub], NOW)).toBe('valid-sub');
    const life = tx({ productIdentifier: PLUS_PRODUCT_LIFETIME, jwsRepresentation: 'life', expirationDate: undefined });
    expect(pickBestPlusSignedTransaction([validSub, life], NOW)).toBe('life');
  });
});

describe('reading Plus from the store never prompts for an Apple ID', () => {
  it('refreshPlusFromStore reads current entitlements only and does not call restorePurchases', async () => {
    await refreshPlusFromStore();
    expect(plugin.restorePurchases).not.toHaveBeenCalled();
    expect(plugin.getPurchases).toHaveBeenCalledTimes(2);
    for (const call of plugin.getPurchases.mock.calls) {
      expect(call[0]).toMatchObject({ onlyCurrentEntitlements: true });
    }
  });

  it('reading the best signed transaction (used after purchase and restore) does not call restorePurchases', async () => {
    await bestPlusSignedTransaction();
    expect(plugin.restorePurchases).not.toHaveBeenCalled();
  });

  it('a failed store read throws instead of looking like "no Plus"', async () => {
    plugin.getPurchases.mockRejectedValue(new Error('store unavailable'));
    await expect(refreshPlusFromStore()).rejects.toThrow('store unavailable');
  });

  it('only the explicit restore calls restorePurchases, then reads current entitlements', async () => {
    plugin.getPurchases.mockResolvedValue({ purchases: [tx({ expirationDate: new Date(Date.now() + 5 * DAY).toISOString() })] });
    const snap = await restorePlusPurchases();
    expect(plugin.restorePurchases).toHaveBeenCalledTimes(1);
    expect(snap.expiresAt).not.toBeNull();
  });

  it('a failing restorePurchases (for example the Apple ID prompt is cancelled) still reads entitlements', async () => {
    plugin.restorePurchases.mockRejectedValueOnce(new Error('cancelled'));
    await expect(restorePlusPurchases()).resolves.toEqual({ lifetime: false, expiresAt: null });
  });
});

describe('onStoreTransactionUpdated', () => {
  it('subscribes to transactionUpdated and unsubscribes', async () => {
    const onChange = vi.fn();
    const stop = onStoreTransactionUpdated(onChange);
    await Promise.resolve();
    expect(plugin.addListener).toHaveBeenCalledWith('transactionUpdated', expect.any(Function));
    const cb = plugin.addListener.mock.calls[0][1];
    cb();
    expect(onChange).toHaveBeenCalledTimes(1);
    const handle = await plugin.addListener.mock.results[0].value;
    stop();
    expect(handle.remove).toHaveBeenCalled();
  });
});
