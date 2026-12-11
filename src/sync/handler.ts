import { hashPassword, normalizeUsername, passwordProblem, verifyPassword } from './password.ts';
import type { Account, AuthConfig, IdentityResolver, SyncDatabase, SyncRecord } from './types.ts';
import { API_PREFIX } from './types.ts';
import {
  APPLE_MAX_FAILURES_PER_IP,
  LOGIN_MAX_FAILURES_PER_IP,
  LOGIN_MAX_FAILURES_PER_USERNAME,
  RATE_LIMIT_ERROR,
  SIGNUP_MAX_ATTEMPTS_PER_IP,
  appleIpBucket,
  checkLimit,
  clientIp,
  loginIpBucket,
  loginUserBucket,
  signupIpBucket,
  type AuthAttemptStore,
  type RateLimitDecision,
} from './rateLimit.ts';
import { handleAiDescribe, type AiConfig } from '../ai/aiHandler.ts';
import type { AiSpec } from '../ai/spec.ts';
import type { AppleRevokeResult } from './appleRevoke.ts';
import { handleCommunityRequest, type CommunityHandlerOptions } from './community/handler.ts';
import type { CommunityStore } from './community/store.ts';
import { accountHasPlus, PLUS_REQUIRED_CODE, PLUS_REQUIRED_ERROR } from './plus.ts';
import { StoreKitJwsError, verifyStoreKitTransactionJws, type VerifiedPlusEntitlement } from './storeKitJws.ts';

export interface SyncHandlerOptions {
  db: SyncDatabase;
  identity: IdentityResolver;
  config: AuthConfig;
  /** "Describe it" (POST /ai/describe). Absent: the route answers "not set up". */
  ai?: { config: AiConfig; requireSignIn: boolean; mockSpec?: (prompt: string, current: AiSpec | null) => AiSpec };
  /**
   * Sign in with Apple token revocation on account deletion (see appleRevoke.ts).
   * Called for Apple accounts with the authorization code the app sends in the
   * DELETE /me body. Absent (dev server): deletion skips revocation.
   */
  appleRevoke?: (account: Account, authorizationCode: string | undefined) => Promise<AppleRevokeResult>;
  /** D1-backed (or in-memory) sliding window for login/signup/Apple guessing. */
  rateLimit?: AuthAttemptStore;
  /** Clock, for tests. */
  now?: () => number;
  /** Public plan sharing (Community tab). */
  community?: CommunityStore;
  communityMedia?: import('./community/media.ts').CommunityMedia;
  /** Account ids allowed to moderate featured/hidden plans. */
  communityAdminIds?: string[];
  /** Dev only: accept unsigned Xcode StoreKit payloads on POST /plus/entitlement. */
  allowXcodePlus?: boolean;
  /** Tests: stub App Store JWS verification. */
  verifyPlusTransaction?: (signedTransaction: string, now: number) => Promise<VerifiedPlusEntitlement>;
}

/** PUT /projects body larger than this is refused (413). */
export const SYNC_PAYLOAD_MAX_CHARS = 2_000_000;

/** Valid-looking hash so a missing account still runs PBKDF2 (timing). */
const TIMING_PAD_HASH = 'pbkdf2$100000$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';

function json(body: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'access-control-allow-origin': '*',
      'access-control-allow-headers': 'authorization, content-type',
      'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS',
      ...extra,
    },
  });
}

function tooMany(decision: RateLimitDecision): Response {
  return json({ error: RATE_LIMIT_ERROR }, 429, { 'retry-after': String(decision.retryAfterSec) });
}

async function rejectIfLimited(
  store: AuthAttemptStore | undefined,
  checks: { bucket: string; max: number }[],
  now: number,
): Promise<Response | null> {
  if (!store) return null;
  for (const check of checks) {
    const decision = await checkLimit(store, check.bucket, check.max, now);
    if (decision.limited) return tooMany(decision);
  }
  return null;
}

async function passwordMatches(password: string, storedHash: string | null): Promise<boolean> {
  if (storedHash) return verifyPassword(password, storedHash);
  await verifyPassword(password, TIMING_PAD_HASH);
  return false;
}

function bearer(request: Request): string | null {
  const header = request.headers.get('authorization') || '';
  const match = /^Bearer\s+(.+)$/i.exec(header);
  return match?.[1] ?? null;
}

function isRecord(value: unknown): value is SyncRecord {
  if (!value || typeof value !== 'object') return false;
  const record = value as SyncRecord;
  if (typeof record.id !== 'string' || typeof record.updatedAt !== 'number') return false;
  if (record.deletedAt !== undefined && typeof record.deletedAt !== 'number') return false;
  if (record.project) {
    if (record.project.id !== record.id) return false;
    if (typeof record.project.name !== 'string' || !Array.isArray(record.project.objects)) return false;
  }
  return Boolean(record.project) || typeof record.deletedAt === 'number';
}

async function requireAccount(request: Request, db: SyncDatabase): Promise<Account | Response> {
  const token = bearer(request);
  if (!token) return json({ error: 'Sign in required.' }, 401);
  const account = await db.accountForSession(token);
  if (!account) return json({ error: 'Session expired.' }, 401);
  return account;
}

function requirePlus(account: Account, now: number): Response | null {
  if (accountHasPlus(account, now)) return null;
  return json({ error: PLUS_REQUIRED_ERROR, code: PLUS_REQUIRED_CODE }, 403);
}

export async function handleSyncRequest(request: Request, options: SyncHandlerOptions): Promise<Response> {
  if (request.method === 'OPTIONS') return json({ ok: true });
  const url = new URL(request.url);
  if (!url.pathname.startsWith(API_PREFIX)) return json({ error: 'Not found.' }, 404);
  const path = url.pathname.slice(API_PREFIX.length) || '/';
  const { db, identity, config } = options;

  if (request.method === 'GET' && path === '/auth/config') return json(config);

  if (request.method === 'POST' && path === '/ai/describe') {
    const ai = options.ai;
    if (!ai) return json({ error: 'Describe it isn\'t set up on the server yet.', code: 'not_configured' }, 503);
    const token = bearer(request);
    const account = token ? await db.accountForSession(token) : null;
    const now = (options.now ?? Date.now)();
    const cloudDescribe = !ai.config.mock && Boolean(ai.config.workersAi || ai.config.apiKey);
    if (cloudDescribe && ai.requireSignIn && account && !accountHasPlus(account, now)) {
      return json({ error: 'Workbench Plus is required for cloud Describe it.', code: PLUS_REQUIRED_CODE }, 403);
    }
    return handleAiDescribe(request, ai.config, {
      accountId: account?.id ?? null,
      requireSignIn: ai.requireSignIn,
      ip: request.headers.get('cf-connecting-ip'),
    }, json, ai.mockSpec);
  }

  if (request.method === 'POST' && (path === '/auth/signup' || path === '/auth/login')) {
    let body: { username?: string; password?: string };
    try {
      body = await request.json() as { username?: string; password?: string };
    } catch {
      return json({ error: 'Expected JSON.' }, 400);
    }
    const username = normalizeUsername(body.username || '');
    if (typeof username !== 'string') return json({ error: username.error }, 400);
    const password = body.password || '';
    const passwordError = passwordProblem(password);
    if (passwordError) return json({ error: passwordError }, 400);

    const now = (options.now ?? Date.now)();
    const ip = clientIp(request);

    if (path === '/auth/signup') {
      const blocked = await rejectIfLimited(options.rateLimit, [
        { bucket: signupIpBucket(ip), max: SIGNUP_MAX_ATTEMPTS_PER_IP },
      ], now);
      if (blocked) return blocked;
      if (options.rateLimit) await options.rateLimit.record(signupIpBucket(ip), now);
      const taken = await db.findAccountByUsername(username);
      if (taken) return json({ error: 'That username is taken.' }, 409);
      const account: Account = {
        id: crypto.randomUUID(),
        appleSub: `name:${username}`,
        email: '',
        username,
        displayName: username,
        provider: 'password',
        createdAt: now,
      };
      await db.createAccount(account, await hashPassword(password));
      const token = crypto.randomUUID();
      await db.createSession(token, account.id, now);
      return json({ token, account });
    }

    const userBucket = loginUserBucket(username);
    const ipBucket = loginIpBucket(ip);
    const blocked = await rejectIfLimited(options.rateLimit, [
      { bucket: userBucket, max: LOGIN_MAX_FAILURES_PER_USERNAME },
      { bucket: ipBucket, max: LOGIN_MAX_FAILURES_PER_IP },
    ], now);
    if (blocked) return blocked;

    const account = await db.findAccountByUsername(username);
    const storedHash = account ? await db.passwordHashFor(account.id) : null;
    const matches = await passwordMatches(password, storedHash);
    if (!account || !matches) {
      if (options.rateLimit) {
        await options.rateLimit.record(userBucket, now);
        await options.rateLimit.record(ipBucket, now);
      }
      return json({ error: 'Username or password is wrong.' }, 401);
    }
    if (options.rateLimit) await options.rateLimit.clear(userBucket);
    const token = crypto.randomUUID();
    await db.createSession(token, account.id, now);
    return json({ token, account });
  }

  if (request.method === 'POST' && path === '/auth/apple') {
    let body: { identityToken?: string; email?: string; displayName?: string };
    try {
      body = await request.json() as { identityToken?: string; email?: string; displayName?: string };
    } catch {
      return json({ error: 'Expected JSON.' }, 400);
    }
    const now = (options.now ?? Date.now)();
    const ip = clientIp(request);
    const appleBucket = appleIpBucket(ip);
    const blocked = await rejectIfLimited(options.rateLimit, [
      { bucket: appleBucket, max: APPLE_MAX_FAILURES_PER_IP },
    ], now);
    if (blocked) return blocked;
    const resolved = await identity.resolve({
      identityToken: body.identityToken || '',
      email: body.email,
      displayName: body.displayName,
    });
    if ('error' in resolved) {
      if (resolved.status === 401 && options.rateLimit) await options.rateLimit.record(appleBucket, now);
      return json({ error: resolved.error }, resolved.status);
    }
    let account = await db.findAccountBySub(resolved.appleSub);
    if (!account) {
      if (!resolved.email) {
        // A real 4xx, so the app treats it as a failed sign-in (not a session).
        return json({
          error: 'Apple didn\'t share an email for this new account. In Settings → your name → Sign in with Apple, remove The Workbench, then sign in again and choose to share your email.',
          code: 'apple_email_missing',
        }, 400);
      }
      account = {
        id: crypto.randomUUID(),
        appleSub: resolved.appleSub,
        email: resolved.email,
        username: '',
        displayName: resolved.displayName,
        provider: resolved.provider,
        createdAt: now,
      };
      await db.createAccount(account);
    }
    const token = crypto.randomUUID();
    await db.createSession(token, account.id, now);
    return json({ token, account });
  }

  if (request.method === 'POST' && path === '/auth/signout') {
    const token = bearer(request);
    if (token) await db.deleteSession(token);
    return json({ ok: true });
  }

  if (request.method === 'GET' && path === '/me') {
    const account = await requireAccount(request, db);
    if (account instanceof Response) return account;
    return json({ account });
  }

  if (request.method === 'POST' && path === '/plus/entitlement') {
    const account = await requireAccount(request, db);
    if (account instanceof Response) return account;
    let body: { signedTransaction?: string };
    try {
      body = await request.json() as { signedTransaction?: string };
    } catch {
      return json({ error: 'Expected JSON.' }, 400);
    }
    const signedTransaction = typeof body.signedTransaction === 'string' ? body.signedTransaction.trim() : '';
    if (!signedTransaction) {
      return json({ error: 'A signed App Store transaction (StoreKit JWS) is required.', code: 'jws_required' }, 400);
    }
    const now = (options.now ?? Date.now)();
    const verify = options.verifyPlusTransaction ?? ((jws, at) => verifyStoreKitTransactionJws(jws, {
      allowXcode: options.allowXcodePlus,
      now: at,
    }));
    let verified: VerifiedPlusEntitlement;
    try {
      verified = await verify(signedTransaction, now);
    } catch (error) {
      if (error instanceof StoreKitJwsError) {
        return json({ error: error.message, code: error.code }, 400);
      }
      return json({ error: 'That purchase could not be verified.' }, 400);
    }
    const updated = await db.setPlusEntitlement(account.id, verified.lifetime, verified.expiresAt);
    if (!updated) return json({ error: 'Account not found.' }, 404);
    return json({ account: updated });
  }

  if (request.method === 'DELETE' && path === '/me') {
    const account = await requireAccount(request, db);
    if (account instanceof Response) return account;
    let authorizationCode: string | undefined;
    try {
      const raw = await request.text();
      if (raw) {
        const body = JSON.parse(raw) as { authorizationCode?: unknown };
        if (typeof body.authorizationCode === 'string') authorizationCode = body.authorizationCode;
      }
    } catch {
      // No body or not JSON: delete without revoking.
    }
    // Revoke first (it needs nothing from the database), but never let it block deletion.
    let appleRevoked = false;
    if (account.provider === 'apple' && options.appleRevoke) {
      const result = await options.appleRevoke(account, authorizationCode).catch(() => null);
      appleRevoked = Boolean(result?.revoked);
      if (result && !result.revoked) console.warn(`apple revoke skipped: ${result.reason}`);
    }
    await db.deleteSessionsForAccount(account.id);
    if (options.community) await options.community.deletePlansForCreator(account.id);
    await db.deleteAccount(account.id);
    let message = 'Workbench projects and this session were deleted.';
    if (account.provider === 'apple') {
      message = appleRevoked
        ? 'Workbench projects and this session were deleted, and The Workbench was removed from Sign in with Apple.'
        : 'Workbench projects and this session were deleted. To stop using Sign in with Apple here, open Settings → your name → Sign in with Apple.';
    }
    return json({ deleted: true, appleRevoked, message });
  }

  if (request.method === 'GET' && path === '/projects') {
    const account = await requireAccount(request, db);
    if (account instanceof Response) return account;
    const now = (options.now ?? Date.now)();
    const blocked = requirePlus(account, now);
    if (blocked) return blocked;
    return json({ records: await db.listRecords(account.id) });
  }

  if (request.method === 'PUT' && path === '/projects') {
    const account = await requireAccount(request, db);
    if (account instanceof Response) return account;
    const now = (options.now ?? Date.now)();
    const blocked = requirePlus(account, now);
    if (blocked) return blocked;
    const raw = await request.text();
    if (raw.length > SYNC_PAYLOAD_MAX_CHARS) return json({ error: 'Sync payload is too large.' }, 413);
    let body: { records?: unknown };
    try {
      body = JSON.parse(raw) as { records?: unknown };
    } catch {
      return json({ error: 'Expected JSON.' }, 400);
    }
    if (!Array.isArray(body.records) || !body.records.every(isRecord)) {
      return json({ error: 'Each record needs an id, updatedAt, and a project or deletedAt.' }, 400);
    }
    for (const record of body.records) await db.upsertRecord(account.id, record);
    return json({ records: await db.listRecords(account.id) });
  }

  const communityOptions: CommunityHandlerOptions | undefined = options.community
    ? {
        db,
        community: options.community,
        media: options.communityMedia,
        rateLimit: options.rateLimit,
        communityAdminIds: options.communityAdminIds,
        now: options.now,
      }
    : undefined;
  if (communityOptions) {
    const communityResponse = await handleCommunityRequest(request, path, json, communityOptions);
    if (communityResponse) return communityResponse;
  }

  return json({ error: 'Not found.' }, 404);
}
