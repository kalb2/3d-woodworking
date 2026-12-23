import type { FurnitureObject, FurnitureProject } from '../types/furniture';
import { partRole, type Role, type Step } from './assembly';
import { isoParts, pieceBox, planParts, type P2, type V3 } from './geometry';
import { placeBalloons } from './layout';

export interface DiagramFace { pts: P2[]; shade: number; isNew: boolean; partId: string }

/** One step drawn exploded, fitted into a box (y down), ready for SVG or the PDF. */
export interface StepDiagram {
  width: number;
  height: number;
  /** Back to front: parts already built (in place) and this step's parts (pulled out). */
  faces: DiagramFace[];
  /** From a pulled-out part to where it goes. */
  arrows: Array<{ partId: string; from: P2; to: P2 }>;
  /** Part numbers, clear of each other. */
  balloons: Array<{ n: number; at: P2; ball: P2 }>;
}

type Box = ReturnType<typeof pieceBox>;

/** The assembly axis a part comes in along, as a world offset. */
export function explodeVector(o: FurnitureObject, role: Role, piece: Box): V3 {
  const own = pieceBox([o]);
  const center = (b: Box, k: 'x' | 'y' | 'z') => (b.min[k] + b.max[k]) / 2;
  const d = { x: center(own, 'x') - center(piece, 'x'), y: center(own, 'y') - center(piece, 'y'), z: center(own, 'z') - center(piece, 'z') };
  const size = Math.max(piece.size.w, piece.size.h, piece.size.d, 1);
  const far = Math.max(6, size * 0.3);
  const along = (k: 'x' | 'y' | 'z', sign: number, dist = far): V3 => ({ x: 0, y: 0, z: 0, [k]: (sign < 0 ? -1 : 1) * dist });
  const front = Math.max(far, piece.size.d * 1.2);
  switch (role) {
    case 'side': case 'leg': case 'apron': {
      // Outward, on whichever of left/right or front/back it sits furthest toward.
      const nx = Math.abs(d.x) / Math.max(piece.size.w, 1), nz = Math.abs(d.z) / Math.max(piece.size.d, 1);
      if (Math.max(nx, nz) < 0.05) return along('y', 1);
      return nx >= nz ? along('x', d.x) : along('z', d.z);
    }
    case 'top': return along('y', 1);
    case 'bottom': case 'kick': return along('y', -1);
    case 'back': return along('z', -1);
    case 'shelf': case 'divider': case 'drawer': case 'drawer-front': case 'door': case 'face-frame': return along('z', 1, front);
    default: return along('y', 1);
  }
}

const centroid = (pts: P2[]): P2 => [pts.reduce((n, p) => n + p[0], 0) / pts.length, pts.reduce((n, p) => n + p[1], 0) / pts.length];

/**
 * The exploded view for `steps[index]`: everything built in earlier steps sits
 * in place, this step's parts are pulled off along their assembly axis with an
 * arrow back to where they go. A step with no parts of its own (hardware) shows
 * the finished piece.
 */
export function stepDiagram(project: FurnitureProject, steps: Step[], index: number, box = { width: 360, height: 280 }): StepDiagram {
  const all = planParts(project);
  const byId = new Map(all.map((o) => [o.id, o]));
  const step = steps[index];
  const empty: StepDiagram = { ...box, faces: [], arrows: [], balloons: [] };
  if (!step) return empty;
  const fresh = step.parts.map((p) => byId.get(p.id)).filter((o): o is FurnitureObject => !!o);
  const built = fresh.length
    ? steps.slice(0, index).flatMap((s) => s.parts).map((p) => byId.get(p.id)).filter((o): o is FurnitureObject => !!o)
    : all;
  const shown = [...built, ...fresh];
  if (!shown.length) return empty;
  const piece = pieceBox(all);
  const framed = all.some((o) => partRole(o, piece) === 'leg');
  // Same reading as the step order: on a leg frame, 'rails' are aprons, not a face frame.
  const roleOf = (o: FurnitureObject): Role => {
    const role = partRole(o, piece);
    return framed && role === 'face-frame' && !/face\s*frame|stile/i.test(o.name) ? 'apron' : role;
  };
  const offsets = new Map(fresh.map((o) => [o.id, explodeVector(o, roleOf(o), piece)]));
  const iso = isoParts(shown, offsets);
  const home = new Map(isoParts(fresh).map((p) => [p.id, centroid(p.faces.flatMap((f) => f.pts))]));

  const pts = [...iso.flatMap((p) => p.faces.flatMap((f) => f.pts)), ...home.values()];
  const minX = Math.min(...pts.map((p) => p[0])), maxX = Math.max(...pts.map((p) => p[0]));
  const minY = Math.min(...pts.map((p) => p[1])), maxY = Math.max(...pts.map((p) => p[1]));
  const pad = 24;
  const s = Math.min((box.width - 2 * pad) / Math.max(maxX - minX, 1e-6), (box.height - 2 * pad) / Math.max(maxY - minY, 1e-6));
  const ox = (box.width - (maxX - minX) * s) / 2, oy = (box.height + (maxY - minY) * s) / 2;
  const map = (p: P2): P2 => [ox + (p[0] - minX) * s, oy - (p[1] - minY) * s];

  const newIds = new Set(fresh.map((o) => o.id));
  const faces = iso.flatMap((p) => p.faces.map((f) => ({ pts: f.pts.map(map), shade: f.shade, isNew: newIds.has(p.id), partId: p.id })));
  const at = new Map(iso.filter((p) => newIds.has(p.id)).map((p) => [p.id, map(centroid(p.faces.flatMap((f) => f.pts)))]));
  const arrows = fresh.flatMap((o) => {
    const from = at.get(o.id), to = home.get(o.id);
    return from && to ? [{ partId: o.id, from, to: map(to) }] : [];
  });
  const count = new Map<number, number>();
  for (const p of step.parts) if (p.no !== undefined) count.set(p.no, (count.get(p.no) ?? 0) + 1);
  const seen = new Set<number>();
  const anchors = step.parts.flatMap((p) => {
    const point = at.get(p.id);
    if (p.no === undefined || !point || (seen.has(p.no) && (count.get(p.no) ?? 1) > 2)) return [];
    seen.add(p.no);
    return [{ n: p.no, at: point }];
  });
  const balloons = placeBalloons(anchors, [box.width / 2, box.height / 2], { x: 0, y: 0, w: box.width, h: box.height }, 10, 30);
  return { ...box, faces, arrows, balloons };
}
