import type { FurnitureProject } from '../../types/furniture.ts';
import type { Account, SyncDatabase } from '../types.ts';
import type { AuthAttemptStore } from '../rateLimit.ts';
import { checkLimit, clientIp } from '../rateLimit.ts';
import {
  buildPreviewFromProject,
  validatePlanText,
  validateReportReason,
} from './moderation.ts';
import {
  COMMUNITY_PUBLISH_MAX_PER_WINDOW,
  COMMUNITY_RATE_WINDOW_MS,
  COMMUNITY_REPORT_MAX_PER_WINDOW,
  publishAccountBucket,
  reportActorBucket,
} from './rateLimit.ts';
import type { CommunityStore } from './store.ts';
import { handleCommunityMediaRoutes, type CommunityMediaOptions } from './mediaRoutes.ts';
import type { CommunityMedia } from './media.ts';
import {
  COMMUNITY_FEED_DEFAULT_LIMIT,
  COMMUNITY_PAYLOAD_MAX_CHARS,
  COMMUNITY_REPORT_HIDE_THRESHOLD,
  type CommunityPlanSummary,
} from './types.ts';

export interface CommunityHandlerOptions {
  db: SyncDatabase;
  community: CommunityStore;
  media?: CommunityMedia;
  rateLimit?: AuthAttemptStore;
  communityAdminIds?: string[];
  now?: () => number;
}

type JsonFn = (body: unknown, status?: number, extra?: Record<string, string>) => Response;

function isProject(value: unknown): value is FurnitureProject {
  if (!value || typeof value !== 'object') return false;
  const project = value as FurnitureProject;
  return typeof project.name === 'string' && Array.isArray(project.objects);
}

async function optionalAccount(request: Request, db: SyncDatabase): Promise<Account | null> {
  const header = request.headers.get('authorization') || '';
  const match = /^Bearer\s+(.+)$/i.exec(header);
  if (!match?.[1]) return null;
  return db.accountForSession(match[1]);
}

async function requireAccount(request: Request, db: SyncDatabase, json: JsonFn): Promise<Account | Response> {
  const header = request.headers.get('authorization') || '';
  const match = /^Bearer\s+(.+)$/i.exec(header);
  if (!match?.[1]) return json({ error: 'Sign in required.' }, 401);
  const account = await db.accountForSession(match[1]);
  if (!account) return json({ error: 'Session expired.' }, 401);
  return account;
}

function isAdmin(account: Account, adminIds: string[] | undefined): boolean {
  return Boolean(adminIds?.includes(account.id));
}

export async function handleCommunityRequest(
  request: Request,
  path: string,
  json: JsonFn,
  options: CommunityHandlerOptions,
): Promise<Response | null> {
  if (!path.startsWith('/community')) return null;
  const sub = path.slice('/community'.length) || '/';
  const { community, db } = options;
  const now = (options.now ?? Date.now)();

  const mediaOptions: CommunityMediaOptions = {
    db,
    community,
    media: options.media,
    rateLimit: options.rateLimit,
    communityAdminIds: options.communityAdminIds,
    now: options.now ?? Date.now,
  };
  const mediaResponse = await handleCommunityMediaRoutes(request, sub, json, mediaOptions);
  if (mediaResponse) return mediaResponse;

  if (request.method === 'GET' && sub === '/plans') {
    const url = new URL(request.url);
    const featuredOnly = url.searchParams.get('featured') === '1';
    const limit = Math.min(
      COMMUNITY_FEED_DEFAULT_LIMIT,
      Math.max(1, Number(url.searchParams.get('limit') ?? COMMUNITY_FEED_DEFAULT_LIMIT)),
    );
    const account = await optionalAccount(request, db);
    const blocked = account ? await community.listBlockedCreatorIds(account.id) : [];
    const plans = await community.listPublicPlans({ featuredOnly, limit, excludeCreatorIds: blocked });
    return json({ plans });
  }

  if (request.method === 'GET' && sub === '/plans/mine') {
    const account = await requireAccount(request, db, json);
    if (account instanceof Response) return account;
    const plans = await community.listPlansForCreator(account.id);
    return json({ plans });
  }

  const planMatch = /^\/plans\/([^/]+)$/.exec(sub);
  if (request.method === 'GET' && planMatch) {
    const plan = await community.getPlan(planMatch[1]);
    if (!plan) return json({ error: 'Plan not found.' }, 404);
    const account = await optionalAccount(request, db);
    if (plan.visibility === 'hidden') {
      const owner = account && plan.creatorId === account.id;
      const admin = account && isAdmin(account, options.communityAdminIds);
      if (!owner && !admin) return json({ error: 'Plan not available.' }, 404);
    }
    if (account) {
      const blocked = await community.listBlockedCreatorIds(account.id);
      if (blocked.includes(plan.creatorId)) return json({ error: 'Plan not available.' }, 404);
    }
    return json({ plan });
  }

  if (request.method === 'POST' && sub === '/plans') {
    const account = await requireAccount(request, db, json);
    if (account instanceof Response) return account;
    if (options.rateLimit) {
      const bucket = publishAccountBucket(account.id);
      const decision = await checkLimit(
        options.rateLimit,
        bucket,
        COMMUNITY_PUBLISH_MAX_PER_WINDOW,
        now,
        COMMUNITY_RATE_WINDOW_MS,
      );
      if (decision.limited) {
        return json({ error: 'Too many publishes. Try again later.' }, 429, {
          'retry-after': String(decision.retryAfterSec),
        });
      }
    }
    const raw = await request.text();
    if (raw.length > COMMUNITY_PAYLOAD_MAX_CHARS) {
      return json({ error: 'Plan payload is too large.' }, 413);
    }
    let body: { title?: string; description?: string; project?: unknown };
    try {
      body = JSON.parse(raw) as { title?: string; description?: string; project?: unknown };
    } catch {
      return json({ error: 'Expected JSON.' }, 400);
    }
    const title = typeof body.title === 'string' ? body.title : '';
    const description = typeof body.description === 'string' ? body.description : '';
    const textError = validatePlanText(title, description);
    if (textError) return json({ error: textError }, 400);
    if (!isProject(body.project)) return json({ error: 'A valid project is required.' }, 400);
    const payload = JSON.stringify(body.project);
    if (payload.length > COMMUNITY_PAYLOAD_MAX_CHARS) {
      return json({ error: 'Plan payload is too large.' }, 413);
    }
    if (options.rateLimit) await options.rateLimit.record(publishAccountBucket(account.id), now);
    const plan = await community.createPlan({
      id: crypto.randomUUID(),
      creatorId: account.id,
      title: title.trim(),
      description: description.trim(),
      project: body.project,
      preview: buildPreviewFromProject(body.project),
      publishedAt: now,
      updatedAt: now,
    });
    return json({ plan }, 201);
  }

  if (request.method === 'DELETE' && planMatch) {
    const account = await requireAccount(request, db, json);
    if (account instanceof Response) return account;
    const removed = await community.deletePlan(planMatch[1], account.id);
    if (!removed) return json({ error: 'Plan not found.' }, 404);
    return json({ removed: true });
  }

  const reportMatch = /^\/plans\/([^/]+)\/report$/.exec(sub);
  if (request.method === 'POST' && reportMatch) {
    const account = await optionalAccount(request, db);
    const actorKey = account?.id ?? `ip:${clientIp(request)}`;
    if (options.rateLimit) {
      const decision = await checkLimit(
        options.rateLimit,
        reportActorBucket(actorKey),
        COMMUNITY_REPORT_MAX_PER_WINDOW,
        now,
        COMMUNITY_RATE_WINDOW_MS,
      );
      if (decision.limited) {
        return json({ error: 'Too many reports. Try again later.' }, 429, {
          'retry-after': String(decision.retryAfterSec),
        });
      }
    }
    let body: { reason?: string };
    try {
      body = await request.json() as { reason?: string };
    } catch {
      return json({ error: 'Expected JSON.' }, 400);
    }
    const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
    if (!validateReportReason(reason)) return json({ error: 'Choose a report reason.' }, 400);
    const result = await community.addReport(reportMatch[1], account?.id ?? null, reason, now);
    if (!result.reportCount) return json({ error: 'Plan not found.' }, 404);
    if (result.duplicate) return json({ reported: true, duplicate: true });
    if (options.rateLimit) await options.rateLimit.record(reportActorBucket(actorKey), now);
    let autoHidden: CommunityPlanSummary | null = null;
    if (result.reportCount >= COMMUNITY_REPORT_HIDE_THRESHOLD) {
      autoHidden = await community.setPlanModeration(reportMatch[1], { visibility: 'hidden' });
    }
    return json({ reported: true, reportCount: result.reportCount, autoHidden: Boolean(autoHidden) });
  }

  const moderateMatch = /^\/plans\/([^/]+)\/moderation$/.exec(sub);
  if (request.method === 'PATCH' && moderateMatch) {
    const account = await requireAccount(request, db, json);
    if (account instanceof Response) return account;
    if (!isAdmin(account, options.communityAdminIds)) {
      return json({ error: 'Not allowed.' }, 403);
    }
    let body: { visibility?: string; featured?: boolean };
    try {
      body = await request.json() as { visibility?: string; featured?: boolean };
    } catch {
      return json({ error: 'Expected JSON.' }, 400);
    }
    const visibility = body.visibility === 'public' || body.visibility === 'hidden' || body.visibility === 'removed'
      ? body.visibility
      : undefined;
    const featured = typeof body.featured === 'boolean' ? body.featured : undefined;
    const plan = await community.setPlanModeration(moderateMatch[1], { visibility, featured });
    if (!plan) return json({ error: 'Plan not found.' }, 404);
    return json({ plan });
  }

  if (request.method === 'POST' && sub === '/blocks') {
    const account = await requireAccount(request, db, json);
    if (account instanceof Response) return account;
    let body: { accountId?: string };
    try {
      body = await request.json() as { accountId?: string };
    } catch {
      return json({ error: 'Expected JSON.' }, 400);
    }
    const blockedId = typeof body.accountId === 'string' ? body.accountId.trim() : '';
    if (!blockedId) return json({ error: 'An account id is required.' }, 400);
    await community.blockUser(account.id, blockedId, now);
    return json({ blocked: true });
  }

  if (request.method === 'DELETE' && /^\/blocks\/([^/]+)$/.test(sub)) {
    const account = await requireAccount(request, db, json);
    if (account instanceof Response) return account;
    const blockedId = sub.slice('/blocks/'.length);
    await community.unblockUser(account.id, blockedId);
    return json({ unblocked: true });
  }

  return json({ error: 'Not found.' }, 404);
}