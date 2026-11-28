import type { D1Like } from '../d1Db.ts';
import type { Account } from '../types.ts';
import type {
  CommunityPlanDetail,
  CommunityPlanPhoto,
  CommunityPlanSummary,
  PlanPreviewSnapshot,
  PlanVisibility,
} from './types.ts';
import { COMMUNITY_REPORT_HIDE_THRESHOLD } from './types.ts';
import type { CommunityPlanInput, CommunityStore } from './store.ts';
import type { FurnitureProject } from '../../types/furniture.ts';

const PHOTO_REPORT_HIDE_THRESHOLD = 3;

interface PlanRow {
  id: string;
  creator_id: string;
  title: string;
  description: string;
  payload: string;
  preview_json: string | null;
  preview_image_key: string | null;
  published_at: number;
  updated_at: number;
  visibility: PlanVisibility;
  featured: number;
  price_tier: number | null;
  report_count: number;
  display_name: string;
  username: string | null;
}

interface PhotoRow {
  id: string;
  plan_id: string;
  object_key: string;
  sort_order: number;
  visibility: PlanVisibility;
  report_count: number;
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
    previewImageKey: row.preview_image_key,
    reportCount: row.report_count,
    visibility: row.visibility,
  };
}

function photoFromRow(row: PhotoRow): CommunityPlanPhoto {
  return {
    id: row.id,
    planId: row.plan_id,
    objectKey: row.object_key,
    sortOrder: row.sort_order,
    visibility: row.visibility,
    reportCount: row.report_count,
  };
}

const PLAN_SELECT = `
  SELECT p.id, p.creator_id, p.title, p.description, p.payload, p.preview_json,
         p.preview_image_key, p.published_at, p.updated_at, p.visibility, p.featured, p.price_tier, p.report_count,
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

  private async loadPhotos(planId: string): Promise<CommunityPlanPhoto[]> {
    const result = await this.db.prepare(
      `SELECT id, plan_id, object_key, sort_order, visibility, report_count
       FROM community_plan_photos WHERE plan_id = ? AND visibility = 'public' ORDER BY sort_order`,
    ).bind(planId).all<PhotoRow>();
    return result.results.map(photoFromRow);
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
    return { ...summaryFromRow(row), project, photos: await this.loadPhotos(id) };
  }

  async createPlan(input: CommunityPlanInput): Promise<CommunityPlanSummary> {
    const previewJson = input.preview ? JSON.stringify(input.preview) : null;
    const payload = JSON.stringify(input.project);
    await this.db.prepare(
      `INSERT INTO community_plans
       (id, creator_id, title, description, payload, preview_json, preview_image_key, published_at, updated_at, visibility, featured, price_tier, report_count)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'public', ?, ?, 0)`,
    ).bind(
      input.id,
      input.creatorId,
      input.title,
      input.description,
      payload,
      previewJson,
      input.previewImageKey ?? null,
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
    const now = Date.now();
    await this.db.prepare(
      `UPDATE community_plans SET
         title = COALESCE(?, title),
         description = COALESCE(?, description),
         visibility = COALESCE(?, visibility),
         updated_at = ?
       WHERE id = ?`,
    ).bind(patch.title ?? null, patch.description ?? null, patch.visibility ?? null, now, id).run();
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
    photoId?: string | null,
  ): Promise<{ duplicate: boolean; reportCount: number; photoReportCount?: number }> {
    const plan = await this.db.prepare(
      'SELECT report_count FROM community_plans WHERE id = ? AND visibility != ?',
    ).bind(planId, 'removed').first<{ report_count: number }>();
    if (!plan) return { duplicate: false, reportCount: 0 };
    if (reporterId) {
      const existing = await this.db.prepare(
        photoId
          ? 'SELECT id FROM community_reports WHERE plan_id = ? AND reporter_id = ? AND photo_id = ?'
          : 'SELECT id FROM community_reports WHERE plan_id = ? AND reporter_id = ? AND photo_id IS NULL',
      ).bind(planId, reporterId, ...(photoId ? [photoId] : [])).first<{ id: string }>();
      if (existing) return { duplicate: true, reportCount: plan.report_count };
    }
    await this.db.prepare(
      'INSERT INTO community_reports (id, plan_id, reporter_id, reason, created_at, photo_id) VALUES (?, ?, ?, ?, ?, ?)',
    ).bind(crypto.randomUUID(), planId, reporterId, reason, createdAt, photoId ?? null).run();
    if (photoId) {
      const photo = await this.db.prepare(
        'SELECT report_count FROM community_plan_photos WHERE id = ? AND plan_id = ?',
      ).bind(photoId, planId).first<{ report_count: number }>();
      if (!photo) return { duplicate: false, reportCount: plan.report_count };
      const photoReportCount = photo.report_count + 1;
      await this.db.prepare(
        'UPDATE community_plan_photos SET report_count = ?, visibility = CASE WHEN ? >= ? THEN ? ELSE visibility END WHERE id = ?',
      ).bind(photoReportCount, photoReportCount, PHOTO_REPORT_HIDE_THRESHOLD, 'hidden', photoId).run();
      return { duplicate: false, reportCount: plan.report_count, photoReportCount };
    }
    const reportCount = plan.report_count + 1;
    await this.db.prepare(
      'UPDATE community_plans SET report_count = ?, visibility = CASE WHEN ? >= ? THEN ? ELSE visibility END, updated_at = ? WHERE id = ?',
    ).bind(reportCount, reportCount, COMMUNITY_REPORT_HIDE_THRESHOLD, 'hidden', createdAt, planId).run();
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

  async setPreviewImageKey(planId: string, creatorId: string, key: string): Promise<boolean> {
    const updated = await this.db.prepare(
      `UPDATE community_plans SET preview_image_key = ?, updated_at = ?
       WHERE id = ? AND creator_id = ?`,
    ).bind(key, Date.now(), planId, creatorId).run();
    return Boolean(updated);
  }

  async listPlanPhotos(planId: string): Promise<CommunityPlanPhoto[]> {
    return this.loadPhotos(planId);
  }

  async countPlanPhotos(planId: string): Promise<number> {
    const row = await this.db.prepare(
      `SELECT COUNT(*) AS n FROM community_plan_photos WHERE plan_id = ? AND visibility != 'removed'`,
    ).bind(planId).first<{ n: number }>();
    return Number(row?.n ?? 0);
  }

  async addPlanPhoto(input: {
    id: string;
    planId: string;
    objectKey: string;
    sortOrder: number;
    createdAt: number;
  }): Promise<CommunityPlanPhoto> {
    await this.db.prepare(
      `INSERT INTO community_plan_photos (id, plan_id, object_key, sort_order, created_at, visibility, report_count)
       VALUES (?, ?, ?, ?, ?, 'public', 0)`,
    ).bind(input.id, input.planId, input.objectKey, input.sortOrder, input.createdAt).run();
    const row = await this.db.prepare(
      `SELECT id, plan_id, object_key, sort_order, visibility, report_count FROM community_plan_photos WHERE id = ?`,
    ).bind(input.id).first<PhotoRow>();
    if (!row) throw new Error('Photo insert failed.');
    return photoFromRow(row);
  }

  async deletePlanPhoto(planId: string, photoId: string, creatorId: string): Promise<boolean> {
    const owner = await this.planOwnerId(planId);
    if (owner !== creatorId) return false;
    await this.db.prepare(
      `UPDATE community_plan_photos SET visibility = 'removed' WHERE id = ? AND plan_id = ?`,
    ).bind(photoId, planId).run();
    return true;
  }

  async reorderPlanPhotos(planId: string, creatorId: string, photoIds: string[]): Promise<CommunityPlanPhoto[] | null> {
    const owner = await this.planOwnerId(planId);
    if (owner !== creatorId) return null;
    const count = await this.countPlanPhotos(planId);
    if (photoIds.length !== count) return null;
    for (let i = 0; i < photoIds.length; i += 1) {
      await this.db.prepare(
        'UPDATE community_plan_photos SET sort_order = ? WHERE id = ? AND plan_id = ?',
      ).bind(i, photoIds[i], planId).run();
    }
    return this.loadPhotos(planId);
  }

  async getPhoto(planId: string, photoId: string): Promise<CommunityPlanPhoto | null> {
    const row = await this.db.prepare(
      `SELECT id, plan_id, object_key, sort_order, visibility, report_count
       FROM community_plan_photos WHERE id = ? AND plan_id = ?`,
    ).bind(photoId, planId).first<PhotoRow>();
    return row ? photoFromRow(row) : null;
  }

  async hidePhoto(planId: string, photoId: string): Promise<void> {
    await this.db.prepare(
      `UPDATE community_plan_photos SET visibility = 'hidden' WHERE id = ? AND plan_id = ?`,
    ).bind(photoId, planId).run();
  }

  async planOwnerId(planId: string): Promise<string | null> {
    const row = await this.db.prepare('SELECT creator_id FROM community_plans WHERE id = ?').bind(planId).first<{ creator_id: string }>();
    return row?.creator_id ?? null;
  }
}