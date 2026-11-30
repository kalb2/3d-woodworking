import type { FurnitureProject } from '../types/furniture';
import { fetchCommunityPlan } from '../sync/communityClient';
import type { CommunityPlanSummary } from '../sync/community/types';
import {
  captureCommunityPlanThumbnail,
  captureProjectThumbnail,
  communityPlanNeedsClientThumbnail as needsCommunityClientThumb,
  communityPlanThumbnailIsStale,
  projectThumbnailIsStale,
  yieldToMain,
} from './projectThumbnail';

export type { CommunityPlanSummary } from '../sync/community/types';
export { communityPlanNeedsClientThumbnail } from './projectThumbnail';

export type ThumbnailTarget =
  | { kind: 'project'; project: FurnitureProject }
  | { kind: 'community-plan'; planId: string; project: FurnitureProject };

export function collectStaleProjectThumbnails(projects: FurnitureProject[]): FurnitureProject[] {
  return projects.filter((project) => projectThumbnailIsStale(project));
}

/**
 * Renders missing/stale thumbnails one at a time, yielding to the main thread between each.
 * Returns a cancel function.
 */
export function runThumbnailQueue(
  targets: ThumbnailTarget[],
  onThumbnail: (id: string) => void,
): () => void {
  let cancelled = false;
  const cancel = () => { cancelled = true; };

  void (async () => {
    for (const target of targets) {
      if (cancelled) return;
      await yieldToMain();
      if (cancelled) return;
      if (target.kind === 'project') {
        if (!projectThumbnailIsStale(target.project)) continue;
        const dataUrl = captureProjectThumbnail(target.project);
        if (dataUrl) onThumbnail(target.project.id);
      } else {
        if (!communityPlanThumbnailIsStale(target.planId, target.project.updatedAt)) continue;
        const dataUrl = captureCommunityPlanThumbnail(target.planId, target.project);
        if (dataUrl) onThumbnail(target.planId);
      }
      await yieldToMain();
    }
  })();

  return cancel;
}

/** Fetch plan payloads and render client previews for feed cards missing a remote image. */
export function runCommunityPlanThumbnailQueue(
  plans: CommunityPlanSummary[],
  token: string | null,
  onThumbnail: (planId: string) => void,
): () => void {
  let cancelled = false;
  const cancel = () => { cancelled = true; };

  void (async () => {
    for (const plan of plans) {
      if (cancelled) return;
      if (!needsCommunityClientThumb(plan.id, plan.updatedAt, Boolean(plan.previewImageKey))) continue;
      await yieldToMain();
      if (cancelled) return;
      try {
        const { plan: detail } = await fetchCommunityPlan(plan.id, token);
        if (cancelled) return;
        if (!communityPlanThumbnailIsStale(plan.id, detail.project.updatedAt)) continue;
        const dataUrl = captureCommunityPlanThumbnail(plan.id, detail.project);
        if (dataUrl) onThumbnail(plan.id);
      } catch {
        // offline or plan removed
      }
      await yieldToMain();
    }
  })();

  return cancel;
}