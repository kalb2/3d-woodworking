import type { FurnitureProject } from '../types/furniture.ts';
import { request, syncBaseUrl, syncServerConfigured } from './client.ts';
import { API_PREFIX } from './types.ts';
import type {
  CommunityPlanDetail,
  CommunityPlanPhoto,
  CommunityPlanSummary,
  ReportReason,
} from './community/types.ts';

export const COMMUNITY_UNAVAILABLE = 'Community needs cloud sync. Sign in from Profile first.';

function communityRequest<T>(path: string, init: RequestInit = {}, token?: string | null): Promise<T> {
  if (!syncServerConfigured()) throw new Error(COMMUNITY_UNAVAILABLE);
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('content-type')) headers.set('content-type', 'application/json');
  if (token) headers.set('authorization', `Bearer ${token}`);
  return request<T>(path, { ...init, headers });
}

export function communityMediaUrl(objectKey: string): string {
  if (!objectKey || !syncServerConfigured()) return '';
  const encoded = objectKey.split('/').map(encodeURIComponent).join('/');
  return `${syncBaseUrl()}${API_PREFIX}/community/media/${encoded}`;
}

export function fetchCommunityFeed(options: {
  featuredOnly?: boolean;
  token?: string | null;
  limit?: number;
} = {}): Promise<{ plans: CommunityPlanSummary[] }> {
  const query = new URLSearchParams();
  if (options.featuredOnly) query.set('featured', '1');
  if (options.limit) query.set('limit', String(options.limit));
  const suffix = query.size ? `?${query}` : '';
  return communityRequest(`/community/plans${suffix}`, { method: 'GET' }, options.token);
}

export function fetchMyCommunityPlans(token: string): Promise<{ plans: CommunityPlanSummary[] }> {
  return communityRequest('/community/plans/mine', { method: 'GET' }, token);
}

export function fetchCommunityPlan(id: string, token?: string | null): Promise<{ plan: CommunityPlanDetail }> {
  return communityRequest(`/community/plans/${id}`, { method: 'GET' }, token);
}

export function publishCommunityPlan(
  token: string,
  input: { title: string; description: string; project: FurnitureProject },
): Promise<{ plan: CommunityPlanSummary }> {
  return communityRequest('/community/plans', {
    method: 'POST',
    body: JSON.stringify(input),
  }, token);
}

export async function uploadPlanPreview(token: string, planId: string, blob: Blob): Promise<{ previewImageKey: string }> {
  return communityRequest(`/community/plans/${planId}/preview`, {
    method: 'PUT',
    headers: { 'content-type': blob.type || 'image/jpeg' },
    body: blob,
  }, token);
}

export async function uploadPlanPhoto(token: string, planId: string, blob: Blob): Promise<{ photo: CommunityPlanPhoto }> {
  return communityRequest(`/community/plans/${planId}/photos`, {
    method: 'POST',
    headers: { 'content-type': blob.type || 'image/jpeg' },
    body: blob,
  }, token);
}

export function deletePlanPhoto(token: string, planId: string, photoId: string): Promise<{ removed: boolean }> {
  return communityRequest(`/community/plans/${planId}/photos/${photoId}`, { method: 'DELETE' }, token);
}

export function reorderPlanPhotos(token: string, planId: string, photoIds: string[]): Promise<{ photos: CommunityPlanPhoto[] }> {
  return communityRequest(`/community/plans/${planId}/photos/order`, {
    method: 'PUT',
    body: JSON.stringify({ photoIds }),
  }, token);
}

export function deleteCommunityPlan(token: string, planId: string): Promise<{ removed: boolean }> {
  return communityRequest(`/community/plans/${planId}`, { method: 'DELETE' }, token);
}

export function reportCommunityPlan(
  token: string | null,
  planId: string,
  reason: ReportReason,
): Promise<{ reported: boolean; duplicate?: boolean; autoHidden?: boolean }> {
  return communityRequest(`/community/plans/${planId}/report`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  }, token);
}

export function reportPlanPhoto(
  token: string | null,
  planId: string,
  photoId: string,
  reason: ReportReason,
): Promise<{ reported: boolean; duplicate?: boolean }> {
  return communityRequest(`/community/plans/${planId}/photos/${photoId}/report`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  }, token);
}

export function blockCommunityCreator(token: string, accountId: string): Promise<{ blocked: boolean }> {
  return communityRequest('/community/blocks', {
    method: 'POST',
    body: JSON.stringify({ accountId }),
  }, token);
}

export function unblockCommunityCreator(token: string, accountId: string): Promise<{ unblocked: boolean }> {
  return communityRequest(`/community/blocks/${accountId}`, { method: 'DELETE' }, token);
}