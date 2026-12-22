import type { SheetLayout, SheetRect } from './stock';

/** One straight, edge-to-edge saw cut: on `piece`, at `at` inches from its left (crosscut) or top (rip) edge. */
export interface SawCut {
  /** 'rip' runs along the 8' side; 'crosscut' runs across it. */
  kind: 'rip' | 'crosscut';
  at: number;
  /** The piece on the saw when the cut is made. */
  piece: SheetRect;
}

const EPS = 1e-4;

/**
 * The order to cut a sheet: every step is one cut all the way across the piece
 * in hand (rips first where either works). Returns null when a layout can't be
 * made that way, which the nester never produces.
 */
export function cutSequence(layout: Pick<SheetLayout, 'panels'>, kerf: number, sheet = { length: 96, width: 48 }): SawCut[] | null {
  const cuts: SawCut[] = [];
  const solve = (r: SheetRect, panels: SheetRect[]): boolean => {
    if (!panels.length) return true;
    const p0 = panels[0];
    if (panels.length === 1 && Math.abs(p0.x - r.x) < EPS && Math.abs(p0.y - r.y) < EPS && Math.abs(p0.w - r.w) < EPS && Math.abs(p0.h - r.h) < EPS) return true;
    for (const axis of ['y', 'x'] as const) {
      const size = axis === 'x' ? 'w' : 'h';
      const lo = r[axis], hi = r[axis] + r[size];
      const marks = panels
        .flatMap((p) => [p[axis] + p[size], p[axis] - kerf])
        .filter((c) => c > lo + EPS && c < hi - EPS)
        .sort((a, b) => a - b);
      for (const c of marks) {
        const before = panels.filter((p) => p[axis] + p[size] <= c + EPS);
        const after = panels.filter((p) => p[axis] >= c + kerf - EPS);
        if (before.length + after.length !== panels.length) continue;
        cuts.push({ kind: axis === 'y' ? 'rip' : 'crosscut', at: c - lo, piece: r });
        const rest = Math.max(0, hi - c - kerf);
        return solve({ ...r, [size]: c - lo }, before) && solve({ ...r, [axis]: c + kerf, [size]: rest }, after);
      }
    }
    return false;
  };
  return solve({ x: 0, y: 0, w: sheet.length, h: sheet.width }, layout.panels) ? cuts : null;
}

/** 'Rip the 96" × 48" piece at 23 5/8"'. */
export function cutText(c: SawCut, fmt: (inches: number) => string): string {
  return `${c.kind === 'rip' ? 'Rip' : 'Crosscut'} the ${fmt(c.piece.w)} × ${fmt(c.piece.h)} piece at ${fmt(c.at)}`;
}
