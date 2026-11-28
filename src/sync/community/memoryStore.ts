import type { FurnitureProject } from '../../types/furniture.ts';
import type { Account } from '../types.ts';
import type { CommunityPlanDetail, CommunityPlanSummary, PlanPreviewSnapshot, PlanVisibility } from './types.ts';
import type { CommunityPlanInput, CommunityStore } from './store.ts';

interface PlanRow {
  id: string;
  creatorId: string;
  title: string;
  description: string;
  project: FurnitureProject;
  preview?: PlanPreviewSnapshot;
  publishedAt: number;
  updatedAt: number;
  visibility: PlanVisibility;
  featured: boolean;
  priceTier: number | null;
  reportCount: number;
}

interface ReportRow {
  id: string;
  planId: string;
  reporterId: string | null;
  reason: string;
  createdAt: number;
}

export interface CommunitySnapshot {
  plans: PlanRow[];
  reports: ReportRow[];
  blocks: [string, string, number][];
  creatorNames: [string, string][];
}

export class MemoryCommunityStore implements CommunityStore {
  private plans = new Map<string, PlanRow>();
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
      reports: [...this.reports],
      blocks: [...this.blocks.entries()].flatMap(([blocker, blockedSet]) =>
        [...blockedSet].map((blocked) => [blocker, blocked, 0] as [string, string, number]),
      ),
      creatorNames: [...this.creatorNames.entries()],
    };
  }

  restore(data: Partial<CommunitySnapshot>) {
    this.plans.clear();
    this.reports = [];
    this.blocks.clear();
    this.creatorNames.clear();
    for (const plan of data.plans ?? []) this.plans.set(plan.id, { ...plan });
    this.reports = [...(data.reports ?? [])];
    for (const [blocker, blocked] of data.blocks ?? []) {
      const set = this.blocks.get(blocker) ?? new Set();
      set.add(blocked);
      this.blocks.set(blocker, set);
    }
    for (const [id, name] of data.creatorNames ?? []) this.creatorNames.set(id, name);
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
      reportCount: row.reportCount,
      visibility: row.visibility,
    };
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
    return { ...this.summary(row), project: row.project };
  }

  async createPlan(input: CommunityPlanInput): Promise<CommunityPlanSummary> {
    const row: PlanRow = {
      id: input.id,
      creatorId: input.creatorId,
      title: input.title,
      description: input.description,
      project: input.project,
      preview: input.preview,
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
  ): Promise<{ duplicate: boolean; reportCount: number }> {
    const row = this.plans.get(planId);
    if (!row) return { duplicate: false, reportCount: 0 };
    if (reporterId && this.reports.some((item) => item.planId === planId && item.reporterId === reporterId)) {
      return { duplicate: true, reportCount: row.reportCount };
    }
    this.reports.push({ id: crypto.randomUUID(), planId, reporterId, reason, createdAt });
    row.reportCount += 1;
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
}