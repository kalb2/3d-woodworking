import { describe, expect, it } from 'vitest';
import { PLUS_PRODUCT_LIFETIME, PLUS_PRODUCT_YEARLY } from '../plus/products.ts';
import { plusEntitlementFromPayload, StoreKitJwsError } from './storeKitJws.ts';

const now = 1_800_000_000_000;

describe('plusEntitlementFromPayload', () => {
  it('accepts lifetime and active subscriptions from Production or Sandbox', () => {
    expect(plusEntitlementFromPayload({
      bundleId: 'com.k24corp.workbench',
      productId: PLUS_PRODUCT_LIFETIME,
      environment: 'Production',
    }, { now })).toMatchObject({ lifetime: true, expiresAt: null });

    expect(plusEntitlementFromPayload({
      bundleId: 'com.k24corp.workbench',
      productId: PLUS_PRODUCT_YEARLY,
      environment: 'Sandbox',
      expiresDate: now + 86_400_000,
    }, { now })).toMatchObject({ lifetime: false, expiresAt: now + 86_400_000 });
  });

  it('rejects wrong bundle, product, environment, revocation, and expiry', () => {
    const inv = (payload: object) => {
      try {
        plusEntitlementFromPayload(payload as never, { now });
        return null;
      } catch (e) {
        return e as StoreKitJwsError;
      }
    };

    expect(inv({ bundleId: 'other.app', productId: PLUS_PRODUCT_LIFETIME, environment: 'Production' })?.code).toBe('jws_invalid');
    expect(inv({ bundleId: 'com.k24corp.workbench', productId: 'nope', environment: 'Production' })?.code).toBe('jws_invalid');
    expect(inv({ bundleId: 'com.k24corp.workbench', productId: PLUS_PRODUCT_YEARLY, environment: 'Xcode' })?.code).toBe('jws_invalid');
    expect(inv({
      bundleId: 'com.k24corp.workbench',
      productId: PLUS_PRODUCT_YEARLY,
      environment: 'Sandbox',
      revocationDate: now - 1,
    })?.code).toBe('purchase_revoked');
    expect(inv({
      bundleId: 'com.k24corp.workbench',
      productId: PLUS_PRODUCT_YEARLY,
      environment: 'Production',
      expiresDate: now - 1,
    })?.code).toBe('purchase_expired');
  });

  it('allows Xcode only when explicitly enabled (dev server)', () => {
    expect(plusEntitlementFromPayload({
      bundleId: 'com.k24corp.workbench',
      productId: PLUS_PRODUCT_LIFETIME,
      environment: 'Xcode',
    }, { now, allowXcode: true }).environment).toBe('Xcode');
  });
});

describe('verifyStoreKitTransactionJws', () => {
  it('rejects empty and malformed JWS strings', async () => {
    const { verifyStoreKitTransactionJws } = await import('./storeKitJws.ts');
    await expect(verifyStoreKitTransactionJws('')).rejects.toMatchObject({ code: 'jws_required' });
    await expect(verifyStoreKitTransactionJws('not-a-jwt')).rejects.toMatchObject({ code: 'jws_invalid' });
  });
});