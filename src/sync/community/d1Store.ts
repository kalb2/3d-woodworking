import type { D1Like } from '../d1Db.ts';
import type { Account } from '../types.ts';
import type { CommunityPlanDetail, CommunityPlanSummary, PlanPreviewSnapshot, PlanVisibility } from './types.ts';
import type { CommunityPlanInput, CommunityStore } from './store.ts';
import type { FurnitureProject } from '../../types/furniture.ts';

interface PlanRow {
  id: string;
  creator_id: string;
  title: string;
  description: string;
  payload: string;
  preview_json: string | null;
  published_at: number;
  updated_at: number;
  visibility: PlanVisibility;
  featured: number;
  price_tier: number | null;
  report_count: number;
  display_name: string;
  username: string | null;
}

function summaryFromRow(row: PlanRow): CommunityPlanSummary {
  let preview: PlanPreviewSnapshot | undefined;
  if (row.preview_json) {
    try {
      preview = JSON.parse(row.preview_json) as PlanPreviewSnapshot;
    } catch {
      preview = undefined;
    }
  }
  const creatorName = row.display_name?.trim()
    || row.username?.trim()
    || 'Workbench maker';
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    creatorId: row.creator_id,
    creatorName,
    publishedAt: row.published_at,
    updatedAt: row.updated_at,
    featured: row.featured === 1,
    priceTier: row.price_tier,
    preview,
    reportCount: row.report_count,
    visibility: row.visibility,
  };
}

const PLAN_SELECT = `
  SELECT p.id, p.creator_id, p.title, p.description, p.payload, p.preview_json,
         p.published_at, p.updated_at, p.visibility, p.featured, p.price_tier, p.report_count,
         a.display_name, a.username
  FROM community_plans p
  JOIN accounts a ON a.id = p.creator_id
`;

export class D1CommunityStore implements CommunityStore {
  private readonly db: D1Like;

  constructor(db: D1Like) {
    this.db = db;
  }

  creatorNameFor(account: Account): string {
    if (account.displayName.trim()) return account.displayName.trim();
    if (account.username) return account.username;
    return 'Workbench maker';
  }

  async listPublicPlans(options: {
    featuredOnly?: boolean;
    limit: number;
    excludeCreatorIds?: string[];
  }): Promise<CommunityPlanSummary[]> {
    const blocked = options.excludeCreatorIds ?? [];
    const limit = Math.max(1, Math.min(options.limit, 80));
    let query = `${PLAN_SELECT} WHERE p.visibility = 'public'`;
    if (options.featuredOnly) query += ' AND p.featured = 1';
    query += ' ORDER BY p.published_at DESC LIMIT ?';
    const result = await this.db.prepare(query).bind(limit * 2).all<PlanRow>();
    return result.results
      .filter((row) => !blocked.includes(row.creator_id))
      .slice(0, limit)
      .map(summaryFromRow);
  }

  async listPlansForCreator(creatorId: string): Promise<CommunityPlanSummary[]> {
    const result = await this.db.prepare(
      `${PLAN_SELECT} WHERE p.creator_id = ? AND p.visibility != 'removed' ORDER BY p.published_at DESC`,
    ).bind(creatorId).all<PlanRow>();
    return result.results.map(summaryFromRow);
  }

  async getPlan(id: string): Promise<CommunityPlanDetail | null> {
    const row = await this.db.prepare(`${PLAN_SELECT} WHERE p.id = ? AND p.visibility != 'removed'`)
      .bind(id).first<PlanRow>();
    if (!row) return null;
    const project = JSON.parse(row.payload) as FurnitureProject;
    return { ...summaryFromRow(row), project };
  }

  async createPlan(input: CommunityPlanInput): Promise<CommunityPlanSummary> {
    const previewJson = input.preview ? JSON.stringify(input.preview) : null;
    const payload = JSON.stringify(input.project);
    await this.db.prepare(
      `INSERT INTO community_plans
       (id, creator_id, title, description, payload, preview_json, published_at, updated_at, visibility, featured, price_tier, report_count)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'public', ?, ?, 0)`,
    ).bind(
      input.id,
      input.creatorId,
      input.title,
      input.description,
      payload,
      previewJson,
      input.publishedAt,
      input.updatedAt,
      input.featured ? 1 : 0,
      input.priceTier ?? null,
    ).run();
    const created = await this.getPlan(input.id);
    if (!created) throw new Error('Plan insert failed.');
    return created;
  }

  async updatePlan(
    id: string,
    creatorId: string,
    patch: { title?: string; description?: string; visibility?: PlanVisibility },
  ): Promise<CommunityPlanSummary | null> {
    const existing = await this.db.prepare(
      'SELECT creator_id FROM community_plans WHERE id = ?',
    ).bind(id).first<{ creator_id: string }>();
    if (!existing || existing.creator_id !== creatorId) return null;
    const title = patch.title;
    const description = patch.description;
    const visibility = patch.visibility;
    const now = Date.now();
    await this.db.prepare(
      `UPDATE community_plans SET
         title = COALESCE(?, title),
         description = COALESCE(?, description),
         visibility = COALESCE(?, visibility),
         updated_at = ?
       WHERE id = ?`,
    ).bind(title ?? null, description ?? null, visibility ?? null, now, id).run();
    const row = await this.db.prepare(`${PLAN_SELECT} WHERE p.id = ?`).bind(id).first<PlanRow>();
    return row ? summaryFromRow(row) : null;
  }

  async deletePlan(id: string, creatorId: string): Promise<boolean> {
    const existing = await this.db.prepare(
      'SELECT creator_id FROM community_plans WHERE id = ?',
    ).bind(id).first<{ creator_id: string }>();
    if (!existing || existing.creator_id !== creatorId) return false;
    await this.db.prepare(
      `UPDATE community_plans SET visibility = 'removed', updated_at = ? WHERE id = ?`,
    ).bind(Date.now(), id).run();
    return true;
  }

  async setPlanModeration(
    id: string,
    patch: { visibility?: PlanVisibility; featured?: boolean },
  ): Promise<CommunityPlanSummary | null> {
    const featured = patch.featured === undefined ? null : (patch.featured ? 1 : 0);
    await this.db.prepare(
      `UPDATE community_plans SET
         visibility = COALESCE(?, visibility),
         featured = COALESCE(?, featured),
         updated_at = ?
       WHERE id = ?`,
    ).bind(patch.visibility ?? null, featured, Date.now(), id).run();
    const row = await this.db.prepare(`${PLAN_SELECT} WHERE p.id = ?`).bind(id).first<PlanRow>();
    return row ? summaryFromRow(row) : null;
  }

  async addReport(
    planId: string,
    reporterId: string | null,
    reason: string,
    createdAt: number,
  ): Promise<{ duplicate: boolean; reportCount: number }> {
    const plan = await this.db.prepare(
      'SELECT report_count FROM community_plans WHERE id = ? AND visibility != ?',
    ).bind(planId, 'removed').first<{ report_count: number }>();
    if (!plan) return { duplicate: false, reportCount: 0 };
    if (reporterId) {
      const existing = await this.db.prepare(
        'SELECT id FROM community_reports WHERE plan_id = ? AND reporter_id = ?',
      ).bind(planId, reporterId).first<{ id: string }>();
      if (existing) return { duplicate: true, reportCount: plan.report_count };
    }
    const id = crypto.randomUUID();
    await this.db.prepare(
      'INSERT INTO community_reports (id, plan_id, reporter_id, reason, created_at) VALUES (?, ?, ?, ?, ?)',
    ).bind(id, planId, reporterId, reason, createdAt).run();
    const reportCount = plan.report_count + 1;
    await this.db.prepare(
      'UPDATE community_plans SET report_count = ?, updated_at = ? WHERE id = ?',
    ).bind(reportCount, createdAt, planId).run();
    return { duplicate: false, reportCount };
  }

  async listBlockedCreatorIds(blockerId: string): Promise<string[]> {
    const result = await this.db.prepare(
      'SELECT blocked_id FROM community_blocks WHERE blocker_id = ?',
    ).bind(blockerId).all<{ blocked_id: string }>();
    return result.results.map((row) => row.blocked_id);
  }

  async blockUser(blockerId: string, blockedId: string, createdAt: number): Promise<void> {
    if (blockerId === blockedId) return;
    await this.db.prepare(
      `INSERT INTO community_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)
       ON CONFLICT(blocker_id, blocked_id) DO NOTHING`,
    ).bind(blockerId, blockedId, createdAt).run();
  }

  async unblockUser(blockerId: string, blockedId: string): Promise<void> {
    await this.db.prepare(
      'DELETE FROM community_blocks WHERE blocker_id = ? AND blocked_id = ?',
    ).bind(blockerId, blockedId).run();
  }

  async deletePlansForCreator(creatorId: string): Promise<void> {
    await this.db.prepare(
      `UPDATE community_plans SET visibility = 'removed', updated_at = ? WHERE creator_id = ?`,
    ).bind(Date.now(), creatorId).run();
  }
}