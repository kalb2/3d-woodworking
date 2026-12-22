import { beforeEach, describe, expect, it } from 'vitest';
import fc from 'fast-check';
import type { FurnitureObject, FurnitureProject } from '../types/furniture';
import { buildQuickStartProject, findQuickStart, summarizeQuickStart, type QuickStartId } from '../quickstart/quickStartProjects';
import { EDGE_BANDING, LONG_SCREW, SHORT_SCREW, WOOD_GLUE, shoppingHardware, suggestedScrewJoins } from '../cost/hardwareList';
import { HARDWARE, buyText, hardwareShoppingList, projectCost, resolvePrices, productName } from '../cost/cost';
import { costOf, cutListSections, generateCutList, sheetBuyList } from '../utils/exportUtils';
import { cutSequence } from '../utils/cutSequence';
import { nestSheets } from '../utils/stock';
import { useShopPrefs } from '../utils/shopPrefs';
import { assemblySteps } from './assembly';
import { stepDiagram } from './assemblyDiagram';
import { groupParts, partNumbers } from './parts';
import { buildPlansPdf } from './pdf';
import { templateProject } from './testProjects';

const quick = (id: QuickStartId) => buildQuickStartProject(id, findQuickStart(id).defaults, '', 'in');
const stepsFor = (p: FurnitureProject) => assemblySteps(p, partNumbers(groupParts(p)));
const PROJECTS: Array<[string, () => FurnitureProject]> = [
  ['Shop Workbench', () => quick('workbench')],
  ['Table', () => quick('table')],
  ['Bookshelf', () => quick('bookshelf')],
  ['Base Cabinet', () => quick('base-cabinet')],
  ['Raised Bed', () => quick('raised-bed')],
];
const pdfText = (p: FurnitureProject) => {
  const { doc } = buildPlansPdf(p);
  // Uncompressed text of every page's drawing commands.
  return (doc as unknown as { internal: { pages: string[][] } }).internal.pages.slice(1).map((pg) => pg.join('\n')).join('\n');
};

beforeEach(() => useShopPrefs.getState().setKerf(0.125));

describe('assembly guide', () => {
  it('orders a workbench legs, aprons, shelf, top', () => {
    expect(stepsFor(quick('workbench')).map((s) => s.title)).toEqual(['Legs', 'Aprons and stretchers', 'Shelves', 'Top']);
  });
  it('orders a table legs, aprons, top', () => {
    expect(stepsFor(quick('table')).map((s) => s.title)).toEqual(['Legs', 'Aprons and stretchers', 'Top']);
  });
  it('builds a raised bed from sides and posts, with no doors', () => {
    const steps = stepsFor(quick('raised-bed'));
    expect(steps.map((s) => s.title)).toEqual(['Frame: sides and corner posts']);
    expect(steps[0].fasteners!.join()).toContain('(suggested)');
  });
  it.each(PROJECTS)('%s: every part once, and every step draws inside its box', (_, make) => {
    const p = make();
    const steps = stepsFor(p);
    const ids = steps.flatMap((s) => s.parts.map((x) => x.id));
    expect(ids.sort()).toEqual(p.objects.filter((o) => o.shape !== 'group').map((o) => o.id).sort());
    expect(steps.map((s) => s.n)).toEqual(steps.map((_, i) => i + 1));
    steps.forEach((s, i) => {
      const d = stepDiagram(p, steps, i);
      expect(d.faces.length).toBeGreaterThan(0);
      for (const [x, y] of d.faces.flatMap((f) => f.pts)) {
        expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(d.width);
        expect(y).toBeGreaterThanOrEqual(0); expect(y).toBeLessThanOrEqual(d.height);
      }
      const fresh = s.parts.length;
      expect(d.arrows).toHaveLength(fresh);
      for (const a of d.arrows) expect(Math.hypot(a.to[0] - a.from[0], a.to[1] - a.from[1])).toBeGreaterThan(1);
      if (fresh) expect(d.balloons.length).toBeGreaterThan(0);
    });
  });
  it('handles an empty project and a single part', () => {
    const empty = { ...quick('table'), objects: [] as FurnitureObject[], joints: [] };
    expect(stepsFor(empty)).toEqual([]);
    expect(stepDiagram(empty, [], 0).faces).toEqual([]);
    const one = { ...empty, objects: [quick('table').objects[0]] };
    const steps = stepsFor(one);
    expect(steps).toHaveLength(1);
    expect(stepDiagram(one, steps, 0).arrows).toHaveLength(1);
    expect(steps[0].fasteners).toBeUndefined();
  });
});

describe('hardware shopping list', () => {
  it('suggests screws for a frame with no joinery, long into 2× stock and short under a 3/4" top', () => {
    const items = shoppingHardware(quick('workbench'));
    expect(items.find((i) => i.name === LONG_SCREW)!.note).toMatch(/Suggested/);
    expect(items.find((i) => i.name === SHORT_SCREW)!.quantity).toBeGreaterThan(0);
    expect(items.find((i) => i.name === WOOD_GLUE)!.quantity).toBe(1);
  });
  it('skips glue on a raised bed and guesses nothing once joinery is set', () => {
    expect(shoppingHardware(quick('raised-bed')).some((i) => i.name === WOOD_GLUE)).toBe(false);
    const shelf = templateProject('bookshelf', 'B');
    expect(suggestedScrewJoins(shelf)).toEqual([]);
    expect(shoppingHardware(shelf).find((i) => i.name === EDGE_BANDING)!.quantity).toBeGreaterThan(25); // plywood case: more than one roll
    expect(shoppingHardware(quick('table')).some((i) => i.name === EDGE_BANDING)).toBe(false); // solid oak
  });
  it('rounds up to whole packs', () => {
    const cost = (quantity: number) => projectCost([], [{ name: 'Pocket screws 1 1/4"', quantity }], resolvePrices()).lines[0];
    expect(cost(1)).toMatchObject({ quantity: 1, unit: '100-pack', total: 8, need: 1 });
    expect(cost(100)).toMatchObject({ quantity: 1, total: 8 });
    expect(cost(101)).toMatchObject({ quantity: 2, total: 16 });
    expect(buyText(cost(101))).toBe('Need 101 · buy 2 × 100-pack');
    expect(productName('Pocket screws 1 1/4"')).toBe('Pocket screws 1 1/4" (100-pack)');
  });
  it('keeps a per-screw price saved before packs, until the pack has its own', () => {
    const line = (items: Record<string, number>) => projectCost([], [{ name: 'Pocket screws 1 1/4"', quantity: 12 }], resolvePrices({ items })).lines[0];
    expect(line({ 'hw:pocket-screw': 0.1 })).toMatchObject({ unitPrice: 10, example: false });
    expect(line({ 'hw:pocket-screw': 0.1, 'pack:pocket-screw': 7 })).toMatchObject({ unitPrice: 7 });
  });
  it('groups by store section and adds up', () => {
    const cost = costOf(templateProject('base-cabinet', 'C'), resolvePrices());
    const list = hardwareShoppingList(cost);
    expect(list.aisles.map((a) => a.aisle)).toContain('Cabinet hardware');
    const sum = list.aisles.flatMap((a) => a.lines).reduce((n, l) => n + (l.total ?? 0), 0);
    expect(list.subtotal).toBeCloseTo(sum, 2);
    for (const l of list.aisles.flatMap((a) => a.lines)) expect(HARDWARE.some((h) => h.key === l.key)).toBe(true);
  });
  it.each(PROJECTS)('%s: quick start, cut list and Plans PDF agree on the total', (_, make) => {
    const p = make();
    const total = costOf(p, resolvePrices()).total.toLocaleString('en-US', { minimumFractionDigits: 2 });
    expect(summarizeQuickStart(p).estimatedCost).toBe(`Est. $${total}`);
    expect(pdfText(p)).toContain(`($${total})`);
  });
});

describe('kerf-aware sheet nesting', () => {
  const parts = fc.array(fc.record({ length: fc.integer({ min: 3, max: 96 }), width: fc.integer({ min: 3, max: 48 }), quantity: fc.integer({ min: 1, max: 4 }) }), { minLength: 1, maxLength: 7 });
  it('never overlaps, keeps a kerf between panels, and every sheet can be sawn edge to edge', () => {
    fc.assert(fc.property(parts, fc.boolean(), fc.constantFrom(0.125, 0.09375), (ps, grain, kerf) => {
      const nest = nestSheets(ps, grain, undefined, kerf);
      let area = 0;
      for (const layout of nest.layouts) {
        expect(cutSequence(layout, kerf)).not.toBeNull();
        layout.panels.forEach((a, i) => {
          area += a.w * a.h;
          expect(a.x + a.w).toBeLessThanOrEqual(96 + 1e-6);
          expect(a.y + a.h).toBeLessThanOrEqual(48 + 1e-6);
          for (const b of layout.panels.slice(i + 1)) {
            expect(a.x + a.w + kerf <= b.x + 1e-6 || b.x + b.w + kerf <= a.x + 1e-6 || a.y + a.h + kerf <= b.y + 1e-6 || b.y + b.h + kerf <= a.y + 1e-6).toBe(true);
          }
        });
      }
      const pieces = ps.reduce((n, p) => n + p.quantity, 0);
      expect(nest.layouts.reduce((n, l) => n + l.panels.length, 0) + nest.oversize).toBe(pieces);
      if (nest.sheets) expect(nest.yield).toBeCloseTo(area / (nest.sheets * 96 * 48), 9);
    }), { numRuns: 150 });
  });
  it('the thinner kerf can save a sheet', () => {
    const quarters = [{ length: 47.94, width: 48, quantity: 2 }];
    expect(nestSheets(quarters, false, undefined, 0.125).sheets).toBe(2);
    expect(nestSheets(quarters, false, undefined, 0.09375).sheets).toBe(1);
  });
  it('lists oversize parts and draws no sheet for them', () => {
    const nest = nestSheets([{ name: 'Huge', length: 120, width: 60, quantity: 1 }], false);
    expect(nest).toMatchObject({ sheets: 0, oversize: 1, yield: 0, layouts: [] });
  });
  it('the saw setting reaches the cut list and the PDF', () => {
    useShopPrefs.getState().setKerf(0.09375);
    const p = quick('base-cabinet');
    for (const s of sheetBuyList(cutListSections(generateCutList(p), 'in'))) expect(s.sheets.kerf).toBe(0.09375);
    const text = pdfText(p);
    expect(text).toContain('3/32" kerf');
    expect(text).toContain('CUT ORDER');
  });
});

describe('Plans PDF', () => {
  it.each(PROJECTS)('%s: has the assembly guide and hardware shopping list', (_, make) => {
    const text = pdfText(make());
    expect(text).toContain('Step 1 of ');
    expect(text).toContain('HARDWARE SHOPPING LIST');
  });
});
