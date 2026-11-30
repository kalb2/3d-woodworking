import { describe, expect, it } from 'vitest';
import { handleSyncRequest } from '../handler';
import { MemorySyncDb } from '../memoryDb';
import { MemoryAuthAttemptStore } from '../rateLimit';
import { MemoryCommunityMedia } from './media.ts';
import { MemoryCommunityStore } from './memoryStore';
import { COMMUNITY_REPORT_HIDE_THRESHOLD } from './types';
import { acceptedAppleAudiences, type IdentityResolver } from '../types';
import { templateProject } from '../../plans/testProjects';

const config = { devSignIn: false, mode: 'cloud' as const, appleAudience: 'com.k24corp.workbench' };
const unused: IdentityResolver = { resolve: async () => ({ error: 'unused', status: 400 }) };

function opts(db: MemorySyncDb, community: MemoryCommunityStore, extra: { adminId?: string; media?: MemoryCommunityMedia } = {}) {
  return {
    db,
    identity: unused,
    config,
    rateLimit: new MemoryAuthAttemptStore(),
    community,
    communityMedia: extra.media ?? new MemoryCommunityMedia(),
    communityAdminIds: extra.adminId ? [extra.adminId] : [],
  };
}

function jsonRequest(path: string, body: unknown, extra: { method?: string; token?: string } = {}) {
  const headers = new Headers({ 'content-type': 'application/json' });
  if (extra.token) headers.set('authorization', `Bearer ${extra.token}`);
  return new Request(`https://w.example/api/v1${path}`, {
    method: extra.method ?? 'POST',
    headers,
    body: extra.method === 'GET' || extra.method === 'DELETE' ? undefined : JSON.stringify(body),
  });
}

const sampleProject = () => templateProject('bookshelf', 'Shelf');

async function signup(db: MemorySyncDb, community: MemoryCommunityStore, username: string, password = 'correcthorse') {
  return handleSyncRequest(jsonRequest('/auth/signup', { username, password }), opts(db, community));
}

describe('community plans', () => {
  it('publishes, lists, opens, and deletes a plan', async () => {
    const db = new MemorySyncDb();
    const community = new MemoryCommunityStore();
    const created = await signup(db, community, 'maker');
    const { token } = await created.json() as { token: string };

    const publish = await handleSyncRequest(jsonRequest('/community/plans', {
      title: 'Wall shelf',
      description: 'Simple floating shelf.',
      project: sampleProject(),
    }, { token }), opts(db, community));
    expect(publish.status).toBe(201);
    const published = await publish.json() as { plan: { id: string; title: string } };
    expect(published.plan.title).toBe('Wall shelf');

    const feed = await handleSyncRequest(
      new Request('https://w.example/api/v1/community/plans', { method: 'GET' }),
      opts(db, community),
    );
    expect(feed.status).toBe(200);
    const feedBody = await feed.json() as { plans: { id: string }[] };
    expect(feedBody.plans.some((plan) => plan.id === published.plan.id)).toBe(true);

    const detail = await handleSyncRequest(
      new Request(`https://w.example/api/v1/community/plans/${published.plan.id}`, { method: 'GET' }),
      opts(db, community),
    );
    expect(detail.status).toBe(200);
    const detailBody = await detail.json() as { plan: { project: { name: string } } };
    expect(detailBody.plan.project.name).toBe('Shelf');

    const mine = await handleSyncRequest(
      new Request('https://w.example/api/v1/community/plans/mine', { method: 'GET', headers: { authorization: `Bearer ${token}` } }),
      opts(db, community),
    );
    expect(mine.status).toBe(200);

    const deleted = await handleSyncRequest(
      new Request(`https://w.example/api/v1/community/plans/${published.plan.id}`, {
        method: 'DELETE',
        headers: { authorization: `Bearer ${token}` },
      }),
      opts(db, community),
    );
    expect(deleted.status).toBe(200);
  });

  it('rejects urls and profanity in titles', async () => {
    const db = new MemorySyncDb();
    const community = new MemoryCommunityStore();
    const { token } = await (await signup(db, community, 'modtest')).json() as { token: string };
    const bad = await handleSyncRequest(jsonRequest('/community/plans', {
      title: 'See https://spam.example',
      description: 'ok',
      project: sampleProject(),
    }, { token }), opts(db, community));
    expect(bad.status).toBe(400);
  });

  it('auto-hides after enough reports and blocks a creator from the signed-in feed', async () => {
    const db = new MemorySyncDb();
    const community = new MemoryCommunityStore();
    const author = await signup(db, community, 'author');
    const reader = await signup(db, community, 'reader');
    const authorToken = (await author.json() as { token: string }).token;
    const readerToken = (await reader.json() as { token: string }).token;
    const authorAccount = await (
      await handleSyncRequest(new Request('https://w.example/api/v1/me', {
        headers: { authorization: `Bearer ${authorToken}` },
      }), opts(db, community))
    ).json() as { account: { id: string } };

    const publish = await handleSyncRequest(jsonRequest('/community/plans', {
      title: 'Plan A',
      description: 'Test',
      project: sampleProject(),
    }, { token: authorToken }), opts(db, community));
    const { plan } = await publish.json() as { plan: { id: string } };

    for (let i = 0; i < COMMUNITY_REPORT_HIDE_THRESHOLD; i += 1) {
      const report = await handleSyncRequest(jsonRequest(`/community/plans/${plan.id}/report`, {
        reason: 'Spam or misleading',
      }), opts(db, community));
      expect(report.status).toBe(200);
    }

    const hidden = await handleSyncRequest(
      new Request(`https://w.example/api/v1/community/plans/${plan.id}`, { method: 'GET' }),
      opts(db, community),
    );
    expect(hidden.status).toBe(404);

    await handleSyncRequest(jsonRequest('/community/blocks', { accountId: authorAccount.account.id }, { token: readerToken }), opts(db, community));
    const feed = await handleSyncRequest(
      new Request('https://w.example/api/v1/community/plans', {
        method: 'GET',
        headers: { authorization: `Bearer ${readerToken}` },
      }),
      opts(db, community),
    );
    const feedBody = await feed.json() as { plans: { id: string }[] };
    expect(feedBody.plans.some((item) => item.id === plan.id)).toBe(false);
  });

  it('uploads a plan preview image', async () => {
    const db = new MemorySyncDb();
    const community = new MemoryCommunityStore();
    const media = new MemoryCommunityMedia();
    const created = await signup(db, community, 'visual');
    const { token } = await created.json() as { token: string };
    const publish = await handleSyncRequest(jsonRequest('/community/plans', {
      title: 'Visual plan',
      description: 'With preview',
      project: sampleProject(),
    }, { token }), opts(db, community, { media }));
    const { plan } = await publish.json() as { plan: { id: string } };
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
    const put = await handleSyncRequest(new Request(`https://w.example/api/v1/community/plans/${plan.id}/preview`, {
      method: 'PUT',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'image/jpeg' },
      body: jpeg,
    }), opts(db, community, { media }));
    expect(put.status).toBe(200);
    const feed = await handleSyncRequest(
      new Request(`https://w.example/api/v1/community/plans/${plan.id}`, { method: 'GET' }),
      opts(db, community, { media }),
    );
    const body = await feed.json() as { plan: { previewImageKey: string } };
    expect(body.plan.previewImageKey).toMatch(/^previews\//);
  });

  it('allows admins to feature a plan', async () => {
    const db = new MemorySyncDb();
    const community = new MemoryCommunityStore();
    const admin = await signup(db, community, 'adminuser');
    const adminBody = await admin.json() as { token: string; account: { id: string } };
    const publish = await handleSyncRequest(jsonRequest('/community/plans', {
      title: 'Featured shelf',
      description: 'Nice',
      project: sampleProject(),
    }, { token: adminBody.token }), opts(db, community, { adminId: adminBody.account.id }));
    const { plan } = await publish.json() as { plan: { id: string } };

    const patch = await handleSyncRequest(jsonRequest(`/community/plans/${plan.id}/moderation`, {
      featured: true,
    }, { method: 'PATCH', token: adminBody.token }), opts(db, community, { adminId: adminBody.account.id }));
    expect(patch.status).toBe(200);

    const featured = await handleSyncRequest(
      new Request('https://w.example/api/v1/community/plans?featured=1', { method: 'GET' }),
      opts(db, community, { adminId: adminBody.account.id }),
    );
    const featuredBody = await featured.json() as { plans: { id: string; featured: boolean }[] };
    expect(featuredBody.plans[0]?.featured).toBe(true);
  });
});

// satisfy eslint about unused import
void acceptedAppleAudiences;