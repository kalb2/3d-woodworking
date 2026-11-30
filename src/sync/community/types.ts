import type { FurnitureProject, LengthUnit } from '../../types/furniture.ts';

export type PlanVisibility = 'public' | 'hidden' | 'removed';

export interface PlanPreviewSnapshot {
  objectCount: number;
  unit: LengthUnit;
}

export interface CommunityPlanPhoto {
  id: string;
  planId: string;
  objectKey: string;
  sortOrder: number;
  visibility: PlanVisibility;
  reportCount: number;
}

export interface CommunityPlanSummary {
  id: string;
  title: string;
  description: string;
  creatorId: string;
  creatorName: string;
  publishedAt: number;
  updatedAt: number;
  featured: boolean;
  priceTier: number | null;
  preview?: PlanPreviewSnapshot;
  previewImageKey?: string | null;
  reportCount: number;
  visibility: PlanVisibility;
}

export interface CommunityPlanDetail extends CommunityPlanSummary {
  project: FurnitureProject;
  photos: CommunityPlanPhoto[];
}

export const COMMUNITY_TITLE_MAX = 80;
export const COMMUNITY_DESC_MAX = 500;
export const COMMUNITY_PAYLOAD_MAX_CHARS = 500_000;
export const COMMUNITY_REPORT_HIDE_THRESHOLD = 5;
export const COMMUNITY_PUBLISH_MAX_PER_ACCOUNT = 10;
export const COMMUNITY_REPORT_MAX_PER_ACTOR = 20;
export const COMMUNITY_FEED_DEFAULT_LIMIT = 40;
export const COMMUNITY_MAX_PHOTOS_PER_PLAN = 6;

export const REPORT_REASONS = [
  'Spam or misleading',
  'Harassment or hate',
  'Dangerous or illegal builds',
  'Copyright or trademark',
  'Other',
] as const;

export type ReportReason = (typeof REPORT_REASONS)[number];