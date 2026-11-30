// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { templateProject } from '../plans/testProjects';
import {
  projectThumbnailIsStale,
  readProjectThumbnail,
  writeProjectThumbnail,
} from './projectThumbnail';
import {
  collectStaleProjectThumbnails,
  runThumbnailQueue,
} from './projectThumbnailQueue';
import { communityPlanNeedsClientThumbnail } from './projectThumbnail';

vi.mock('../plans/render', () => ({
  renderCover: () => ({ dataUrl: 'data:image/jpeg;base64,abc', width: 1, height: 1 }),
}));

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('projectThumbnailQueue', () => {
  it('detects missing and stale project thumbnails', () => {
    const fresh = templateProject('bookshelf', 'Fresh');
    fresh.updatedAt = 100;
    const stale = templateProject('media-wall', 'Stale');
    stale.updatedAt = 200;
    writeProjectThumbnail(fresh.id, 'data:image/jpeg;base64,abc', 100);
    writeProjectThumbnail(stale.id, 'data:image/jpeg;base64,abc', 50);

    expect(projectThumbnailIsStale(fresh)).toBe(false);
    expect(projectThumbnailIsStale(stale)).toBe(true);
    expect(collectStaleProjectThumbnails([fresh, stale]).map((p) => p.id)).toEqual([stale.id]);
  });

  it('flags community plans without a remote preview when client thumb is missing', () => {
    const proj = templateProject('bookshelf', 'Shelf');
    expect(communityPlanNeedsClientThumbnail('plan-1', proj.updatedAt, false)).toBe(true);
    expect(communityPlanNeedsClientThumbnail('plan-1', proj.updatedAt, true)).toBe(false);
  });

  it('processes the queue sequentially and notifies per thumbnail', async () => {
    const a = templateProject('bookshelf', 'A');
    const b = templateProject('media-wall', 'B');
    const seen: string[] = [];
    const cancel = runThumbnailQueue(
      [{ kind: 'project', project: a }, { kind: 'project', project: b }],
      (id) => seen.push(id),
    );
    await vi.waitFor(
      () => {
        expect(seen).toEqual([a.id, b.id]);
      },
      { timeout: 2000 },
    );
    cancel();
    expect(seen).toEqual([a.id, b.id]);
    expect(readProjectThumbnail(a.id)).toBeTruthy();
    expect(readProjectThumbnail(b.id)).toBeTruthy();
  });
});