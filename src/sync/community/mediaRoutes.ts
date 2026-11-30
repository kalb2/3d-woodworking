import type { AuthAttemptStore } from '../rateLimit.ts';
import { AUTH_WINDOW_MS, checkLimit, clientIp } from '../rateLimit.ts';
import type { Account, SyncDatabase } from '../types.ts';
import {
  ALLOWED_IMAGE_TYPES,
  COMMUNITY_MAX_PHOTOS_PER_PLAN,
  COMMUNITY_MEDIA_UPLOAD_MAX_PER_WINDOW,
  COMMUNITY_PHOTO_MAX_BYTES,
  COMMUNITY_PREVIEW_MAX_BYTES,
  type CommunityMedia,
  photoObjectKey,
  previewObjectKey,
  uploadActorBucket,
} from './media.ts';
import type { CommunityStore } from './store.ts';
import { validateReportReason } from './moderation.ts';
import { COMMUNITY_REPORT_MAX_PER_WINDOW, reportActorBucket } from './rateLimit.ts';
import { COMMUNITY_REPORT_HIDE_THRESHOLD } from './types.ts';

type JsonFn = (body: unknown, status?: number, extra?: Record<string, string>) => Response;

export interface CommunityMediaOptions {
  db: SyncDatabase;
  community: CommunityStore;
  media?: CommunityMedia;
  rateLimit?: AuthAttemptStore;
  communityAdminIds?: string[];
  now?: () => number;
}

async function requireAccount(request: Request, db: SyncDatabase, json: JsonFn): Promise<Account | Response> {
  const header = request.headers.get('authorization') || '';
  const match = /^Bearer\s+(.+)$/i.exec(header);
  if (!match?.[1]) return json({ error: 'Sign in required.' }, 401);
  const account = await db.accountForSession(match[1]);
  if (!account) return json({ error: 'Session expired.' }, 401);
  return account;
}

async function optionalAccount(request: Request, db: SyncDatabase): Promise<Account | null> {
  const header = request.headers.get('authorization') || '';
  const match = /^Bearer\s+(.+)$/i.exec(header);
  if (!match?.[1]) return null;
  return db.accountForSession(match[1]);
}

function isAdmin(account: Account, adminIds?: string[]): boolean {
  return Boolean(adminIds?.includes(account.id));
}

function planIdFromMediaKey(key: string): string | null {
  if (key.startsWith('previews/')) return key.slice('previews/'.length).replace(/\.jpg$/, '');
  if (key.startsWith('photos/')) return key.split('/')[1] ?? null;
  return null;
}

async function canReadMediaKey(
  key: string,
  community: CommunityStore,
  viewer: Account | null,
  adminIds?: string[],
): Promise<boolean> {
  const planId = planIdFromMediaKey(key);
  if (!planId) return false;
  const plan = await community.getPlan(planId);
  if (!plan) return false;
  if (plan.visibility === 'public') return true;
  if (viewer && viewer.id === plan.creatorId) return true;
  if (viewer && isAdmin(viewer, adminIds)) return true;
  return false;
}

async function rejectUploadLimit(
  rateLimit: AuthAttemptStore | undefined,
  actorId: string,
  now: number,
  json: JsonFn,
): Promise<Response | null> {
  if (!rateLimit) return null;
  const decision = await checkLimit(
    rateLimit,
    uploadActorBucket(actorId),
    COMMUNITY_MEDIA_UPLOAD_MAX_PER_WINDOW,
    now,
    AUTH_WINDOW_MS,
  );
  if (decision.limited) {
    return json({ error: 'Too many uploads. Try again later.' }, 429, {
      'retry-after': String(decision.retryAfterSec),
    });
  }
  return null;
}

export async function handleCommunityMediaRoutes(
  request: Request,
  sub: string,
  json: JsonFn,
  options: CommunityMediaOptions,
): Promise<Response | null> {
  const { community, media, db } = options;
  const now = (options.now ?? Date.now)();

  const mediaMatch = /^\/media\/(.+)$/.exec(sub);
  if (request.method === 'GET' && mediaMatch) {
    if (!media) return json({ error: 'Media storage is not configured.' }, 503);
    const key = decodeURIComponent(mediaMatch[1]);
    const viewer = await optionalAccount(request, db);
    const allowed = await canReadMediaKey(key, community, viewer, options.communityAdminIds);
    if (!allowed) return json({ error: 'Not found.' }, 404);
    const object = await media.get(key);
    if (!object) return json({ error: 'Not found.' }, 404);
    return new Response(object.data, {
      status: 200,
      headers: {
        'content-type': object.contentType,
        'cache-control': 'public, max-age=3600',
        'access-control-allow-origin': '*',
      },
    });
  }

  const previewPut = /^\/plans\/([^/]+)\/preview$/.exec(sub);
  if (request.method === 'PUT' && previewPut) {
    if (!media) return json({ error: 'Media storage is not configured.' }, 503);
    const account = await requireAccount(request, db, json);
    if (account instanceof Response) return account;
    const blocked = await rejectUploadLimit(options.rateLimit, account.id, now, json);
    if (blocked) return blocked;
    const owner = await community.planOwnerId(previewPut[1]);
    if (owner !== account.id) return json({ error: 'Not allowed.' }, 403);
    const contentType = request.headers.get('content-type') || '';
    if (!ALLOWED_IMAGE_TYPES.has(contentType)) return json({ error: 'Use a JPEG, WebP, or PNG image.' }, 400);
    const body = await request.arrayBuffer();
    if (body.byteLength > COMMUNITY_PREVIEW_MAX_BYTES) return json({ error: 'Preview image is too large.' }, 413);
    const key = previewObjectKey(previewPut[1]);
    await media.put(key, body, contentType === 'image/png' ? 'image/jpeg' : contentType);
    await community.setPreviewImageKey(previewPut[1], account.id, key);
    if (options.rateLimit) await options.rateLimit.record(uploadActorBucket(account.id), now);
    return json({ previewImageKey: key });
  }

  const photosPost = /^\/plans\/([^/]+)\/photos$/.exec(sub);
  if (request.method === 'POST' && photosPost) {
    if (!media) return json({ error: 'Media storage is not configured.' }, 503);
    const account = await requireAccount(request, db, json);
    if (account instanceof Response) return account;
    const blocked = await rejectUploadLimit(options.rateLimit, account.id, now, json);
    if (blocked) return blocked;
    const planId = photosPost[1];
    const owner = await community.planOwnerId(planId);
    if (owner !== account.id) return json({ error: 'Not allowed.' }, 403);
    const count = await community.countPlanPhotos(planId);
    if (count >= COMMUNITY_MAX_PHOTOS_PER_PLAN) {
      return json({ error: `A plan can have at most ${COMMUNITY_MAX_PHOTOS_PER_PLAN} photos.` }, 400);
    }
    const contentType = request.headers.get('content-type') || '';
    if (!ALLOWED_IMAGE_TYPES.has(contentType)) return json({ error: 'Use a JPEG, WebP, or PNG image.' }, 400);
    const body = await request.arrayBuffer();
    if (body.byteLength > COMMUNITY_PHOTO_MAX_BYTES) return json({ error: 'Photo is too large.' }, 413);
    const photoId = crypto.randomUUID();
    const key = photoObjectKey(planId, photoId);
    await media.put(key, body, 'image/jpeg');
    const photo = await community.addPlanPhoto({
      id: photoId,
      planId,
      objectKey: key,
      sortOrder: count,
      createdAt: now,
    });
    if (options.rateLimit) await options.rateLimit.record(uploadActorBucket(account.id), now);
    return json({ photo }, 201);
  }

  const photoDelete = /^\/plans\/([^/]+)\/photos\/([^/]+)$/.exec(sub);
  if (request.method === 'DELETE' && photoDelete) {
    const account = await requireAccount(request, db, json);
    if (account instanceof Response) return account;
    const removed = await community.deletePlanPhoto(photoDelete[1], photoDelete[2], account.id);
    if (!removed) return json({ error: 'Photo not found.' }, 404);
    if (media) await media.delete(photoObjectKey(photoDelete[1], photoDelete[2])).catch(() => {});
    return json({ removed: true });
  }

  const photoOrder = /^\/plans\/([^/]+)\/photos\/order$/.exec(sub);
  if (request.method === 'PUT' && photoOrder) {
    const account = await requireAccount(request, db, json);
    if (account instanceof Response) return account;
    let body: { photoIds?: unknown };
    try {
      body = await request.json() as { photoIds?: unknown };
    } catch {
      return json({ error: 'Expected JSON.' }, 400);
    }
    if (!Array.isArray(body.photoIds) || !body.photoIds.every((id) => typeof id === 'string')) {
      return json({ error: 'photoIds must be a list of strings.' }, 400);
    }
    const photos = await community.reorderPlanPhotos(photoOrder[1], account.id, body.photoIds);
    if (!photos) return json({ error: 'Could not reorder photos.' }, 400);
    return json({ photos });
  }

  const photoReport = /^\/plans\/([^/]+)\/photos\/([^/]+)\/report$/.exec(sub);
  if (request.method === 'POST' && photoReport) {
    const account = await optionalAccount(request, db);
    const actorKey = account?.id ?? `ip:${clientIp(request)}`;
    if (options.rateLimit) {
      const decision = await checkLimit(
        options.rateLimit,
        reportActorBucket(actorKey),
        COMMUNITY_REPORT_MAX_PER_WINDOW,
        now,
        AUTH_WINDOW_MS,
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
    const result = await community.addReport(photoReport[1], account?.id ?? null, reason, now, photoReport[2]);
    if (!result.reportCount && !result.photoReportCount) return json({ error: 'Photo not found.' }, 404);
    if (result.duplicate) return json({ reported: true, duplicate: true });
    if (options.rateLimit) await options.rateLimit.record(reportActorBucket(actorKey), now);
    return json({
      reported: true,
      photoReportCount: result.photoReportCount,
      planAutoHidden: result.reportCount >= COMMUNITY_REPORT_HIDE_THRESHOLD,
    });
  }

  return null;
}