import type { XY } from '@/model/types';
import type { NodeDefinition } from '@/nodes/types';
import { GRID_SIZE } from '@/state/uiStore';

export interface Rect extends XY {
  width: number;
  height: number;
}

export const NODE_WIDTH = 200;
const COMMENT_SIZE = { width: 220, height: 110 };
const HEADER_HEIGHT = 34;
const ROW_HEIGHT = 24;
const SECTION_PADDING = 9;

export function snapPosition(position: XY, enabled: boolean, grid = GRID_SIZE): XY {
  if (!enabled) return position;
  return {
    x: Math.round(position.x / grid) * grid,
    y: Math.round(position.y / grid) * grid,
  };
}

/** Approximate rendered size of a node before React Flow has measured it. */
export function estimateNodeSize(definition: NodeDefinition): { width: number; height: number } {
  if (definition.view === 'comment') return COMMENT_SIZE;
  const portRows = Math.max(definition.inputs.length, definition.outputs.length);
  const section = (rows: number) => (rows > 0 ? rows * ROW_HEIGHT + SECTION_PADDING : 0);
  return {
    width: NODE_WIDTH,
    height: HEADER_HEIGHT + section(portRows) + section(definition.params.length),
  };
}

export function rectsOverlap(a: Rect, b: Rect, margin = 0): boolean {
  return (
    a.x < b.x + b.width + margin &&
    b.x < a.x + a.width + margin &&
    a.y < b.y + b.height + margin &&
    b.y < a.y + a.height + margin
  );
}

/**
 * Nearest position to `desired` (searching outward in square rings) where a
 * box of `size` doesn't overlap any obstacle. Falls back to `desired`.
 */
export function findFreePosition(
  desired: XY,
  size: { width: number; height: number },
  obstacles: readonly Rect[],
  options: { step?: number; margin?: number; maxRings?: number } = {},
): XY {
  const { step = GRID_SIZE * 2, margin = GRID_SIZE, maxRings = 25 } = options;
  const fits = (p: XY) => !obstacles.some((o) => rectsOverlap({ ...p, ...size }, o, margin));
  const distance = (p: XY) => Math.hypot(p.x - desired.x, p.y - desired.y);

  for (let ring = 0; ring <= maxRings; ring++) {
    const candidates: XY[] = [];
    for (let i = -ring; i <= ring; i++) {
      for (let j = -ring; j <= ring; j++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== ring) continue;
        candidates.push({ x: desired.x + i * step, y: desired.y + j * step });
      }
    }
    candidates.sort((a, b) => distance(a) - distance(b));
    const free = candidates.find(fits);
    if (free) return free;
  }
  return desired;
}
