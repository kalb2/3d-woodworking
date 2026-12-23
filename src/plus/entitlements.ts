import { DESCRIBE_CLOUD_ENABLED } from '../config/features';
import type { Account } from '../sync/types';

export const FREE_PROJECT_LIMIT = 3;
/** On-device Describe it uses for free accounts (Plus is unlimited). */
export const FREE_DESCRIBE_USES = 5;

export interface PlusSnapshot {
  lifetime: boolean;
  expiresAt: number | null;
}

export function plusFromAccount(account: Account | null | undefined): PlusSnapshot {
  return {
    lifetime: Boolean(account?.plusLifetime),
    expiresAt: account?.plusExpiresAt ?? null,
  };
}

export function isPlusActive(snapshot: PlusSnapshot, now = Date.now()): boolean {
  if (snapshot.lifetime) return true;
  if (snapshot.expiresAt != null && snapshot.expiresAt > now) return true;
  return false;
}

export function canCreateAnotherProject(projectCount: number, plusActive: boolean): boolean {
  if (plusActive) return true;
  return projectCount < FREE_PROJECT_LIMIT;
}

export function canUseCloudSync(plusActive: boolean): boolean {
  return plusActive;
}

export function canExportCutList(plusActive: boolean): boolean {
  return plusActive;
}

export function canViewSheetLayout(plusActive: boolean): boolean {
  return plusActive;
}

/** The exploded assembly guide is part of Build Plans. */
export function canViewAssemblyGuide(plusActive: boolean): boolean {
  return plusActive;
}

export function canUseDescribeFreeTier(usesSoFar: number, plusActive: boolean): boolean {
  if (plusActive) return true;
  return usesSoFar < FREE_DESCRIBE_USES;
}

export function describeCloudAllowed(plusActive: boolean): boolean {
  return plusActive && DESCRIBE_CLOUD_ENABLED;
}