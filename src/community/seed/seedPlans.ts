import type { FurnitureObject, FurnitureProject, Joint, ButtFasten, WoodMaterial } from '../../types/furniture';
import { defaultBoardOptions } from '../../utils/boardGeometry';
import { PRESET_WOOD_MATERIALS } from '../../utils/woodTextureGenerator';
import { pairContact } from '../../joinery/joints';
import type { CommunityPlanSummary } from '../../sync/community/types';

/**
 * Starter plans to seed the Community feed. Each one is an ordinary
 * FurnitureProject (the same payload POST /api/v1/community/plans takes),
 * built from real lumber sizes in inches:
 *   2x2 = 1.5 x 1.5, 2x4 = 1.5 x 3.5, 2x6 = 1.5 x 5.5, 4x4 = 3.5 x 3.5,
 *   1x2 = 0.75 x 1.5, 1x3 = 0.75 x 2.5, 1x4 = 0.75 x 3.5, 1x6 = 0.75 x 5.5,
 *   1x8 = 0.75 x 7.25, 1x10 = 0.75 x 9.25, 1x12 = 0.75 x 11.25,
 *   plywood 3/4", 1/2" and 1/4".
 * Axes match the editor: length = X, height = Y (up), width = Z; positions are
 * part centers and every plan sits on the floor (y = 0).
 *
 * Nothing here is uploaded. See docs/community-seed-plans.md.
 */

export type SeedDifficulty = 'Beginner' | 'Intermediate';

export interface SeedPlan {
  /** Stable slug; also the base of every part and joint id. */
  id: string;
  /** Community title (80 chars max, no links). */
  title: string;
  /** Community description (500 chars max, no links). */
  description: string;
  /** Seed-only metadata. Community has no column for these yet. */
  difficulty: SeedDifficulty;
  tags: string[];
  /** How the butt joints the plan generates are held. */
  fasten: ButtFasten;
  objects: Omit<FurnitureObject, 'id'>[];
}

type Range = [number, number];

const pine = PRESET_WOOD_MATERIALS.pine;
const ply = PRESET_WOOD_MATERIALS.plywood;
const oak = PRESET_WOOD_MATERIALS.oak;
const walnut = PRESET_WOOD_MATERIALS.walnut;
const cherry = PRESET_WOOD_MATERIALS.cherry;

const r4 = (n: number) => Math.round(n * 10000) / 10000;

/** A rectangular part from its extents (min/max on each axis). */
function b(
  name: string,
  x: Range,
  y: Range,
  z: Range,
  material: WoodMaterial,
  board: Partial<NonNullable<FurnitureObject['board']>> = {},
): Omit<FurnitureObject, 'id'> {
  return {
    name,
    shape: 'board',
    dimensions: { length: r4(x[1] - x[0]), width: r4(z[1] - z[0]), height: r4(y[1] - y[0]) },
    position: { x: r4((x[0] + x[1]) / 2), y: r4((y[0] + y[1]) / 2), z: r4((z[0] + z[1]) / 2) },
    rotation: { x: 0, y: 0, z: 0 },
    material: { ...material },
    visible: true,
    board: { ...defaultBoardOptions(), ...board },
  };
}

/** Round stock (a dowel or peg) lying along X or Z, centered at (x, y, z). */
function dowel(
  name: string,
  center: [number, number, number],
  diameter: number,
  length: number,
  along: 'x' | 'z',
  material: WoodMaterial,
): Omit<FurnitureObject, 'id'> {
  return {
    name,
    shape: 'cylinder',
    dimensions: { length: diameter, width: diameter, height: length },
    position: { x: center[0], y: center[1], z: center[2] },
    rotation: along === 'x' ? { x: 0, y: 0, z: 90 } : { x: 90, y: 0, z: 0 },
    material: { ...material },
    visible: true,
  };
}

/** Mirror a part across X = 0 (renamed). */
function mx(part: Omit<FurnitureObject, 'id'>, name: string): Omit<FurnitureObject, 'id'> {
  return { ...part, name, position: { ...part.position, x: r4(-part.position.x) || 0 }, material: { ...part.material }, board: part.board ? { ...part.board, holes: [...part.board.holes] } : undefined };
}

/** Mirror a part across Z = 0 (renamed). */
function mz(part: Omit<FurnitureObject, 'id'>, name: string): Omit<FurnitureObject, 'id'> {
  return { ...part, name, position: { ...part.position, z: r4(-part.position.z) || 0 }, material: { ...part.material }, board: part.board ? { ...part.board, holes: [...part.board.holes] } : undefined };
}

/** The same part at all four corners (+x+z given; names get 2..4). */
function corners(part: Omit<FurnitureObject, 'id'>): Omit<FurnitureObject, 'id'>[] {
  const n = part.name;
  return [part, mx(part, n + ' 2'), mz(part, n + ' 3'), mz(mx(part, n), n + ' 4')];
}

// ---------------------------------------------------------------------------

function workbench(): SeedPlan['objects'] {
  return [
    b('Top', [-30, 30], [35.25, 36], [-12, 12], ply),
    b('Front Rail', [-30, 30], [31.75, 35.25], [10.5, 12], pine),
    b('Back Rail', [-30, 30], [31.75, 35.25], [-12, -10.5], pine),
    b('End Rail', [-30, -28.5], [31.75, 35.25], [-10.5, 10.5], pine),
    b('End Rail 2', [28.5, 30], [31.75, 35.25], [-10.5, 10.5], pine),
    ...corners(b('Leg', [25, 28.5], [0, 35.25], [9, 10.5], pine)),
    b('Front Stretcher', [-25, 25], [6, 9.5], [9, 10.5], pine),
    b('Back Stretcher', [-25, 25], [6, 9.5], [-10.5, -9], pine),
    b('Lower Shelf', [-25, 25], [9.5, 10.25], [-10.5, 10.5], ply),
  ];
}

function sawhorse(): SeedPlan['objects'] {
  return [
    b('Top Beam', [-18, 18], [26.5, 30], [-0.75, 0.75], pine),
    ...corners(b('Leg', [14.5, 18], [1.5, 30], [0.75, 2.25], pine)),
    b('Foot', [-18, -14.5], [0, 1.5], [-9, 9], pine),
    b('Foot 2', [14.5, 18], [0, 1.5], [-9, 9], pine),
    b('Lower Rail', [-14.5, 14.5], [10, 13.5], [0.75, 2.25], pine),
    b('Lower Rail 2', [-14.5, 14.5], [10, 13.5], [-2.25, -0.75], pine),
  ];
}

function stepStool(): SeedPlan['objects'] {
  const upper = b('Upper Side', [7.25, 8], [0, 15.25], [-9.25, 0], pine);
  const lower = b('Lower Side', [7.25, 8], [0, 7.25], [0, 9.25], pine);
  return [
    upper, mx(upper, 'Upper Side 2'),
    lower, mx(lower, 'Lower Side 2'),
    b('Top Step', [-8, 8], [15.25, 16], [-9.25, 0], pine, { edge: 'roundover', edgeSize: 0.25 }),
    b('Bottom Step', [-8, 8], [7.25, 8], [0, 9.25], pine, { edge: 'roundover', edgeSize: 0.25 }),
    b('Riser', [-7.25, 7.25], [8, 15.25], [-0.75, 0], pine),
    b('Back Stretcher', [-7.25, 7.25], [11.75, 15.25], [-9.25, -8.5], pine),
    b('Front Kick', [-7.25, 7.25], [3.75, 7.25], [8.5, 9.25], pine),
  ];
}

function bookshelf(): SeedPlan['objects'] {
  const side = b('Side', [14.25, 15], [0, 48], [-5.625, 5.625], pine);
  return [
    side, mx(side, 'Side 2'),
    b('Top', [-14.25, 14.25], [47.25, 48], [-5.625, 5.625], pine),
    b('Bottom Shelf', [-14.25, 14.25], [2.5, 3.25], [-5.625, 5.625], pine),
    b('Shelf', [-14.25, 14.25], [17.75, 18.5], [-5.625, 5.625], pine),
    b('Shelf 2', [-14.25, 14.25], [32.5, 33.25], [-5.625, 5.625], pine),
    b('Front Kick', [-14.25, 14.25], [0, 2.5], [4.875, 5.625], pine),
    b('Back Kick', [-14.25, 14.25], [0, 2.5], [-5.625, -4.875], pine),
    b('Back Panel', [-15, 15], [0, 48], [-5.875, -5.625], ply),
  ];
}

function floatingShelf(): SeedPlan['objects'] {
  return [
    b('Bottom', [-18, 18], [0, 0.75], [0, 7.25], pine),
    b('Wall Cleat', [-17.25, 17.25], [0.75, 2.25], [0, 1.5], pine),
    b('End Cap', [-18, -17.25], [0.75, 2.25], [0, 7.25], pine),
    b('End Cap 2', [17.25, 18], [0.75, 2.25], [0, 7.25], pine),
    b('Top', [-18, 18], [2.25, 3], [0, 7.25], pine),
    b('Front', [-18, 18], [0, 3], [7.25, 8], pine),
  ];
}

function planter(): SeedPlan['objects'] {
  const out: SeedPlan['objects'] = [];
  for (const [i, y] of ([[0, [2, 7.5]], [1, [7.5, 13]]] as const)) {
    const sfx = i === 0 ? '' : ' Upper';
    out.push(b('Side Slat' + sfx, [-12, 12], [y[0], y[1]], [5.25, 6], pine));
    out.push(b('Side Slat' + sfx + ' 2', [-12, 12], [y[0], y[1]], [-6, -5.25], pine));
    out.push(b('End Slat' + sfx, [11.25, 12], [y[0], y[1]], [-5.25, 5.25], pine));
    out.push(b('End Slat' + sfx + ' 2', [-12, -11.25], [y[0], y[1]], [-5.25, 5.25], pine));
  }
  out.push(...corners(b('Corner Post', [9.75, 11.25], [0, 13], [3.75, 5.25], pine)));
  out.push(b('Floor Cleat', [-9.75, 9.75], [2, 3.5], [4.5, 5.25], pine));
  out.push(b('Floor Cleat 2', [-9.75, 9.75], [2, 3.5], [-5.25, -4.5], pine));
  [-9.75, -5.75, -1.75, 2.25, 6.25].forEach((x0, i) => {
    out.push(b(i === 0 ? 'Floor Board' : 'Floor Board ' + (i + 1), [x0, x0 + 3.5], [3.5, 4.25], [-5.25, 5.25], pine));
  });
  return out;
}

function gardenBed(): SeedPlan['objects'] {
  const out: SeedPlan['objects'] = [];
  for (const [y0, y1, sfx] of [[0, 5.5, ''], [5.5, 11, ' Upper']] as const) {
    out.push(b('Long Side' + sfx, [-48, 48], [y0, y1], [22.5, 24], pine));
    out.push(b('Long Side' + sfx + ' 2', [-48, 48], [y0, y1], [-24, -22.5], pine));
    out.push(b('End' + sfx, [46.5, 48], [y0, y1], [-22.5, 22.5], pine));
    out.push(b('End' + sfx + ' 2', [-48, -46.5], [y0, y1], [-22.5, 22.5], pine));
  }
  out.push(...corners(b('Corner Post', [43, 46.5], [0, 11], [19, 22.5], pine)));
  out.push(b('Center Brace', [-0.75, 0.75], [7.5, 11], [-22.5, 22.5], pine));
  return out;
}

function outdoorBench(): SeedPlan['objects'] {
  const out: SeedPlan['objects'] = [];
  [-7.75, -3.75, 0.25, 4.25].forEach((z0, i) => {
    out.push(b(i === 0 ? 'Seat Slat' : 'Seat Slat ' + (i + 1), [-24, 24], [16, 17.5], [z0, z0 + 3.5], pine, { edge: 'roundover', edgeSize: 0.25 }));
  });
  out.push(...corners(b('Leg', [18.5, 20], [0, 12.5], [4.25, 7.75], pine)));
  out.push(b('Seat Support', [18.5, 20], [12.5, 16], [-7.75, 7.75], pine));
  out.push(b('Seat Support 2', [-20, -18.5], [12.5, 16], [-7.75, 7.75], pine));
  out.push(b('Lower Rail', [18.5, 20], [4, 7.5], [-4.25, 4.25], pine));
  out.push(b('Lower Rail 2', [-20, -18.5], [4, 7.5], [-4.25, 4.25], pine));
  out.push(b('Center Stretcher', [-18.5, 18.5], [4, 7.5], [-0.75, 0.75], pine));
  return out;
}

function coatRack(): SeedPlan['objects'] {
  const out: SeedPlan['objects'] = [
    b('Back Board', [-18, 18], [0, 5.5], [0, 0.75], pine, { edge: 'chamfer', edgeSize: 0.125 }),
    b('Hat Shelf', [-18, 18], [5.5, 6.25], [0, 5.5], pine, { edge: 'roundover', edgeSize: 0.25 }),
    b('Bracket', [-15, -14.25], [2, 5.5], [0.75, 4.25], pine),
    b('Bracket 2', [14.25, 15], [2, 5.5], [0.75, 4.25], pine),
  ];
  [-12, -6, 0, 6, 12].forEach((x, i) => {
    out.push(dowel(i === 0 ? 'Peg' : 'Peg ' + (i + 1), [x, 2.75, 2.5], 0.75, 3.5, 'z', oak));
  });
  return out;
}

function shoeRack(): SeedPlan['objects'] {
  const end = b('End', [14.25, 15], [0, 14], [-5.625, 5.625], pine);
  return [
    end, mx(end, 'End 2'),
    b('Bottom Shelf', [-14.25, 14.25], [2, 2.75], [-5.625, 5.625], pine),
    b('Middle Shelf', [-14.25, 14.25], [7.5, 8.25], [-5.625, 5.625], pine),
    b('Top Shelf', [-14.25, 14.25], [13.25, 14], [-5.625, 5.625], pine),
    b('Back Rail', [-14.25, 14.25], [10.75, 13.25], [-5.625, -4.875], pine),
    b('Front Kick', [-14.25, 14.25], [0.5, 2], [4.875, 5.625], pine),
  ];
}

function garageShelves(): SeedPlan['objects'] {
  const out: SeedPlan['objects'] = [...corners(b('Post', [20.5, 24], [0, 72], [10.5, 12], pine))];
  [6, 28, 50, 71.25].forEach((top, i) => {
    const n = i === 0 ? '' : ' ' + (i + 1);
    out.push(b('Front Rail' + n, [-20.5, 20.5], [top - 3.5, top], [10.5, 12], pine));
    out.push(b('Back Rail' + n, [-20.5, 20.5], [top - 3.5, top], [-12, -10.5], pine));
    out.push(b('Center Support' + n, [-0.75, 0.75], [top - 3.5, top], [-10.5, 10.5], pine));
    out.push(b('Shelf' + n, [-20.5, 20.5], [top, top + 0.75], [-12, 12], ply));
  });
  return out;
}

function crosscutSled(): SeedPlan['objects'] {
  return [
    b('Runner', [-6.375, -5.625], [0, 0.375], [-9, 9], oak),
    b('Runner 2', [5.625, 6.375], [0, 0.375], [-9, 9], oak),
    b('Base', [-12, 12], [0.375, 0.875], [-9, 9], ply),
    b('Rear Fence', [-12, 12], [0.875, 4.375], [-9, -7.5], pine),
    b('Front Fence', [-12, 12], [0.875, 4.375], [7.5, 9], pine),
    b('Blade Guard Block', [-1.75, 1.75], [4.375, 5.875], [-9, -5.5], pine),
  ];
}

function kidsTable(): SeedPlan['objects'] {
  return [
    b('Top', [-12, 12], [19.25, 20], [-12, 12], ply, { cornerRadius: 1.5, edge: 'roundover', edgeSize: 0.25 }),
    ...corners(b('Leg', [9.5, 11], [0, 19.25], [9.5, 11], pine)),
    b('Front Apron', [-9.5, 9.5], [16.75, 19.25], [10.25, 11], pine),
    b('Back Apron', [-9.5, 9.5], [16.75, 19.25], [-11, -10.25], pine),
    b('Side Apron', [10.25, 11], [16.75, 19.25], [-9.5, 9.5], pine),
    b('Side Apron 2', [-11, -10.25], [16.75, 19.25], [-9.5, 9.5], pine),
  ];
}

function nightstand(): SeedPlan['objects'] {
  const side = b('Side', [8.25, 9], [0, 23.25], [-7.5, 7.5], ply);
  return [
    side, mx(side, 'Side 2'),
    b('Top', [-9, 9], [23.25, 24], [-7.5, 7.5], ply, { edge: 'roundover', edgeSize: 0.125 }),
    b('Bottom Shelf', [-8.25, 8.25], [3, 3.75], [-7.5, 7.5], ply),
    b('Middle Shelf', [-8.25, 8.25], [12, 12.75], [-7.5, 7.5], ply),
    b('Toe Kick', [-8.25, 8.25], [0, 3], [6.75, 7.5], ply),
    b('Back', [-9, 9], [0, 23.25], [-7.75, -7.5], ply),
  ];
}

function cuttingBoard(): SeedPlan['objects'] {
  const out: SeedPlan['objects'] = [];
  for (let i = 0; i < 8; i++) {
    const z0 = -6 + i * 1.5;
    out.push(b(i === 0 ? 'Strip' : 'Strip ' + (i + 1), [-9, 9], [0, 1.25], [z0, z0 + 1.5], i % 2 === 0 ? walnut : cherry));
  }
  return out;
}

function storageCrate(): SeedPlan['objects'] {
  const out: SeedPlan['objects'] = [];
  [[0, 3.5], [3.75, 7.25], [7.5, 11]].forEach(([y0, y1], i) => {
    const n = i === 0 ? '' : ' ' + (i + 1);
    out.push(b('Side Slat' + n, [-9, 9], [y0, y1], [5.25, 6], pine));
    out.push(b('Back Slat' + n, [-9, 9], [y0, y1], [-6, -5.25], pine));
    out.push(b('End Slat' + n, [8.25, 9], [y0, y1], [-5.25, 5.25], pine));
    out.push(b('End Slat' + n + ' B', [-9, -8.25], [y0, y1], [-5.25, 5.25], pine));
  });
  out.push(b('Bottom', [-8.25, 8.25], [0, 0.5], [-5.25, 5.25], ply));
  out.push(...corners(b('Corner Post', [6.75, 8.25], [0.5, 11], [3.75, 5.25], pine)));
  return out;
}

function cleatWall(): SeedPlan['objects'] {
  const holes = [-4, -2, 0, 2, 4].map((x, i) => ({ id: 'h' + i, x, z: 0.5, diameter: 0.5 }));
  return [
    b('Backer', [-24, 24], [0, 24], [0, 0.75], ply),
    b('Wall Cleat', [-24, 24], [4, 7.5], [0.75, 1.5], ply),
    b('Wall Cleat 2', [-24, 24], [12, 15.5], [0.75, 1.5], ply),
    b('Wall Cleat 3', [-24, 24], [20, 23.5], [0.75, 1.5], ply),
    b('Driver Rack Cleat', [-20, -10], [7.5, 11], [0.75, 1.5], ply),
    b('Driver Rack', [-20, -10], [7.5, 8.25], [1.5, 5], pine, { holes }),
    b('Bin Cleat', [0, 16], [15.5, 19], [0.75, 1.5], ply),
    b('Bin Bottom', [0, 16], [15.5, 16.25], [1.5, 5.5], pine),
    b('Bin Lip', [0, 16], [16.25, 18.25], [4.75, 5.5], pine),
  ];
}

function plywoodDesk(): SeedPlan['objects'] {
  const side = b('Side', [23.25, 24], [0, 29.25], [-12, 12], ply);
  return [
    side, mx(side, 'Side 2'),
    b('Top', [-24, 24], [29.25, 30], [-12, 12], ply, { edge: 'roundover', edgeSize: 0.125 }),
    b('Modesty Panel', [-23.25, 23.25], [14, 29.25], [-12, -11.25], ply),
    b('Front Stretcher', [-23.25, 23.25], [26.25, 29.25], [11.25, 12], ply),
  ];
}

function harvestTable(): SeedPlan['objects'] {
  const out: SeedPlan['objects'] = [];
  [-14.25, -8.5, -2.75, 3, 8.75].forEach((z0, i) => {
    out.push(b(i === 0 ? 'Top Board' : 'Top Board ' + (i + 1), [-36, 36], [28.5, 30], [z0, z0 + 5.5], pine));
  });
  out.push(...corners(b('Leg', [28.5, 32], [0, 28.5], [8.5, 12], pine)));
  out.push(b('Long Apron', [-28.5, 28.5], [25, 28.5], [10.5, 12], pine));
  out.push(b('Long Apron 2', [-28.5, 28.5], [25, 28.5], [-12, -10.5], pine));
  out.push(b('End Apron', [30.5, 32], [25, 28.5], [-8.5, 8.5], pine));
  out.push(b('End Apron 2', [-32, -30.5], [25, 28.5], [-8.5, 8.5], pine));
  out.push(b('Center Support', [-0.75, 0.75], [25, 28.5], [-10.5, 10.5], pine));
  return out;
}

function toolTote(): SeedPlan['objects'] {
  const end = b('End', [8.25, 9], [0, 10], [-2.75, 2.75], pine, { cornerRadius: 1 });
  return [
    b('Bottom', [-8.25, 8.25], [0, 0.75], [-2.75, 2.75], pine),
    end, mx(end, 'End 2'),
    b('Side', [-9, 9], [0, 3.5], [2.75, 3.5], pine),
    b('Side 2', [-9, 9], [0, 3.5], [-3.5, -2.75], pine),
    dowel('Handle', [0, 8.5, 0], 1, 16.5, 'x', oak),
  ];
}

function entryBench(): SeedPlan['objects'] {
  const end = b('End', [17.25, 18], [0, 17.25], [-5.625, 5.625], pine);
  return [
    end, mx(end, 'End 2'),
    b('Seat', [-18, 18], [17.25, 18.75], [-5.625, 5.625], pine, { edge: 'roundover', edgeSize: 0.25 }),
    b('Shoe Shelf', [-17.25, 17.25], [4, 4.75], [-5.625, 5.625], pine),
    b('Front Apron', [-17.25, 17.25], [13.75, 17.25], [4.875, 5.625], pine),
    b('Back Apron', [-17.25, 17.25], [13.75, 17.25], [-5.625, -4.875], pine),
  ];
}

function firewoodRack(): SeedPlan['objects'] {
  return [
    b('Base Rail', [-24, 24], [0, 3.5], [5.5, 7], pine),
    b('Base Rail 2', [-24, 24], [0, 3.5], [-7, -5.5], pine),
    b('Base Cross', [-24, -22.5], [0, 3.5], [-5.5, 5.5], pine),
    b('Base Cross 2', [-0.75, 0.75], [0, 3.5], [-5.5, 5.5], pine),
    b('Base Cross 3', [22.5, 24], [0, 3.5], [-5.5, 5.5], pine),
    ...corners(b('Upright', [20.5, 24], [3.5, 48], [5.5, 7], pine)),
    b('Top Tie', [20.5, 24], [44.5, 48], [-5.5, 5.5], pine),
    b('Top Tie 2', [-24, -20.5], [44.5, 48], [-5.5, 5.5], pine),
  ];
}

function plantStand(): SeedPlan['objects'] {
  const out: SeedPlan['objects'] = [...corners(b('Leg', [4.5, 6], [0, 24], [4.5, 6], pine))];
  for (const [y0, y1, sfx] of [[21.5, 24, ''], [6, 8.5, ' Lower']] as const) {
    out.push(b('Apron' + sfx, [-4.5, 4.5], [y0, y1], [5.25, 6], pine));
    out.push(b('Apron' + sfx + ' 2', [-4.5, 4.5], [y0, y1], [-6, -5.25], pine));
    out.push(b('Apron' + sfx + ' 3', [5.25, 6], [y0, y1], [-4.5, 4.5], pine));
    out.push(b('Apron' + sfx + ' 4', [-6, -5.25], [y0, y1], [-4.5, 4.5], pine));
  }
  [-6, -1.75, 2.5].forEach((z0, i) => {
    out.push(b(i === 0 ? 'Top Slat' : 'Top Slat ' + (i + 1), [-6, 6], [24, 24.75], [z0, z0 + 3.5], pine));
  });
  [-4.5, -1.375, 1.75].forEach((z0, i) => {
    out.push(b(i === 0 ? 'Shelf Slat' : 'Shelf Slat ' + (i + 1), [-6, 6], [8.5, 9.25], [z0, z0 + 2.75], pine));
  });
  return out;
}

function mobileBox(): SeedPlan['objects'] {
  // A low plywood under-bed box; casters screw to the bottom (not modeled as stock).
  const side = b('Side', [-15, 15], [0, 6], [9.25, 10], ply);
  return [
    side, mz(side, 'Side 2'),
    b('End', [14.25, 15], [0, 6], [-9.25, 9.25], ply),
    b('End 2', [-15, -14.25], [0, 6], [-9.25, 9.25], ply),
    b('Bottom', [-14.25, 14.25], [0, 0.5], [-9.25, 9.25], ply),
  ];
}

// ---------------------------------------------------------------------------

export const SEED_PLANS: SeedPlan[] = [
  {
    id: 'seed-2x4-workbench',
    title: 'Weekend 2x4 Workbench',
    description: 'A sturdy 5 ft shop bench made from 2x4s and one sheet of 3/4" plywood. The top frame and legs screw together, a lower shelf holds your tools, and the whole thing stands 36" tall. A good first project for a new shop.',
    difficulty: 'Beginner', tags: ['shop', 'workbench', '2x4', 'plywood'], fasten: 'glue-screws',
    objects: workbench(),
  },
  {
    id: 'seed-upright-sawhorse',
    title: 'Upright 2x4 Sawhorse',
    description: 'A 30" tall sawhorse with straight legs, so there are no angle cuts. Legs sandwich a 2x4 top beam, feet keep it steady, and side rails stop the wobble. Build two and lay a sheet of plywood across them for an instant table.',
    difficulty: 'Beginner', tags: ['shop', 'sawhorse', '2x4'], fasten: 'glue-screws',
    objects: sawhorse(),
  },
  {
    id: 'seed-two-step-stool',
    title: 'Two-Step Kitchen Stool',
    description: 'A compact two-step stool for reaching high shelves. Steps sit at 8" and 16", cut from 1x10 pine with a 1x8 riser and 1x4 braces. Round over the step edges and it is ready for the kitchen or the garage.',
    difficulty: 'Beginner', tags: ['home', 'stool', 'kids', '1x10'], fasten: 'glue-screws',
    objects: stepStool(),
  },
  {
    id: 'seed-1x12-bookshelf',
    title: 'Simple 1x12 Bookshelf',
    description: 'A 4 ft bookshelf from 1x12 pine boards with three shelves, a toe kick, and a 1/4" plywood back that keeps it square. Every cut is straight across, so a circular saw and a drill are all you need.',
    difficulty: 'Beginner', tags: ['home', 'shelf', 'storage', '1x12'], fasten: 'glue-screws',
    objects: bookshelf(),
  },
  {
    id: 'seed-floating-shelf',
    title: 'Hidden-Cleat Floating Shelf',
    description: 'A 36" floating shelf built as a hollow box that slides over a 2x2 cleat screwed to the wall studs. Top and bottom are 1x8, the front is a 1x4 ripped to 3". No brackets show once it is up.',
    difficulty: 'Intermediate', tags: ['home', 'shelf', 'wall'], fasten: 'glue',
    objects: floatingShelf(),
  },
  {
    id: 'seed-cedar-planter',
    title: 'Porch Planter Box',
    description: 'A 24" planter with 1x6 slat sides, 2x2 corner posts that double as feet, and a slatted 1x4 floor that drains. Build it from cedar or another outdoor wood, and line it with landscape fabric before adding soil.',
    difficulty: 'Beginner', tags: ['outdoor', 'garden', 'planter'], fasten: 'screws',
    objects: planter(),
  },
  {
    id: 'seed-4x8-garden-bed',
    title: '4x8 Raised Garden Bed',
    description: 'A classic 4 by 8 ft raised bed, 11" deep, from two rows of 2x6 boards screwed to 4x4 corner posts. A center brace keeps the long sides from bowing once it is full of soil. Use cedar or untreated wood for vegetables.',
    difficulty: 'Beginner', tags: ['outdoor', 'garden', '2x6'], fasten: 'screws',
    objects: gardenBed(),
  },
  {
    id: 'seed-2x4-outdoor-bench',
    title: 'Backyard 2x4 Bench',
    description: 'A 4 ft bench made only from 2x4s. Four seat slats rest on two leg frames tied together by a center stretcher. It seats two adults, stands 17 1/2" tall, and costs about the price of a pizza.',
    difficulty: 'Beginner', tags: ['outdoor', 'bench', 'seating', '2x4'], fasten: 'screws',
    objects: outdoorBench(),
  },
  {
    id: 'seed-peg-coat-rack',
    title: 'Peg Coat Rack with Hat Shelf',
    description: 'A 36" entry coat rack: a 1x6 back board with five 3/4" oak dowel pegs and a small shelf on top for hats and keys. Drill the peg holes at a slight upward angle so coats stay put. Screw it into two studs.',
    difficulty: 'Beginner', tags: ['home', 'entryway', 'wall'], fasten: 'glue-screws',
    objects: coatRack(),
  },
  {
    id: 'seed-three-tier-shoe-rack',
    title: 'Three-Tier Shoe Rack',
    description: 'A 30" shoe rack with three shelves cut from 1x12 pine. A back rail and a front kick keep it rigid. It fits about nine pairs of shoes and slides under a coat rack or by the garage door.',
    difficulty: 'Beginner', tags: ['home', 'entryway', 'storage'], fasten: 'glue-screws',
    objects: shoeRack(),
  },
  {
    id: 'seed-garage-shelving',
    title: '2x4 and Plywood Garage Shelves',
    description: 'A 4 ft wide, 2 ft deep, 6 ft tall shelving unit with four plywood shelves on 2x4 frames. Each shelf frame has a center support so it holds paint cans and storage bins without sagging.',
    difficulty: 'Beginner', tags: ['garage', 'storage', 'shop', '2x4', 'plywood'], fasten: 'screws',
    objects: garageShelves(),
  },
  {
    id: 'seed-crosscut-sled',
    title: 'Table Saw Crosscut Sled',
    description: 'A small crosscut sled with hardwood runners for your miter slots, a 1/2" plywood base, and 2x4 front and rear fences. Square the rear fence to the blade with the five-cut method before you trust it.',
    difficulty: 'Intermediate', tags: ['shop', 'jig', 'table saw'], fasten: 'glue-screws',
    objects: crosscutSled(),
  },
  {
    id: 'seed-kids-play-table',
    title: 'Kids Play Table',
    description: 'A 24" square table, 20" tall, for crafts and snacks. 2x2 legs, 1x3 aprons joined with pocket screws or glue and screws, and a 3/4" plywood top with rounded corners and edges for small hands.',
    difficulty: 'Beginner', tags: ['kids', 'table', 'home'], fasten: 'glue-screws',
    objects: kidsTable(),
  },
  {
    id: 'seed-plywood-nightstand',
    title: 'Open Plywood Nightstand',
    description: 'An 18" wide, 24" tall nightstand cut from part of one sheet of 3/4" plywood. Two open shelves hold books and a charger, and a 1/4" back keeps it square. Edge band the front edges for a finished look.',
    difficulty: 'Beginner', tags: ['bedroom', 'plywood', 'storage'], fasten: 'glue-screws',
    objects: nightstand(),
  },
  {
    id: 'seed-edge-grain-cutting-board',
    title: 'Two-Tone Cutting Board',
    description: 'An 18 by 12" edge-grain board glued up from eight 1 1/2" strips of walnut and cherry. Joint the edges, glue and clamp, then flatten, sand, and finish with food-safe mineral oil. A great gift project.',
    difficulty: 'Intermediate', tags: ['kitchen', 'gift', 'hardwood'], fasten: 'glue',
    objects: cuttingBoard(),
  },
  {
    id: 'seed-slatted-storage-crate',
    title: 'Slatted Storage Crate',
    description: 'An 18" crate with 1x4 slat sides, 2x2 corner posts, and a 1/2" plywood bottom. Stack a few for a shelf, or use one for blankets or toys. Leave the slat gaps so air can move.',
    difficulty: 'Beginner', tags: ['storage', 'home', 'crate'], fasten: 'glue-screws',
    objects: storageCrate(),
  },
  {
    id: 'seed-french-cleat-wall',
    title: 'French Cleat Tool Wall Starter',
    description: 'A 4 by 2 ft plywood panel with three wall cleats, plus two holders that hang on them: a screwdriver rack and a small parts bin. Bevel the cleats and holder backs at 45 degrees so they hook together.',
    difficulty: 'Intermediate', tags: ['shop', 'storage', 'wall', 'plywood'], fasten: 'glue-screws',
    objects: cleatWall(),
  },
  {
    id: 'seed-plywood-desk',
    title: 'Five-Piece Plywood Desk',
    description: 'A 48" desk, 30" tall, made from just five pieces of 3/4" plywood: two sides, a top, a modesty panel, and a front stretcher. It all comes from one sheet, and it is stiff enough for a monitor and a laptop.',
    difficulty: 'Beginner', tags: ['office', 'desk', 'plywood'], fasten: 'glue-screws',
    objects: plywoodDesk(),
  },
  {
    id: 'seed-harvest-table',
    title: '6 ft Harvest Table',
    description: 'A 6 ft farmhouse-style table with a 2x6 plank top, 4x4 legs, and 2x4 aprons. It seats six and goes together with screws and glue. Ease every edge and finish with an outdoor oil or polyurethane.',
    difficulty: 'Intermediate', tags: ['dining', 'table', 'outdoor', '4x4'], fasten: 'glue-screws',
    objects: harvestTable(),
  },
  {
    id: 'seed-tool-tote',
    title: 'Pine Tool Tote',
    description: 'An 18" tote with 1x6 ends, 1x4 sides, and a 1" oak dowel handle. Round the tops of the ends, drill the handle holes before assembly, and you have a carry box for hand tools or garden gear.',
    difficulty: 'Beginner', tags: ['shop', 'gift', 'storage'], fasten: 'glue-screws',
    objects: toolTote(),
  },
  {
    id: 'seed-entry-bench',
    title: 'Entryway Bench with Shoe Shelf',
    description: 'A 36" bench for putting on shoes, with a 2x12 seat, 1x12 ends, and a low shelf for boots. Front and back aprons under the seat keep it from racking. It stands just under 19" tall.',
    difficulty: 'Beginner', tags: ['home', 'entryway', 'bench', 'seating'], fasten: 'glue-screws',
    objects: entryBench(),
  },
  {
    id: 'seed-firewood-rack',
    title: '4 ft Firewood Rack',
    description: 'A 4 ft wide, 4 ft tall firewood rack built only from 2x4s. The base keeps logs off the ground, and the end frames hold the stack upright. Use pressure-treated or outdoor-rated lumber.',
    difficulty: 'Beginner', tags: ['outdoor', 'storage', '2x4'], fasten: 'screws',
    objects: firewoodRack(),
  },
  {
    id: 'seed-two-tier-plant-stand',
    title: 'Two-Tier Plant Stand',
    description: 'A 12" square plant stand with 2x2 legs, 1x3 aprons, and slatted tops on two levels. The top sits at about 25" for a big pot and the lower shelf holds a trailing plant or a watering can.',
    difficulty: 'Beginner', tags: ['home', 'garden', 'plants'], fasten: 'glue-screws',
    objects: plantStand(),
  },
  {
    id: 'seed-underbed-box',
    title: 'Rolling Under-Bed Box',
    description: 'A low 30 by 20" plywood box, 6" tall, that slides under most beds. Add four small casters to the bottom and a hand hole in one end. Good for shoes, wrapping paper, or out-of-season clothes.',
    difficulty: 'Beginner', tags: ['bedroom', 'storage', 'plywood'], fasten: 'glue-screws',
    objects: mobileBox(),
  },
];

/** Fixed timestamp for seed projects (Dec 15, 2026 UTC) so payloads are stable. */
export const SEED_EPOCH = Date.UTC(2026, 11, 15);

/** Butt joints for every pair of touching parts, the same relation the Join sheet makes. */
function seedJoints(planId: string, objects: FurnitureObject[], fasten: ButtFasten): Joint[] {
  const joints: Joint[] = [];
  for (let i = 0; i < objects.length; i++) {
    for (let k = i + 1; k < objects.length; k++) {
      const pair = pairContact(objects[i], objects[k]);
      if (!pair) continue;
      joints.push({
        id: 'seed_' + planId + '_j' + joints.length,
        type: 'butt',
        receiverId: pair.receiver.id,
        materId: pair.mater.id,
        face: pair.face,
        depth: 0,
        extended: 0,
        fasten,
      });
    }
  }
  return joints;
}

/** A seed plan as the FurnitureProject the editor and Community store. */
export function seedPlanProject(plan: SeedPlan): FurnitureProject {
  const objects: FurnitureObject[] = plan.objects.map((o, i) => ({
    ...o,
    id: 'seed_' + plan.id + '_' + i,
    material: { ...o.material },
    dimensions: { ...o.dimensions },
    position: { ...o.position },
    rotation: { ...o.rotation },
  }));
  const joints = seedJoints(plan.id, objects, plan.fasten);
  return {
    id: 'proj_' + plan.id,
    name: plan.title,
    createdAt: SEED_EPOCH,
    updatedAt: SEED_EPOCH,
    unit: 'in',
    objects,
    snapSettings: { enabled: true, faceSnap: true, gridSnap: true, gridSize: 0.5, floorCollision: true },
    showFloor: true,
    floorOpacity: 0.4,
    ...(joints.length ? { joints } : {}),
  };
}

/** The body POST /api/v1/community/plans expects for this plan. */
export function seedPlanPublishBody(plan: SeedPlan): { title: string; description: string; project: FurnitureProject } {
  return { title: plan.title, description: plan.description, project: seedPlanProject(plan) };
}

/** Optional: seed metadata a future curated row could use (featured flag, difficulty, tags). */
export function seedPlanMeta(plan: SeedPlan): Pick<CommunityPlanSummary, 'title' | 'description' | 'featured'> & { difficulty: SeedDifficulty; tags: string[] } {
  return { title: plan.title, description: plan.description, featured: true, difficulty: plan.difficulty, tags: [...plan.tags] };
}
