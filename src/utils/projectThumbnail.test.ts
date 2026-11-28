import { describe, expect, it } from 'vitest';
import { projectThumbnailStorageKey } from './projectThumbnail';

describe('projectThumbnail', () => {
  it('uses a stable storage key per project id', () => {
    expect(projectThumbnailStorageKey('proj_a')).toBe('workbench_project_thumb_v1:proj_a');
  });
});