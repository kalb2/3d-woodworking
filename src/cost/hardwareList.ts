import type { FurnitureObject, FurnitureProject, Joint } from '../types/furniture';
import { hardwareCount, pairContact, type HardwareItem } from '../joinery/joints';
import { planParts, solidPoints } from '../plans/geometry';
import { projectHardware } from '../utils/exportUtils';

export interface ShoppingItem extends HardwareItem {
  /** Why the app added it, when it isn't hardware the project states. */
  note?: string;
}

/** Screws per place two parts touch, when a project has no joinery set. */
export const SCREWS_PER_CONTACT = 2;
/** Glued joints one 16 oz bottle covers. */
const JOINTS_PER_BOTTLE = 60;

export const LONG_SCREW = 'Wood screws #8 x 2 1/2"';
export const SHORT_SCREW = 'Wood screws #8 x 1 1/4"';
export const WOOD_GLUE = 'Wood glue';
export const EDGE_BANDING = 'Edge banding 3/4" birch';

const thinnest = (o: FurnitureObject) => Math.min(o.dimensions.length, o.dimensions.width, o.dimensions.height);
/** Long screws through 2× stock, short ones when either part is thinner. */
export const screwFor = (a: FurnitureObject, b: FurnitureObject) => (Math.min(thinnest(a), thinnest(b)) >= 1.25 ? LONG_SCREW : SHORT_SCREW);

export interface ScrewJoin { a: FurnitureObject; b: FurnitureObject; screw: string; count: number }

/**
 * A project with no joinery (a hand-built or quick-start frame) still has to be
 * screwed together: two screws wherever two wood parts touch. An estimate, and
 * labeled as one. Nothing is guessed once the project has any joint.
 */
export function suggestedScrewJoins(project: Pick<FurnitureProject, 'objects' | 'joints'>): ScrewJoin[] {
  if (project.joints?.length) return [];
  const parts = planParts(project).filter((o) => o.material?.species !== 'metal_accent');
  if (parts.length < 2 || parts.length > 150) return [];
  const out: ScrewJoin[] = [];
  for (let i = 0; i < parts.length; i++) {
    for (let k = i + 1; k < parts.length; k++) {
      const a = parts[i], b = parts[k];
      if (pairContact(a, b)) out.push({ a, b, screw: screwFor(a, b), count: SCREWS_PER_CONTACT });
    }
  }
  return out;
}

/** Screws in butt joints set to be screwed (pocket screws and dowels are counted with the joints). */
export function buttScrewJoins(project: Pick<FurnitureProject, 'objects' | 'joints'>): Array<ScrewJoin & { joint: Joint }> {
  const byId = new Map(project.objects.map((o) => [o.id, o]));
  return (project.joints ?? []).flatMap((joint) => {
    const a = byId.get(joint.receiverId), b = byId.get(joint.materId);
    if (!a || !b || joint.type !== 'butt' || (joint.fasten !== 'screws' && joint.fasten !== 'glue-screws')) return [];
    return [{ joint, a, b, screw: screwFor(a, b), count: hardwareCount(joint, a, b) || SCREWS_PER_CONTACT }];
  });
}

/** Feet of exposed plywood edge: the front of case panels and shelves, all round doors and drawer fronts. */
function bandingFeet(parts: FurnitureObject[]): number {
  let inches = 0;
  for (const o of parts) {
    if (o.material?.species !== 'plywood' || thinnest(o) < 0.7) continue;
    const pts = solidPoints(o);
    const ext = (k: 'x' | 'y' | 'z') => Math.max(...pts.map((p) => p[k])) - Math.min(...pts.map((p) => p[k]));
    const x = ext('x'), y = ext('y'), z = ext('z');
    if (/door|drawer\s*front/i.test(o.name)) inches += 2 * (x + y);
    // Fronts, backs, aprons and drawer boxes stand face-on: no front edge to band.
    else if (z <= Math.min(x, y)) continue;
    else inches += x <= y ? y : x;
  }
  // 10% for trimming the ends.
  return Math.ceil((inches * 1.1) / 12);
}

/** Everything for the hardware aisle: fittings and joint hardware, plus screws, glue and edge banding. */
export function shoppingHardware(project: Pick<FurnitureProject, 'objects' | 'joints'>): ShoppingItem[] {
  const tally = new Map<string, ShoppingItem>();
  const add = (name: string, quantity: number, note?: string) => {
    if (!(quantity > 0)) return;
    const cur = tally.get(name);
    if (cur) cur.quantity += quantity;
    else tally.set(name, note ? { name, quantity, note } : { name, quantity });
  };
  for (const h of projectHardware(project)) add(h.name, h.quantity);
  for (const j of buttScrewJoins(project)) add(j.screw, j.count);
  const suggested = suggestedScrewJoins(project);
  for (const j of suggested) add(j.screw, j.count, 'Suggested: no joinery set');

  const parts = planParts(project);
  const glued = (project.joints ?? []).filter((j) => j.type === 'dado' || j.type === 'rabbet' || j.type === 'dowel' || (j.type === 'butt' && (j.fasten ?? 'glue') !== 'screws' && j.fasten !== 'none')).length;
  // Outdoor post-and-board builds (a raised bed) are screwed, not glued.
  const outdoor = parts.some((o) => /\bposts?\b/i.test(o.name));
  const glueUses = glued || (outdoor ? 0 : suggested.length);
  add(WOOD_GLUE, Math.ceil(glueUses / JOINTS_PER_BOTTLE), 'One 16 oz bottle per 60 joints');
  // A loose panel or two isn't furniture yet: no edging suggested.
  if (parts.length >= 3) add(EDGE_BANDING, bandingFeet(parts), 'For exposed plywood edges');
  return [...tally.values()].sort((a, b) => a.name.localeCompare(b.name));
}
