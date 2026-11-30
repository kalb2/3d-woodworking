import type { FurnitureProject } from '../../types/furniture.ts';
import type { Account } from '../types.ts';
import type {
  CommunityPlanDetail,
  CommunityPlanPhoto,
  CommunityPlanSummary,
  PlanPreviewSnapshot,
  PlanVisibility,
} from './types.ts';
import type { CommunityPlanInput, CommunityStore } from './store.ts';
import { COMMUNITY_REPORT_HIDE_THRESHOLD } from './types.ts';

const PHOTO_REPORT_HIDE_THRESHOLD = 3;

interface PlanRow {
  id: string;
  creatorId: string;
  title: string;
  description: string;
  project: FurnitureProject;
  preview?: PlanPreviewSnapshot;
  previewImageKey?: string | null;
  publishedAt: number;
  updatedAt: number;
  visibility: PlanVisibility;
  featured: boolean;
  priceTier: number | null;
  reportCount: number;
}

interface PhotoRow {
  id: string;
  planId: string;
  objectKey: string;
  sortOrder: number;
  createdAt: number;
  visibility: PlanVisibility;
  reportCount: number;
}

interface ReportRow {
  id: string;
  planId: string;
  reporterId: string | null;
  reason: string;
  createdAt: number;
  photoId?: string | null;
}

export interface CommunitySnapshot {
  plans: PlanRow[];
  photos: PhotoRow[];
  reports: ReportRow[];
  blocks: [string, string, number][];
  creatorNames: [string, string][];
}

export class MemoryCommunityStore implements CommunityStore {
  private plans = new Map<string, PlanRow>();
  private photos = new Map<string, PhotoRow[]>();
  private reports: ReportRow[] = [];
  private blocks = new Map<string, Set<string>>();
  private creatorNames = new Map<string, string>();

  creatorNameFor(account: Account): string {
    const custom = this.creatorNames.get(account.id);
    if (custom) return custom;
    if (account.displayName.trim()) return account.displayName.trim();
    if (account.username) return account.username;
    return 'Workbench maker';
  }

  snapshot(): CommunitySnapshot {
    return {
      plans: [...this.plans.values()],
      photos: [...this.photos.values()].flat(),
      reports: [...this.reports],
      blocks: [...this.blocks.entries()].flatMap(([blocker, blockedSet]) =>
        [...blockedSet].map((blocked) => [blocker, blocked, 0] as [string, string, number]),
      ),
      creatorNames: [...this.creatorNames.entries()],
    };
  }

  restore(data: Partial<CommunitySnapshot>) {
    this.plans.clear();
    this.photos.clear();
    this.reports = [];
    this.blocks.clear();
    this.creatorNames.clear();
    for (const plan of data.plans ?? []) this.plans.set(plan.id, { ...plan });
    this.photos.clear();
    for (const photo of data.photos ?? []) {
      const list = this.photos.get(photo.planId) ?? [];
      list.push({ ...photo });
      this.photos.set(photo.planId, list);
    }
    this.reports = [...(data.reports ?? [])];
    for (const [blocker, blocked] of data.blocks ?? []) {
      const set = this.blocks.get(blocker) ?? new Set();
      set.add(blocked);
      this.blocks.set(blocker, set);
    }
    for (const [id, name] of data.creatorNames ?? []) this.creatorNames.set(id, name);
  }

  private photoModel(row: PhotoRow): CommunityPlanPhoto {
    return {
      id: row.id,
      planId: row.planId,
      objectKey: row.objectKey,
      sortOrder: row.sortOrder,
      visibility: row.visibility,
      reportCount: row.reportCount,
    };
  }

  private summary(row: PlanRow): CommunityPlanSummary {
    return {
      id: row.id,
      title: row.title,
      description: row.description,
      creatorId: row.creatorId,
      creatorName: this.creatorNames.get(row.creatorId) ?? 'Workbench maker',
      publishedAt: row.publishedAt,
      updatedAt: row.updatedAt,
      featured: row.featured,
      priceTier: row.priceTier,
      preview: row.preview,
      previewImageKey: row.previewImageKey ?? null,
      reportCount: row.reportCount,
      visibility: row.visibility,
    };
  }

  private visiblePhotos(planId: string): CommunityPlanPhoto[] {
    return [...(this.photos.get(planId) ?? [])]
      .filter((row) => row.visibility === 'public')
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((row) => this.photoModel(row));
  }

  async listPublicPlans(options: {
    featuredOnly?: boolean;
    limit: number;
    excludeCreatorIds?: string[];
  }): Promise<CommunityPlanSummary[]> {
    const blocked = new Set(options.excludeCreatorIds ?? []);
    const rows = [...this.plans.values()]
      .filter((row) => row.visibility === 'public')
      .filter((row) => !blocked.has(row.creatorId))
      .filter((row) => !options.featuredOnly || row.featured)
      .sort((a, b) => b.publishedAt - a.publishedAt);
    return rows.slice(0, options.limit).map((row) => this.summary(row));
  }

  async listPlansForCreator(creatorId: string): Promise<CommunityPlanSummary[]> {
    return [...this.plans.values()]
      .filter((row) => row.creatorId === creatorId && row.visibility !== 'removed')
      .sort((a, b) => b.publishedAt - a.publishedAt)
      .map((row) => this.summary(row));
  }

  async getPlan(id: string): Promise<CommunityPlanDetail | null> {
    const row = this.plans.get(id);
    if (!row || row.visibility === 'removed') return null;
    return { ...this.summary(row), project: row.project, photos: this.visiblePhotos(id) };
  }

  async createPlan(input: CommunityPlanInput): Promise<CommunityPlanSummary> {
    const row: PlanRow = {
      id: input.id,
      creatorId: input.creatorId,
      title: input.title,
      description: input.description,
      project: input.project,
      preview: input.preview,
      previewImageKey: input.previewImageKey ?? null,
      publishedAt: input.publishedAt,
      updatedAt: input.updatedAt,
      visibility: 'public',
      featured: input.featured ?? false,
      priceTier: input.priceTier ?? null,
      reportCount: 0,
    };
    this.plans.set(row.id, row);
    return this.summary(row);
  }

  async updatePlan(
    id: string,
    creatorId: string,
    patch: { title?: string; description?: string; visibility?: PlanVisibility },
  ): Promise<CommunityPlanSummary | null> {
    const row = this.plans.get(id);
    if (!row || row.creatorId !== creatorId) return null;
    if (patch.title !== undefined) row.title = patch.title;
    if (patch.description !== undefined) row.description = patch.description;
    if (patch.visibility !== undefined) row.visibility = patch.visibility;
    row.updatedAt = Date.now();
    return this.summary(row);
  }

  async deletePlan(id: string, creatorId: string): Promise<boolean> {
    const row = this.plans.get(id);
    if (!row || row.creatorId !== creatorId) return false;
    row.visibility = 'removed';
    row.updatedAt = Date.now();
    return true;
  }

  async setPlanModeration(
    id: string,
    patch: { visibility?: PlanVisibility; featured?: boolean },
  ): Promise<CommunityPlanSummary | null> {
    const row = this.plans.get(id);
    if (!row) return null;
    if (patch.visibility !== undefined) row.visibility = patch.visibility;
    if (patch.featured !== undefined) row.featured = patch.featured;
    row.updatedAt = Date.now();
    return this.summary(row);
  }

  async addReport(
    planId: string,
    reporterId: string | null,
    reason: string,
    createdAt: number,
    photoId?: string | null,
  ): Promise<{ duplicate: boolean; reportCount: number; photoReportCount?: number }> {
    const row = this.plans.get(planId);
    if (!row) return { duplicate: false, reportCount: 0 };
    if (reporterId && this.reports.some((item) => item.planId === planId && item.reporterId === reporterId
      && (photoId ? item.photoId === photoId : !item.photoId))) {
      return { duplicate: true, reportCount: row.reportCount };
    }
    this.reports.push({ id: crypto.randomUUID(), planId, reporterId, reason, createdAt, photoId: photoId ?? null });
    if (photoId) {
      const list = this.photos.get(planId) ?? [];
      const photo = list.find((item) => item.id === photoId);
      if (!photo) return { duplicate: false, reportCount: row.reportCount };
      photo.reportCount += 1;
      if (photo.reportCount >= PHOTO_REPORT_HIDE_THRESHOLD) photo.visibility = 'hidden';
      return { duplicate: false, reportCount: row.reportCount, photoReportCount: photo.reportCount };
    }
    row.reportCount += 1;
    if (row.reportCount >= COMMUNITY_REPORT_HIDE_THRESHOLD) row.visibility = 'hidden';
    return { duplicate: false, reportCount: row.reportCount };
  }

  async listBlockedCreatorIds(blockerId: string): Promise<string[]> {
    return [...(this.blocks.get(blockerId) ?? [])];
  }

  async blockUser(blockerId: string, blockedId: string, _createdAt: number): Promise<void> {
    if (blockerId === blockedId) return;
    const set = this.blocks.get(blockerId) ?? new Set();
    set.add(blockedId);
    this.blocks.set(blockerId, set);
  }

  async unblockUser(blockerId: string, blockedId: string): Promise<void> {
    const set = this.blocks.get(blockerId);
    if (!set) return;
    set.delete(blockedId);
    if (!set.size) this.blocks.delete(blockerId);
  }

  async deletePlansForCreator(creatorId: string): Promise<void> {
    for (const row of this.plans.values()) {
      if (row.creatorId === creatorId) row.visibility = 'removed';
    }
  }

  async setPreviewImageKey(planId: string, creatorId: string, key: string): Promise<boolean> {
    const row = this.plans.get(planId);
    if (!row || row.creatorId !== creatorId) return false;
    row.previewImageKey = key;
    row.updatedAt = Date.now();
    return true;
  }

  async listPlanPhotos(planId: string): Promise<CommunityPlanPhoto[]> {
    return this.visiblePhotos(planId);
  }

  async countPlanPhotos(planId: string): Promise<number> {
    return (this.photos.get(planId) ?? []).filter((row) => row.visibility !== 'removed').length;
  }

  async addPlanPhoto(input: {
    id: string;
    planId: string;
    objectKey: string;
    sortOrder: number;
    createdAt: number;
  }): Promise<CommunityPlanPhoto> {
    const row: PhotoRow = {
      id: input.id,
      planId: input.planId,
      objectKey: input.objectKey,
      sortOrder: input.sortOrder,
      createdAt: input.createdAt,
      visibility: 'public',
      reportCount: 0,
    };
    const list = this.photos.get(input.planId) ?? [];
    list.push(row);
    this.photos.set(input.planId, list);
    return this.photoModel(row);
  }

  async deletePlanPhoto(planId: string, photoId: string, creatorId: string): Promise<boolean> {
    const row = this.plans.get(planId);
    if (!row || row.creatorId !== creatorId) return false;
    const list = this.photos.get(planId) ?? [];
    const next = list.filter((item) => item.id !== photoId);
    if (next.length === list.length) return false;
    this.photos.set(planId, next);
    return true;
  }

  async reorderPlanPhotos(planId: string, creatorId: string, photoIds: string[]): Promise<CommunityPlanPhoto[] | null> {
    const row = this.plans.get(planId);
    if (!row || row.creatorId !== creatorId) return null;
    const list = this.photos.get(planId) ?? [];
    if (photoIds.length !== list.length) return null;
    const byId = new Map(list.map((item) => [item.id, item]));
    const reordered = photoIds.map((id, index) => {
      const item = byId.get(id);
      if (!item) throw new Error('missing photo');
      item.sortOrder = index;
      return item;
    });
    this.photos.set(planId, reordered);
    return reordered.map((item) => this.photoModel(item));
  }

  async getPhoto(planId: string, photoId: string): Promise<CommunityPlanPhoto | null> {
    const photo = (this.photos.get(planId) ?? []).find((item) => item.id === photoId);
    return photo ? this.photoModel(photo) : null;
  }

  async hidePhoto(planId: string, photoId: string): Promise<void> {
    const photo = (this.photos.get(planId) ?? []).find((item) => item.id === photoId);
    if (photo) photo.visibility = 'hidden';
  }

  async planOwnerId(planId: string): Promise<string | null> {
    return this.plans.get(planId)?.creatorId ?? null;
  }
}