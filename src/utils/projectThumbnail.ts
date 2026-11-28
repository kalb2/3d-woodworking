import type { FurnitureProject } from '../types/furniture';
import { renderCover } from '../plans/render';

const THUMB_PREFIX = 'workbench_project_thumb_v1:';
const COMMUNITY_PLAN_THUMB_PREFIX = 'workbench_community_plan_thumb_v1:';
export const THUMB_WIDTH = 512;
export const THUMB_HEIGHT = 384;

export interface StoredThumbnail {
  dataUrl: string;
  projectUpdatedAt: number;
}

export function projectThumbnailStorageKey(projectId: string): string {
  return `${THUMB_PREFIX}${projectId}`;
}

export function communityPlanThumbnailStorageKey(planId: string): string {
  return `${COMMUNITY_PLAN_THUMB_PREFIX}${planId}`;
}

function parseStored(raw: string | null): StoredThumbnail | null {
  if (!raw) return null;
  if (raw.startsWith('data:')) {
    return { dataUrl: raw, projectUpdatedAt: 0 };
  }
  try {
    const parsed = JSON.parse(raw) as StoredThumbnail;
    if (typeof parsed.dataUrl === 'string' && typeof parsed.projectUpdatedAt === 'number') return parsed;
  } catch {
    // legacy or corrupt
  }
  return raw.startsWith('data:') ? { dataUrl: raw, projectUpdatedAt: 0 } : null;
}

export function readStoredProjectThumbnail(projectId: string): StoredThumbnail | null {
  try {
    return parseStored(localStorage.getItem(projectThumbnailStorageKey(projectId)));
  } catch {
    return null;
  }
}

export function readProjectThumbnail(projectId: string): string | null {
  return readStoredProjectThumbnail(projectId)?.dataUrl ?? null;
}

export function readStoredCommunityPlanThumbnail(planId: string): StoredThumbnail | null {
  try {
    return parseStored(localStorage.getItem(communityPlanThumbnailStorageKey(planId)));
  } catch {
    return null;
  }
}

export function readCommunityPlanThumbnail(planId: string): string | null {
  return readStoredCommunityPlanThumbnail(planId)?.dataUrl ?? null;
}

/** True when there is no thumbnail or it was saved before the project's last edit. */
export function projectThumbnailIsStale(project: Pick<FurnitureProject, 'id' | 'updatedAt'>): boolean {
  const stored = readStoredProjectThumbnail(project.id);
  if (!stored) return true;
  if (stored.projectUpdatedAt === 0) return true;
  return stored.projectUpdatedAt < project.updatedAt;
}

export function communityPlanNeedsClientThumbnail(
  planId: string,
  projectUpdatedAt: number,
  hasRemotePreview: boolean,
): boolean {
  if (hasRemotePreview) return false;
  return communityPlanThumbnailIsStale(planId, projectUpdatedAt);
}

export function communityPlanThumbnailIsStale(
  planId: string,
  projectUpdatedAt: number,
): boolean {
  const stored = readStoredCommunityPlanThumbnail(planId);
  if (!stored) return true;
  if (stored.projectUpdatedAt === 0) return true;
  return stored.projectUpdatedAt < projectUpdatedAt;
}

function writeThumbnail(key: string, dataUrl: string, projectUpdatedAt: number) {
  try {
    localStorage.setItem(key, JSON.stringify({ dataUrl, projectUpdatedAt } satisfies StoredThumbnail));
  } catch {
    // device storage full
  }
}

export function writeProjectThumbnail(projectId: string, dataUrl: string, projectUpdatedAt: number) {
  writeThumbnail(projectThumbnailStorageKey(projectId), dataUrl, projectUpdatedAt);
}

export function writeCommunityPlanThumbnail(planId: string, dataUrl: string, projectUpdatedAt: number) {
  writeThumbnail(communityPlanThumbnailStorageKey(planId), dataUrl, projectUpdatedAt);
}

/** Render a small JPEG preview and save it locally. */
export function captureProjectThumbnail(project: FurnitureProject): string | null {
  const cover = renderCover(project, THUMB_WIDTH, THUMB_HEIGHT);
  if (!cover) return null;
  writeProjectThumbnail(project.id, cover.dataUrl, project.updatedAt);
  return cover.dataUrl;
}

export function captureCommunityPlanThumbnail(planId: string, project: FurnitureProject): string | null {
  const cover = renderCover(project, THUMB_WIDTH, THUMB_HEIGHT);
  if (!cover) return null;
  writeCommunityPlanThumbnail(planId, cover.dataUrl, project.updatedAt);
  return cover.dataUrl;
}

export function dataUrlToBlob(dataUrl: string): Blob | null {
  const match = /^data:([^;]+);base64,(.+)$/.exec(dataUrl);
  if (!match) return null;
  const binary = atob(match[2]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: match[1] });
}

export async function projectThumbnailBlob(projectId: string): Promise<Blob | null> {
  const dataUrl = readProjectThumbnail(projectId);
  if (!dataUrl) return null;
  return dataUrlToBlob(dataUrl);
}

export function yieldToMain(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestIdleCallback === 'function') {
      requestIdleCallback(() => resolve(), { timeout: 120 });
    } else {
      setTimeout(resolve, 0);
    }
  });
}