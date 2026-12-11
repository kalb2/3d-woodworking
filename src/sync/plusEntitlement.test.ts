import { describe, expect, it, vi } from 'vitest';
import { handleSyncRequest } from './handler.ts';
import { MemorySyncDb } from './memoryDb.ts';
import type { IdentityResolver } from './types.ts';
import { PLUS_PRODUCT_LIFETIME } from '../plus/products.ts';

const identity: IdentityResolver = { resolve: async () => ({ error: 'nope', status: 401 }) };

function appConfig() {
  return { devSignIn: false, mode: 'cloud' as const, appleAudience: 'com.k24corp.workbench' };
}

describe('POST /plus/entitlement', () => {
  it('requires a signed transaction and uses the verifier before updating the account', async () => {
    const db = new MemorySyncDb();
    const now = Date.now();
    const account = {
      id: 'acct',
      appleSub: 'name:buyer',
      email: '',
      username: 'buyer',
      displayName: 'buyer',
      provider: 'password' as const,
      createdAt: now,
    };
    await db.createAccount(account);
    const token = 'tok';
    await db.createSession(token, account.id, now);

    const verifyPlusTransaction = vi.fn(async () => ({
      productId: PLUS_PRODUCT_LIFETIME,
      lifetime: true,
      expiresAt: null,
      environment: 'Sandbox',
    }));

    const post = (body: unknown) => handleSyncRequest(new Request('https://w.example/api/v1/plus/entitlement', {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }), { db, identity, config: appConfig(), now: () => now, verifyPlusTransaction });

    const missing = await post({ productId: PLUS_PRODUCT_LIFETIME, lifetime: true });
    expect(missing.status).toBe(400);
    expect((await missing.json()).code).toBe('jws_required');
    expect(verifyPlusTransaction).not.toHaveBeenCalled();

    const ok = await post({ signedTransaction: 'signed-jws-example' });
    expect(ok.status).toBe(200);
    expect(verifyPlusTransaction).toHaveBeenCalledWith('signed-jws-example', now);
    expect((await ok.json()).account.plusLifetime).toBe(true);
  });
});