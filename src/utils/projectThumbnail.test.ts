// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { templateProject } from '../plans/testProjects';
import {
  projectThumbnailIsStale,
  projectThumbnailStorageKey,
  writeProjectThumbnail,
} from './projectThumbnail';

afterEach(() => localStorage.clear());

describe('projectThumbnail', () => {
  it('uses a stable storage key per project id', () => {
    expect(projectThumbnailStorageKey('proj_a')).toBe('workbench_project_thumb_v1:proj_a');
  });

  it('treats older cached thumbnails as stale', () => {
    const project = templateProject('bookshelf', 'Shelf');
    project.updatedAt = 1000;
    writeProjectThumbnail(project.id, 'data:image/jpeg;base64,abc', 500);
    expect(projectThumbnailIsStale(project)).toBe(true);
    writeProjectThumbnail(project.id, 'data:image/jpeg;base64,abc', 1000);
    expect(projectThumbnailIsStale(project)).toBe(false);
  });
});