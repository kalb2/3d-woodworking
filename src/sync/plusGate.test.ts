import { describe, expect, it } from 'vitest';
import { handleSyncRequest } from './handler';
import { MemorySyncDb } from './memoryDb';
import { PLUS_REQUIRED_CODE } from './plus';
import type { IdentityResolver } from './types';

const identity: IdentityResolver = { resolve: async () => ({ error: 'nope', status: 401 }) };

function appConfig() {
  return { devSignIn: false, mode: 'cloud' as const, appleAudience: 'com.k24corp.workbench' };
}

describe('Workbench Plus sync gate', () => {
  it('blocks project sync without Plus and allows it after entitlement is set', async () => {
    const db = new MemorySyncDb();
    const now = Date.now();
    const account = {
      id: 'acct',
      appleSub: 'name:plus_user',
      email: '',
      username: 'plus_user',
      displayName: 'plus_user',
      provider: 'password' as const,
      createdAt: now,
    };
    await db.createAccount(account);
    const token = 'session-token';
    await db.createSession(token, account.id, now);

    const get = await handleSyncRequest(new Request('https://w.example/api/v1/projects', {
      headers: { authorization: `Bearer ${token}` },
    }), { db, identity, config: appConfig(), now: () => now });
    expect(get.status).toBe(403);
    expect((await get.json()).code).toBe(PLUS_REQUIRED_CODE);

    await db.setPlusEntitlement(account.id, true, null);

    const getOk = await handleSyncRequest(new Request('https://w.example/api/v1/projects', {
      headers: { authorization: `Bearer ${token}` },
    }), { db, identity, config: appConfig(), now: () => now });
    expect(getOk.status).toBe(200);
  });
});