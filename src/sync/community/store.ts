import type { FurnitureProject } from '../../types/furniture.ts';
import type { Account } from '../types.ts';
import type {
  CommunityPlanDetail,
  CommunityPlanPhoto,
  CommunityPlanSummary,
  PlanPreviewSnapshot,
  PlanVisibility,
} from './types.ts';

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
  previewImageKey?: string | null;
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
  addReport(
    planId: string,
    reporterId: string | null,
    reason: string,
    createdAt: number,
    photoId?: string | null,
  ): Promise<{ duplicate: boolean; reportCount: number; photoReportCount?: number }>;
  listBlockedCreatorIds(blockerId: string): Promise<string[]>;
  blockUser(blockerId: string, blockedId: string, createdAt: number): Promise<void>;
  unblockUser(blockerId: string, blockedId: string): Promise<void>;
  deletePlansForCreator(creatorId: string): Promise<void>;
  creatorNameFor(account: Account): string;
  setPreviewImageKey(planId: string, creatorId: string, key: string): Promise<boolean>;
  listPlanPhotos(planId: string): Promise<CommunityPlanPhoto[]>;
  countPlanPhotos(planId: string): Promise<number>;
  addPlanPhoto(input: {
    id: string;
    planId: string;
    objectKey: string;
    sortOrder: number;
    createdAt: number;
  }): Promise<CommunityPlanPhoto>;
  deletePlanPhoto(planId: string, photoId: string, creatorId: string): Promise<boolean>;
  reorderPlanPhotos(planId: string, creatorId: string, photoIds: string[]): Promise<CommunityPlanPhoto[] | null>;
  getPhoto(planId: string, photoId: string): Promise<CommunityPlanPhoto | null>;
  hidePhoto(planId: string, photoId: string): Promise<void>;
  planOwnerId(planId: string): Promise<string | null>;
}