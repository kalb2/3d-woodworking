import type { FurnitureProject } from '../types/furniture';
import { renderCover } from '../plans/render';

const THUMB_PREFIX = 'workbench_project_thumb_v1:';
export const THUMB_WIDTH = 512;
export const THUMB_HEIGHT = 384;

export function projectThumbnailStorageKey(projectId: string): string {
  return `${THUMB_PREFIX}${projectId}`;
}

export function readProjectThumbnail(projectId: string): string | null {
  try {
    return localStorage.getItem(projectThumbnailStorageKey(projectId));
  } catch {
    return null;
  }
}

export function writeProjectThumbnail(projectId: string, dataUrl: string | null) {
  try {
    const key = projectThumbnailStorageKey(projectId);
    if (!dataUrl) localStorage.removeItem(key);
    else localStorage.setItem(key, dataUrl);
  } catch {
    // device storage full
  }
}

/** Render a small JPEG preview and save it locally. */
export function captureProjectThumbnail(project: FurnitureProject): string | null {
  const cover = renderCover(project, THUMB_WIDTH, THUMB_HEIGHT);
  if (!cover) return null;
  writeProjectThumbnail(project.id, cover.dataUrl);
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