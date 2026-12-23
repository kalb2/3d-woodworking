import { describe, expect, it } from 'vitest';
import type { FurnitureObject } from '../types/furniture';
import {
  QUICK_START_PROJECTS,
  buildQuickStartParts,
  buildQuickStartProject,
  summarizeQuickStart,
  type QuickStartId,
} from './quickStartProjects';
import { SHORT_SCREW, shoppingHardware, suggestedScrewJoins } from '../cost/hardwareList';

function aabb(o: FurnitureObject) {
  return {
    x0: o.position.x - o.dimensions.length / 2,
    x1: o.position.x + o.dimensions.length / 2,
    y0: o.position.y - o.dimensions.height / 2,
    y1: o.position.y + o.dimensions.height / 2,
    z0: o.position.z - o.dimensions.width / 2,
    z1: o.position.z + o.dimensions.width / 2,
  };
}

function overlaps(a: FurnitureObject, b: FurnitureObject, eps = 1e-3): boolean {
  const A = aabb(a);
  const B = aabb(b);
  return (
    Math.min(A.x1, B.x1) - Math.max(A.x0, B.x0) > eps &&
    Math.min(A.y1, B.y1) - Math.max(A.y0, B.y0) > eps &&
    Math.min(A.z1, B.z1) - Math.max(A.z0, B.z0) > eps
  );
}

describe('quickStartProjects', () => {
  const buildable: QuickStartId[] = QUICK_START_PROJECTS
    .filter((q) => q.id !== 'blank')
    .map((q) => q.id);

  it.each(buildable)('preset %s builds valid, floor-grounded parts with a live shop summary', (id) => {
    const spec = QUICK_START_PROJECTS.find((q) => q.id === id)!;
    const project = buildQuickStartProject(id, spec.defaults, '', 'in');
    const leafParts = project.objects.filter((o) => o.shape !== 'group');
    expect(leafParts.length).toBeGreaterThanOrEqual(5);

    for (const p of leafParts) {
      expect(p.dimensions.length).toBeGreaterThan(0);
      expect(p.dimensions.width).toBeGreaterThan(0);
      expect(p.dimensions.height).toBeGreaterThan(0);
      expect(p.position.y - p.dimensions.height / 2).toBeGreaterThanOrEqual(-1e-3);
    }

    const summary = summarizeQuickStart(project);
    expect(summary.partCount).toBe(leafParts.length);
    expect(summary.stockLines.length).toBeGreaterThan(0);
    expect(summary.estimatedCost).toMatch(/^Est\. \$/);
  });

  it.each(['workbench', 'table', 'raised-bed'] as QuickStartId[])(
    'custom generator %s has zero overlapping parts',
    (id) => {
      const spec = QUICK_START_PROJECTS.find((q) => q.id === id)!;
      const { objects } = buildQuickStartParts(id, spec.defaults);
      for (let i = 0; i < objects.length; i++) {
        for (let j = i + 1; j < objects.length; j++) {
          expect(
            overlaps(objects[i], objects[j]),
            `${id}: "${objects[i].name}" overlaps "${objects[j].name}"`,
          ).toBe(false);
        }
      }
    },
  );

  it('workbench packs onto 2×4 Pine sticks and 3/4" Plywood 4×8 sheet, and toggles lower shelf', () => {
    const withShelf = buildQuickStartProject('workbench', { length: 60, depth: 24, height: 34, lowerShelf: 'yes' }, 'My Bench', 'in');
    const openBase = buildQuickStartProject('workbench', { length: 60, depth: 24, height: 34, lowerShelf: 'no' }, 'Open Bench', 'in');

    const sWith = summarizeQuickStart(withShelf);
    const sOpen = summarizeQuickStart(openBase);

    expect(sWith.partCount).toBe(sOpen.partCount + 5);
    expect(sWith.stockLines.some((l) => l.includes('2×4'))).toBe(true);
    expect(sWith.stockLines.some((l) => l.includes('Plywood'))).toBe(true);

    // 72" workbench adds a second center stretcher
    const longBench = buildQuickStartProject('workbench', { length: 72, depth: 24, height: 34, lowerShelf: 'no' }, 'Long Bench', 'in');
    expect(summarizeQuickStart(longBench).partCount).toBe(sOpen.partCount + 1);
  });

  it('table applies the selected wood species and computes lumber summary', () => {
    const walnut = buildQuickStartProject('table', { length: 60, width: 32, height: 30, wood: 'walnut' }, 'Dining Table', 'in');
    expect(walnut.objects.every((o) => o.material.species === 'walnut')).toBe(true);
    const s = summarizeQuickStart(walnut);
    expect(s.partCount).toBe(9);
    expect(s.stockLines.length).toBeGreaterThan(0);
  });

  it('raised bed scales courses with tiers and packs onto 2×6 and 2×4 Pine', () => {
    const tier2 = buildQuickStartProject('raised-bed', { length: 72, width: 36, tiers: 2 }, 'Herb Bed', 'in');
    const tier3 = buildQuickStartProject('raised-bed', { length: 72, width: 36, tiers: 3 }, 'Deep Bed', 'in');
    expect(summarizeQuickStart(tier2).partCount).toBe(12); // 2*4 sides + 4 posts
    expect(summarizeQuickStart(tier3).partCount).toBe(16); // 3*4 sides + 4 posts
    const lines = summarizeQuickStart(tier2).stockLines.join(' ');
    expect(lines).toContain('2×6');
    expect(lines).toContain('2×4');
  });

  it('built-in cabinet and bookshelf quick-starts include joinery and hardware counts', () => {
    const cab = buildQuickStartProject('base-cabinet', { width: 30, height: 34.5, depth: 24, doors: 2 }, 'Base', 'in');
    expect(cab.objects.some((o) => o.shape === 'group' && o.builtIn?.template === 'base-cabinet')).toBe(true);
    expect((cab.joints ?? []).length).toBeGreaterThan(0);
    const summary = summarizeQuickStart(cab);
    expect(summary.hardwareCount).toBeGreaterThan(0);
  });

  it.each([
    [36, 18, 28],
    [60, 24, 34],
    [96, 36, 42],
  ])('workbench %i × %i × %i rests its lower shelf flat on the front and back rails and screws it down', (length, depth, height) => {
    const project = buildQuickStartProject('workbench', { length, depth, height, lowerShelf: 'yes' }, 'Bench', 'in');
    const part = (name: string) => project.objects.find((o) => o.name === name)!;
    const shelf = part('Lower Shelf');
    const s = aabb(shelf);

    for (const name of ['Front Shelf Rail', 'Back Shelf Rail']) {
      const r = aabb(part(name));
      expect(r.y1).toBeCloseTo(s.y0, 3);
      // A face, not an edge: the rail's whole 1 1/2" top is under the shelf.
      expect(Math.min(s.z1, r.z1) - Math.max(s.z0, r.z0)).toBeCloseTo(1.5, 3);
      expect(Math.min(s.x1, r.x1) - Math.max(s.x0, r.x0)).toBeGreaterThan(length - 10);
    }

    for (let i = 0; i < project.objects.length; i++) {
      for (let k = i + 1; k < project.objects.length; k++) {
        expect(overlaps(project.objects[i], project.objects[k])).toBe(false);
      }
    }
    for (const o of project.objects.filter((p) => p.name.endsWith('Leg'))) expect(aabb(o).y0).toBeCloseTo(0, 3);

    const shelfJoins = suggestedScrewJoins(project).filter((j) => j.a.id === shelf.id || j.b.id === shelf.id);
    expect(shelfJoins.map((j) => (j.a.id === shelf.id ? j.b : j.a).name).sort()).toEqual(['Back Shelf Rail', 'Front Shelf Rail']);
    expect(shelfJoins.every((j) => j.screw === SHORT_SCREW && j.count === 2)).toBe(true);

    const screws = (p: typeof project) => shoppingHardware(p).find((h) => h.name === SHORT_SCREW)?.quantity ?? 0;
    const unshelved = { ...project, objects: project.objects.filter((o) => o.id !== shelf.id) };
    expect(screws(project) - screws(unshelved)).toBe(4);
  });
});
