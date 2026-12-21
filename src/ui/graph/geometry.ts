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
/** Allowance for a custom body (e.g. the scope display). */
const BODY_HEIGHT = 140;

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
    width: definition.width ?? NODE_WIDTH,
    height:
      HEADER_HEIGHT +
      section(portRows) +
      section(definition.params.length) +
      (definition.Body ? BODY_HEIGHT : 0),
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
 * box of `size` doesn't overlap any obstacle. Prefers spots fully inside
 * `bounds` (e.g. the visible area) when given; falls back to `desired`.
 */
export function findFreePosition(
  desired: XY,
  size: { width: number; height: number },
  obstacles: readonly Rect[],
  options: { step?: number; margin?: number; maxRings?: number; bounds?: Rect } = {},
): XY {
  const { step = GRID_SIZE * 2, margin = GRID_SIZE, maxRings = 25, bounds } = options;
  const fits = (p: XY) => !obstacles.some((o) => rectsOverlap({ ...p, ...size }, o, margin));
  const inside = (p: XY) =>
    !bounds ||
    (p.x >= bounds.x &&
      p.y >= bounds.y &&
      p.x + size.width <= bounds.x + bounds.width &&
      p.y + size.height <= bounds.y + bounds.height);
  const distance = (p: XY) => Math.hypot(p.x - desired.x, p.y - desired.y);

  const search = (accept: (p: XY) => boolean): XY | null => {
    for (let ring = 0; ring <= maxRings; ring++) {
      const candidates: XY[] = [];
      for (let i = -ring; i <= ring; i++) {
        for (let j = -ring; j <= ring; j++) {
          if (Math.max(Math.abs(i), Math.abs(j)) !== ring) continue;
          candidates.push({ x: desired.x + i * step, y: desired.y + j * step });
        }
      }
      candidates.sort((a, b) => distance(a) - distance(b));
      const found = candidates.find(accept);
      if (found) return found;
    }
    return null;
  };

  return search((p) => fits(p) && inside(p)) ?? search(fits) ?? desired;
}

/** True when `rect` lies fully inside `container`, shrunk by `margin` on every side. */
export function rectContains(container: Rect, rect: Rect, margin = 0): boolean {
  return (
    rect.x >= container.x + margin &&
    rect.y >= container.y + margin &&
    rect.x + rect.width <= container.x + container.width - margin &&
    rect.y + rect.height <= container.y + container.height - margin
  );
}

/**
 * Smallest (dx, dy) shift of `rect` that brings it inside `container` (minus
 * `margin`). When it can't fit on an axis, aligns its top/left edge instead.
 */
export function scrollIntoView(container: Rect, rect: Rect, margin = 0): XY {
  const axis = (start: number, size: number, cStart: number, cSize: number) => {
    const min = cStart + margin;
    const max = cStart + cSize - margin;
    if (size > max - min || start < min) return min - start;
    if (start + size > max) return max - (start + size);
    return 0;
  };
  return {
    x: axis(rect.x, rect.width, container.x, container.width),
    y: axis(rect.y, rect.height, container.y, container.height),
  };
}
