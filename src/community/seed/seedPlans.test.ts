import { describe, expect, it } from 'vitest';
import type { FurnitureObject } from '../../types/furniture';
import { SEED_PLANS, seedPlanProject, seedPlanPublishBody } from './seedPlans';
import { validatePlanText, buildPreviewFromProject } from '../../sync/community/moderation';
import { COMMUNITY_PAYLOAD_MAX_CHARS } from '../../sync/community/types';
import { generateCutList, importProjectData, importedPartOk } from '../../utils/exportUtils';
import { objectBox } from '../../state/groupTree';
import { fitCheck } from '../../joinery/fitCheck';

const EPS = 0.01;
/** Real thicknesses: 1x stock and 3/4" ply, 2x stock, 4x4, 1/2" and 1/4" ply. */
const SOFTWOOD_THICKNESS = [0.75, 1.5, 3.5];
const PLY_THICKNESS = [0.25, 0.5, 0.75];
const HARDWOODS = new Set(['oak', 'walnut', 'cherry', 'birch', 'mahogany', 'teak', 'ebony']);

const box = (o: FurnitureObject) => objectBox(o);
const overlap = (a: FurnitureObject, b: FurnitureObject) => {
  const A = box(a), B = box(b);
  return (['x', 'y', 'z'] as const).map((k) => Math.min(A.max[k], B.max[k]) - Math.max(A.min[k], B.min[k]));
};
/** Faces touch: one axis meets (gap ~0) and the other two share some area. */
const touching = (a: FurnitureObject, b: FurnitureObject) => {
  const o = overlap(a, b);
  const meets = o.filter((v) => Math.abs(v) <= EPS).length;
  const shares = o.filter((v) => v > EPS).length;
  return meets >= 1 && meets + shares === 3 && shares >= 2;
};

describe('Community seed plans', () => {
  it('has 15 to 25 plans with unique ids and titles', () => {
    expect(SEED_PLANS.length).toBeGreaterThanOrEqual(15);
    expect(SEED_PLANS.length).toBeLessThanOrEqual(25);
    expect(new Set(SEED_PLANS.map((p) => p.id)).size).toBe(SEED_PLANS.length);
    expect(new Set(SEED_PLANS.map((p) => p.title)).size).toBe(SEED_PLANS.length);
  });

  describe.each(SEED_PLANS.map((p) => [p.title, p] as const))('%s', (_title, plan) => {
    const project = seedPlanProject(plan);
    const parts = project.objects;

    it('passes Community text rules and payload limit', () => {
      expect(validatePlanText(plan.title, plan.description)).toBeNull();
      expect(plan.description.length).toBeGreaterThan(80);
      const body = seedPlanPublishBody(plan);
      expect(JSON.stringify(body.project).length).toBeLessThan(COMMUNITY_PAYLOAD_MAX_CHARS);
      expect(buildPreviewFromProject(body.project)).toEqual({ objectCount: parts.length, unit: 'in' });
      expect(plan.tags.length).toBeGreaterThan(0);
    });

    it('loads like an imported project file, keeping every part and joint', () => {
      const loaded = importProjectData(JSON.parse(JSON.stringify(project)));
      expect(loaded).not.toBeNull();
      expect(loaded!.objects).toHaveLength(parts.length);
      expect(loaded!.joints?.length ?? 0).toBe(project.joints?.length ?? 0);
      for (const o of parts) expect(importedPartOk(o)).toBe(true);
    });

    it('has a cut list with positive sizes', () => {
      const cut = generateCutList(project);
      expect(cut.length).toBeGreaterThan(0);
      expect(cut.reduce((n, row) => n + row.quantity, 0)).toBe(parts.length);
      for (const row of cut) {
        expect(row.lengthIn).toBeGreaterThan(0);
        expect(row.widthIn).toBeGreaterThan(0);
        expect(row.thicknessIn).toBeGreaterThan(0);
      }
    });

    it('uses real lumber and sheet sizes', () => {
      for (const o of parts) {
        const d = o.dimensions;
        if (o.shape === 'cylinder') {
          expect(d.length).toBe(d.width);
          expect([0.5, 0.75, 1, 1.25, 1.5]).toContain(d.length);
          continue;
        }
        const [len, wid, thick] = [d.length, d.width, d.height].sort((a, b) => b - a);
        const species = o.material.species;
        if (species === 'plywood') {
          expect(PLY_THICKNESS, o.name).toContain(thick);
          expect(Math.max(len, wid) <= 96 && Math.min(len, wid) <= 48, o.name).toBe(true);
        } else if (HARDWOODS.has(species)) {
          expect(thick, o.name).toBeLessThanOrEqual(1.75);
          expect(len, o.name).toBeLessThanOrEqual(96);
        } else {
          expect(SOFTWOOD_THICKNESS, o.name).toContain(thick);
          // 4x4 is the only stock thicker than 1 1/2"; otherwise width fits a 1x12 / 2x12.
          if (thick === 3.5) expect(wid, o.name).toBe(3.5);
          expect(wid, o.name).toBeLessThanOrEqual(11.25);
          expect(len, o.name).toBeLessThanOrEqual(96);
        }
      }
    });

    it('sits on the floor with no overlapping parts', () => {
      const minY = Math.min(...parts.map((o) => box(o).min.y));
      expect(Math.abs(minY)).toBeLessThan(EPS);
      for (let i = 0; i < parts.length; i++) {
        for (let k = i + 1; k < parts.length; k++) {
          const o = overlap(parts[i], parts[k]);
          const clash = o.every((v) => v > EPS);
          expect(clash, parts[i].name + ' overlaps ' + parts[k].name).toBe(false);
        }
      }
    });

    it('has no floating parts (every part connects to the floor through touching parts)', () => {
      const reached = new Set<number>();
      const queue: number[] = [];
      parts.forEach((o, i) => { if (Math.abs(box(o).min.y) < EPS) { reached.add(i); queue.push(i); } });
      while (queue.length) {
        const i = queue.shift()!;
        parts.forEach((o, k) => {
          if (!reached.has(k) && touching(parts[i], o)) { reached.add(k); queue.push(k); }
        });
      }
      const floating = parts.filter((_, i) => !reached.has(i)).map((o) => o.name);
      expect(floating).toEqual([]);
    });

    it('has joints that fit', () => {
      const byId = new Map(parts.map((o) => [o.id, o]));
      expect(project.joints?.length ?? 0).toBeGreaterThan(0);
      for (const j of project.joints ?? []) {
        const r = fitCheck(j, byId.get(j.receiverId), byId.get(j.materId), project.unit);
        expect(r.status, r.message).toBe('fits');
      }
    });
  });
});
