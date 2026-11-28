import type { FurnitureProject } from '../../types/furniture.ts';
import type { Account } from '../types.ts';
import type { CommunityPlanDetail, CommunityPlanSummary, PlanPreviewSnapshot, PlanVisibility } from './types.ts';

export interface CommunityPlanInput {
  id: string;
  creatorId: string;
  title: string;
  description: string;
  project: FurnitureProject;
  preview?: PlanPreviewSnapshot;
  publishedAt: number;
  updatedAt: number;
  featured?: boolean;
  priceTier?: number | null;
}

export interface CommunityStore {
  listPublicPlans(options: {
    featuredOnly?: boolean;
    limit: number;
    excludeCreatorIds?: string[];
  }): Promise<CommunityPlanSummary[]>;
  listPlansForCreator(creatorId: string): Promise<CommunityPlanSummary[]>;
  getPlan(id: string): Promise<CommunityPlanDetail | null>;
  createPlan(input: CommunityPlanInput): Promise<CommunityPlanSummary>;
  updatePlan(
    id: string,
    creatorId: string,
    patch: { title?: string; description?: string; visibility?: PlanVisibility },
  ): Promise<CommunityPlanSummary | null>;
  deletePlan(id: string, creatorId: string): Promise<boolean>;
  setPlanModeration(
    id: string,
    patch: { visibility?: PlanVisibility; featured?: boolean },
  ): Promise<CommunityPlanSummary | null>;
  addReport(planId: string, reporterId: string | null, reason: string, createdAt: number): Promise<{ duplicate: boolean; reportCount: number }>;
  listBlockedCreatorIds(blockerId: string): Promise<string[]>;
  blockUser(blockerId: string, blockedId: string, createdAt: number): Promise<void>;
  unblockUser(blockerId: string, blockedId: string): Promise<void>;
  deletePlansForCreator(creatorId: string): Promise<void>;
  creatorNameFor(account: Account): string;
}