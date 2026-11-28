import type { FurnitureProject } from '../types/furniture.ts';
import { request, syncServerConfigured } from './client.ts';
import type { CommunityPlanDetail, CommunityPlanSummary, ReportReason } from './community/types.ts';

export const COMMUNITY_UNAVAILABLE = 'Community needs cloud sync. Sign in from Profile first.';

function communityRequest<T>(path: string, init: RequestInit = {}, token?: string | null): Promise<T> {
  if (!syncServerConfigured()) throw new Error(COMMUNITY_UNAVAILABLE);
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('content-type')) headers.set('content-type', 'application/json');
  if (token) headers.set('authorization', `Bearer ${token}`);
  return request<T>(path, { ...init, headers });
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

export function blockCommunityCreator(token: string, accountId: string): Promise<{ blocked: boolean }> {
  return communityRequest('/community/blocks', {
    method: 'POST',
    body: JSON.stringify({ accountId }),
  }, token);
}

export function unblockCommunityCreator(token: string, accountId: string): Promise<{ unblocked: boolean }> {
  return communityRequest(`/community/blocks/${accountId}`, { method: 'DELETE' }, token);
}
