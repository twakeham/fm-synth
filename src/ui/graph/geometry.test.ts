import { describe, expect, it } from 'vitest';
import { nodeRegistry } from '@/nodes/registry';
import {
  estimateNodeSize,
  findFreePosition,
  rectContains,
  rectsOverlap,
  scrollIntoView,
  snapPosition,
} from './geometry';

describe('geometry', () => {
  it('snaps positions to the grid only when enabled', () => {
    expect(snapPosition({ x: 23, y: 41 }, true)).toEqual({ x: 16, y: 48 });
    expect(snapPosition({ x: 23, y: 41 }, false)).toEqual({ x: 23, y: 41 });
  });

  it('detects overlap with an optional margin', () => {
    const a = { x: 0, y: 0, width: 100, height: 100 };
    expect(rectsOverlap(a, { x: 99, y: 0, width: 10, height: 10 })).toBe(true);
    expect(rectsOverlap(a, { x: 110, y: 0, width: 10, height: 10 })).toBe(false);
    expect(rectsOverlap(a, { x: 110, y: 0, width: 10, height: 10 }, 16)).toBe(true);
  });

  it('keeps the desired position when it is free', () => {
    expect(findFreePosition({ x: 0, y: 0 }, { width: 100, height: 100 }, [])).toEqual({
      x: 0,
      y: 0,
    });
  });

  it('prefers free spots inside the bounds, falling back to any free spot', () => {
    const size = { width: 100, height: 100 };
    const blocker = { x: 0, y: 0, width: 100, height: 100 };
    const bounds = { x: -200, y: 0, width: 300, height: 100 };
    const inside = findFreePosition({ x: 0, y: 0 }, size, [blocker], {
      step: 32,
      margin: 0,
      bounds,
    });
    expect(rectContains(bounds, { ...inside, ...size })).toBe(true);

    const tiny = { x: 0, y: 0, width: 50, height: 50 };
    const outside = findFreePosition({ x: 0, y: 0 }, size, [blocker], {
      step: 32,
      margin: 0,
      bounds: tiny,
    });
    expect(rectsOverlap({ ...outside, ...size }, blocker)).toBe(false);
  });

  it('checks containment with a margin', () => {
    const container = { x: 0, y: 0, width: 100, height: 100 };
    expect(rectContains(container, { x: 10, y: 10, width: 80, height: 80 }, 10)).toBe(true);
    expect(rectContains(container, { x: 5, y: 10, width: 80, height: 80 }, 10)).toBe(false);
  });

  it('computes the minimal shift to scroll a rect into view', () => {
    const view = { x: 0, y: 0, width: 100, height: 100 };
    expect(scrollIntoView(view, { x: 10, y: 10, width: 20, height: 20 })).toEqual({ x: 0, y: 0 });
    expect(scrollIntoView(view, { x: 90, y: -5, width: 20, height: 20 })).toEqual({ x: -10, y: 5 });
    expect(scrollIntoView(view, { x: 90, y: 0, width: 20, height: 20 }, 5)).toEqual({
      x: -15,
      y: 5,
    });
    // Too tall to fit: align its top edge.
    expect(scrollIntoView(view, { x: 0, y: 50, width: 10, height: 300 })).toEqual({ x: 0, y: -50 });
  });

  it('finds the nearest non-overlapping position', () => {
    const obstacle = { x: 0, y: 0, width: 200, height: 200 };
    const size = { width: 200, height: 200 };
    const spot = findFreePosition({ x: 0, y: 0 }, size, [obstacle], { step: 32, margin: 16 });
    expect(rectsOverlap({ ...spot, ...size }, obstacle, 16)).toBe(false);
    // Nothing closer on the 32px lattice would fit.
    expect(Math.hypot(spot.x, spot.y)).toBeLessThanOrEqual(256);
  });

  it('estimates taller nodes for more rows', () => {
    const gain = estimateNodeSize(nodeRegistry.get('gain')!);
    const operator = estimateNodeSize(nodeRegistry.get('operator')!);
    expect(operator.height).toBeGreaterThan(gain.height);
    expect(estimateNodeSize(nodeRegistry.get('comment')!).width).toBe(220);
    const scope = estimateNodeSize(nodeRegistry.get('scope')!);
    expect(scope.width).toBe(280);
    expect(scope.height).toBeGreaterThan(estimateNodeSize(nodeRegistry.get('gain')!).height + 100);
  });
});
