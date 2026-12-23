import type { BuiltInTemplateId, FurnitureObject, FurnitureProject, Joint, LengthUnit, WoodMaterial, WoodSpecies } from '../types/furniture';
import { PRESET_WOOD_MATERIALS } from '../utils/woodTextureGenerator';
import { placeBuiltIn } from '../builtins/builtIns';
import { shoppingHardware } from '../cost/hardwareList';
import { cutListSections, generateCutList, lumberBuyList, projectHardware, sheetBuyList } from '../utils/exportUtils';
import { stickFeet } from '../utils/stock';
import { formatMoney, projectCost, resolvePrices, type PriceSettings } from '../cost/cost';
import { newId } from '../utils/ids';

export type QuickStartId =
  | 'workbench'
  | 'table'
  | 'bookshelf'
  | 'base-cabinet'
  | 'upper-cabinet'
  | 'window-bench'
  | 'raised-bed'
  | 'blank';

export type QuickStartField =
  | { kind: 'length'; key: string; label: string; min: number; max: number }
  | { kind: 'int'; key: string; label: string; min: number; max: number }
  | { kind: 'choice'; key: string; label: string; options: { value: string; label: string }[] };

export interface QuickStartSpec {
  id: QuickStartId;
  name: string;
  subtitle: string;
  defaults: Record<string, number | string>;
  fields: QuickStartField[];
}

export interface QuickStartSummary {
  partCount: number;
  stockLines: string[];
  hardwareCount: number;
  estimatedCost: string | null;
}

export const QUICK_START_PROJECTS: QuickStartSpec[] = [
  {
    id: 'workbench',
    name: 'Shop Workbench',
    subtitle: '2×4 frame & ply top',
    defaults: { length: 60, depth: 24, height: 34, lowerShelf: 'yes' },
    fields: [
      { kind: 'length', key: 'length', label: 'Length', min: 36, max: 96 },
      { kind: 'length', key: 'depth', label: 'Depth', min: 18, max: 36 },
      { kind: 'length', key: 'height', label: 'Height', min: 28, max: 42 },
      {
        kind: 'choice',
        key: 'lowerShelf',
        label: 'Lower shelf',
        options: [
          { value: 'yes', label: 'With shelf' },
          { value: 'no', label: 'Open base' },
        ],
      },
    ],
  },
  {
    id: 'table',
    name: 'Table',
    subtitle: 'Top, apron & 4 legs',
    defaults: { length: 60, width: 32, height: 30, wood: 'oak' },
    fields: [
      { kind: 'length', key: 'length', label: 'Length', min: 24, max: 96 },
      { kind: 'length', key: 'width', label: 'Width', min: 18, max: 48 },
      { kind: 'length', key: 'height', label: 'Height', min: 16, max: 42 },
      {
        kind: 'choice',
        key: 'wood',
        label: 'Wood',
        options: [
          { value: 'oak', label: 'Oak' },
          { value: 'walnut', label: 'Walnut' },
          { value: 'birch', label: 'Birch' },
          { value: 'pine', label: 'Pine' },
        ],
      },
    ],
  },
  {
    id: 'bookshelf',
    name: 'Bookshelf',
    subtitle: 'Open shelves & pins',
    defaults: { width: 36, height: 72, depth: 12, shelves: 4 },
    fields: [
      { kind: 'length', key: 'width', label: 'Width', min: 16, max: 60 },
      { kind: 'length', key: 'height', label: 'Height', min: 24, max: 96 },
      { kind: 'length', key: 'depth', label: 'Depth', min: 8, max: 20 },
      { kind: 'int', key: 'shelves', label: 'Shelves', min: 1, max: 8 },
    ],
  },
  {
    id: 'base-cabinet',
    name: 'Base Cabinet',
    subtitle: 'Doors & toe kick',
    defaults: { width: 30, height: 34.5, depth: 24, doors: 2 },
    fields: [
      { kind: 'length', key: 'width', label: 'Width', min: 12, max: 60 },
      { kind: 'length', key: 'height', label: 'Height', min: 24, max: 42 },
      { kind: 'length', key: 'depth', label: 'Depth', min: 12, max: 30 },
      { kind: 'int', key: 'doors', label: 'Doors', min: 0, max: 4 },
    ],
  },
  {
    id: 'upper-cabinet',
    name: 'Upper Cabinet',
    subtitle: 'Wall cabinet & shelves',
    defaults: { width: 30, height: 30, depth: 12, doors: 2 },
    fields: [
      { kind: 'length', key: 'width', label: 'Width', min: 12, max: 60 },
      { kind: 'length', key: 'height', label: 'Height', min: 12, max: 48 },
      { kind: 'length', key: 'depth', label: 'Depth', min: 8, max: 18 },
      { kind: 'int', key: 'doors', label: 'Doors', min: 0, max: 4 },
    ],
  },
  {
    id: 'window-bench',
    name: 'Window Bench',
    subtitle: 'Seat with open cubbies',
    defaults: { width: 48, height: 18, depth: 16, cubbies: 3 },
    fields: [
      { kind: 'length', key: 'width', label: 'Width', min: 24, max: 96 },
      { kind: 'length', key: 'height', label: 'Height', min: 14, max: 24 },
      { kind: 'length', key: 'depth', label: 'Depth', min: 12, max: 24 },
      { kind: 'int', key: 'cubbies', label: 'Cubbies', min: 1, max: 6 },
    ],
  },
  {
    id: 'raised-bed',
    name: 'Raised Bed',
    subtitle: '2×6 garden planter',
    defaults: { length: 72, width: 36, tiers: 2 },
    fields: [
      { kind: 'length', key: 'length', label: 'Length', min: 36, max: 120 },
      { kind: 'length', key: 'width', label: 'Width', min: 24, max: 60 },
      { kind: 'int', key: 'tiers', label: '2×6 courses', min: 1, max: 4 },
    ],
  },
  {
    id: 'blank',
    name: 'Blank',
    subtitle: 'Empty starter box',
    defaults: {},
    fields: [],
  },
];

export function findQuickStart(id: QuickStartId): QuickStartSpec {
  return QUICK_START_PROJECTS.find((q) => q.id === id) ?? QUICK_START_PROJECTS[0];
}

const r3 = (n: number) => Math.round(n * 1000) / 1000 || 0;
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

function boxPart(
  id: string,
  name: string,
  dimensions: { length: number; width: number; height: number },
  position: { x: number; y: number; z: number },
  material: WoodMaterial,
  shape: 'board' | 'cube' = 'cube',
): FurnitureObject {
  return {
    id,
    name,
    shape,
    dimensions: { length: r3(dimensions.length), width: r3(dimensions.width), height: r3(dimensions.height) },
    position: { x: r3(position.x), y: r3(position.y), z: r3(position.z) },
    rotation: { x: 0, y: 0, z: 0 },
    material,
    visible: true,
  };
}

/**
 * 2×4 Pine workbench with 3/4" Plywood top, center stretchers, and optional lower shelf.
 * Every part sits flush with zero overlap and rests on y = 0.
 */
function buildWorkbench(raw: Record<string, number | string>): { objects: FurnitureObject[]; joints: Joint[] } {
  const L = clamp(Number(raw.length ?? 60), 36, 96);
  const D = clamp(Number(raw.depth ?? 24), 18, 36);
  const H = clamp(Number(raw.height ?? 34), 28, 42);
  const hasShelf = String(raw.lowerShelf ?? 'yes') !== 'no';

  const pine = PRESET_WOOD_MATERIALS.pine;
  const ply = PRESET_WOOD_MATERIALS.plywood;
  const T = 0.75; // 3/4" plywood
  const S2 = 1.5; // 2×4 thickness
  const S4 = 3.5; // 2×4 width
  const overhang = 1;
  const SHELF_END_GAP = 0.125;

  const frameL = L - overhang * 2;
  const frameD = D - overhang * 2;
  const legH = H - T;
  const railCenterY = legH - S4 / 2;

  const legX = frameL / 2 - S4 / 2;
  const legZ = frameD / 2 - S2 / 2;

  const objects: FurnitureObject[] = [];
  let idx = 0;
  const add = (
    name: string,
    dims: { length: number; width: number; height: number },
    pos: { x: number; y: number; z: number },
    mat: WoodMaterial,
    shape: 'board' | 'cube' = 'cube',
  ) => {
    objects.push(boxPart(newId('qs_wb_' + idx++), name, dims, pos, mat, shape));
  };

  add('Workbench Top', { length: L, width: D, height: T }, { x: 0, y: H - T / 2, z: 0 }, ply, 'board');

  const legNames = ['Front Left Leg', 'Front Right Leg', 'Back Left Leg', 'Back Right Leg'];
  const legCoords: Array<[number, number]> = [
    [-legX, legZ],
    [legX, legZ],
    [-legX, -legZ],
    [legX, -legZ],
  ];
  legCoords.forEach(([x, z], i) => {
    add(legNames[i], { length: S4, width: S2, height: legH }, { x, y: legH / 2, z }, pine);
  });

  const longRailL = frameL - S4 * 2;
  add('Front Top Rail', { length: longRailL, width: S2, height: S4 }, { x: 0, y: railCenterY, z: legZ }, pine);
  add('Back Top Rail', { length: longRailL, width: S2, height: S4 }, { x: 0, y: railCenterY, z: -legZ }, pine);

  const sideRailL = frameD - S2 * 2;
  add('Left Top Rail', { length: S2, width: sideRailL, height: S4 }, { x: -(frameL / 2 - S2 / 2), y: railCenterY, z: 0 }, pine);
  add('Right Top Rail', { length: S2, width: sideRailL, height: S4 }, { x: frameL / 2 - S2 / 2, y: railCenterY, z: 0 }, pine);

  const stretcherCount = L >= 72 ? 2 : 1;
  for (let i = 0; i < stretcherCount; i++) {
    const sx = stretcherCount === 1 ? 0 : (i === 0 ? -longRailL / 6 : longRailL / 6);
    add(
      stretcherCount === 1 ? 'Center Stretcher' : 'Center Stretcher ' + (i + 1),
      { length: S2, width: sideRailL, height: S4 },
      { x: sx, y: railCenterY, z: 0 },
      pine,
    );
  }

  if (hasShelf) {
    const shelfRailY = 6 + S4 / 2;
    add('Front Shelf Rail', { length: longRailL, width: S2, height: S4 }, { x: 0, y: shelfRailY, z: legZ }, pine);
    add('Back Shelf Rail', { length: longRailL, width: S2, height: S4 }, { x: 0, y: shelfRailY, z: -legZ }, pine);
    add('Left Shelf Rail', { length: S2, width: sideRailL, height: S4 }, { x: -(frameL / 2 - S2 / 2), y: shelfRailY, z: 0 }, pine);
    add('Right Shelf Rail', { length: S2, width: sideRailL, height: S4 }, { x: frameL / 2 - S2 / 2, y: shelfRailY, z: 0 }, pine);
    // Rests on the front and back shelf rails, with 1/8" at each end so it drops in between the legs.
    add(
      'Lower Shelf',
      { length: longRailL - SHELF_END_GAP * 2, width: frameD, height: T },
      { x: 0, y: 6 + S4 + T / 2, z: 0 },
      ply,
      'board',
    );
  }

  return { objects, joints: [] };
}

/**
 * Solid hardwood table with 1.5" top, 4 square legs, and 4 recessed aprons.
 */
function buildTable(raw: Record<string, number | string>): { objects: FurnitureObject[]; joints: Joint[] } {
  const L = clamp(Number(raw.length ?? 60), 24, 96);
  const W = clamp(Number(raw.width ?? 32), 18, 48);
  const H = clamp(Number(raw.height ?? 30), 16, 42);
  const species = String(raw.wood ?? 'oak') as WoodSpecies;
  const mat = PRESET_WOOD_MATERIALS[species] ?? PRESET_WOOD_MATERIALS.oak;

  const topT = 1.5;
  const legS = 2.5;
  const apronH = Math.min(3.5, Math.max(2, H - topT - 8));
  const apronT = 0.75;
  const inset = 2;

  const legH = H - topT;
  const legX = L / 2 - inset - legS / 2;
  const legZ = W / 2 - inset - legS / 2;
  const apronY = legH - apronH / 2;

  const objects: FurnitureObject[] = [];
  let idx = 0;
  const add = (
    name: string,
    dims: { length: number; width: number; height: number },
    pos: { x: number; y: number; z: number },
    shape: 'board' | 'cube' = 'cube',
  ) => {
    objects.push(boxPart(newId('qs_tb_' + idx++), name, dims, pos, mat, shape));
  };

  add('Tabletop', { length: L, width: W, height: topT }, { x: 0, y: H - topT / 2, z: 0 }, 'board');

  const legNames = ['Front Left Leg', 'Front Right Leg', 'Back Left Leg', 'Back Right Leg'];
  const legCoords: Array<[number, number]> = [
    [-legX, legZ],
    [legX, legZ],
    [-legX, -legZ],
    [legX, -legZ],
  ];
  legCoords.forEach(([x, z], i) => {
    add(legNames[i], { length: legS, width: legS, height: legH }, { x, y: legH / 2, z });
  });

  const longApronL = Math.max(4, (L - inset * 2) - legS * 2);
  const sideApronL = Math.max(4, (W - inset * 2) - legS * 2);

  add('Front Apron', { length: longApronL, width: apronT, height: apronH }, { x: 0, y: apronY, z: legZ }, 'board');
  add('Back Apron', { length: longApronL, width: apronT, height: apronH }, { x: 0, y: apronY, z: -legZ }, 'board');
  add('Left Apron', { length: apronT, width: sideApronL, height: apronH }, { x: -legX, y: apronY, z: 0 }, 'board');
  add('Right Apron', { length: apronT, width: sideApronL, height: apronH }, { x: legX, y: apronY, z: 0 }, 'board');

  return { objects, joints: [] };
}

/**
 * 2×6 Pine raised garden bed with stacked courses and 4 interior 2×4 corner posts.
 */
function buildRaisedBed(raw: Record<string, number | string>): { objects: FurnitureObject[]; joints: Joint[] } {
  const L = clamp(Number(raw.length ?? 72), 36, 120);
  const W = clamp(Number(raw.width ?? 36), 24, 60);
  const tiers = clamp(Math.round(Number(raw.tiers ?? 2)), 1, 4);

  const pine = PRESET_WOOD_MATERIALS.pine;
  const thick = 1.5; // 2×6 thickness
  const boardH = 5.5; // 2×6 height
  const totalH = tiers * boardH;
  const postW = 3.5; // 2×4 corner post

  const objects: FurnitureObject[] = [];
  let idx = 0;
  const add = (
    name: string,
    dims: { length: number; width: number; height: number },
    pos: { x: number; y: number; z: number },
  ) => {
    objects.push(boxPart(newId('qs_rb_' + idx++), name, dims, pos, pine, 'cube'));
  };

  const endLen = W - thick * 2;
  const fbZ = W / 2 - thick / 2;
  const lrX = L / 2 - thick / 2;

  for (let t = 0; t < tiers; t++) {
    const cy = t * boardH + boardH / 2;
    const suffix = tiers > 1 ? ' (Tier ' + (t + 1) + ')' : '';
    add('Front Side' + suffix, { length: L, width: thick, height: boardH }, { x: 0, y: cy, z: fbZ });
    add('Back Side' + suffix, { length: L, width: thick, height: boardH }, { x: 0, y: cy, z: -fbZ });
    add('Left End' + suffix, { length: thick, width: endLen, height: boardH }, { x: -lrX, y: cy, z: 0 });
    add('Right End' + suffix, { length: thick, width: endLen, height: boardH }, { x: lrX, y: cy, z: 0 });
  }

  const postX = L / 2 - thick - postW / 2;
  const postZ = W / 2 - thick - thick / 2;
  const postNames = ['Front Left Post', 'Front Right Post', 'Back Left Post', 'Back Right Post'];
  const postCoords: Array<[number, number]> = [
    [-postX, postZ],
    [postX, postZ],
    [-postX, -postZ],
    [postX, -postZ],
  ];
  postCoords.forEach(([x, z], i) => {
    add(postNames[i], { length: postW, width: thick, height: totalH }, { x, y: totalH / 2, z });
  });

  return { objects, joints: [] };
}

const BUILTIN_IDS = new Set<QuickStartId>(['bookshelf', 'base-cabinet', 'upper-cabinet', 'window-bench']);

/** Build the parts & joints for any non-blank quick-start project. */
export function buildQuickStartParts(
  id: QuickStartId,
  input: Record<string, number | string>,
): { objects: FurnitureObject[]; joints: Joint[] } {
  if (id === 'workbench') return buildWorkbench(input);
  if (id === 'table') return buildTable(input);
  if (id === 'raised-bed') return buildRaisedBed(input);
  if (BUILTIN_IDS.has(id)) {
    const placed = placeBuiltIn(
      [],
      undefined,
      { template: id as BuiltInTemplateId, input },
      PRESET_WOOD_MATERIALS.birch,
    );
    if (placed) return { objects: placed.objects, joints: placed.joints };
  }
  return { objects: [], joints: [] };
}

/** Build a full preview FurnitureProject (used for live shop summary and project creation). */
export function buildQuickStartProject(
  id: QuickStartId,
  input: Record<string, number | string>,
  name: string,
  unit: LengthUnit,
): FurnitureProject {
  const { objects, joints } = buildQuickStartParts(id, input);
  const now = Date.now();
  return {
    id: newId('proj'),
    name: name.trim() || findQuickStart(id).name,
    createdAt: now,
    updatedAt: now,
    unit,
    objects,
    joints: joints.length ? joints : undefined,
    snapSettings: {
      enabled: true,
      faceSnap: true,
      gridSnap: true,
      gridSize: 0.5,
      floorCollision: true,
    },
    showFloor: true,
    floorOpacity: 0.4,
  };
}

/** Compute the live shop summary (parts, lumber/sheets to buy, hardware, est. cost) from the real cut-list engine. */
export function summarizeQuickStart(project: FurnitureProject, devicePrices?: PriceSettings): QuickStartSummary {
  const cutList = generateCutList(project);
  const sections = cutListSections(cutList, project.unit);
  const hardware = projectHardware(project);
  const buys = lumberBuyList(sections);
  const sheetBuys = sheetBuyList(sections);
  const cost = projectCost(sections, shoppingHardware(project), resolvePrices(devicePrices, project.prices));

  const partCount = cutList.reduce((sum, item) => sum + item.quantity, 0);
  const stockLines: string[] = [];

  for (const b of buys) {
    if (b.sticks.length > 0) {
      stockLines.push(b.sticks.length + ' × ' + b.profile + ' (' + stickFeet(b.stockLength) + ')');
    }
  }
  for (const s of sheetBuys) {
    if (s.sheets.sheets > 0) {
      stockLines.push(s.sheets.sheets + ' × ' + s.title + ' (4×8)');
    }
  }
  if (stockLines.length === 0) {
    for (const s of sections) {
      if (s.kind === 'lumber' && s.summary) {
        stockLines.push(s.title + ': ' + s.summary);
      }
    }
  }

  const hardwareCount = hardware.reduce((sum, h) => sum + h.quantity, 0);
  const estimatedCost = cost.total > 0 ? 'Est. ' + formatMoney(cost.total) : null;

  return { partCount, stockLines, hardwareCount, estimatedCost };
}
