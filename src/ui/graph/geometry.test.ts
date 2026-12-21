import { describe, expect, it } from 'vitest';
import { nodeRegistry } from '@/nodes/registry';
import { estimateNodeSize, findFreePosition, rectsOverlap, snapPosition } from './geometry';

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
  });
});
