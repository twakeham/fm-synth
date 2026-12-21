import { describe, expect, it } from 'vitest';
import { EnvelopeCore, IDLE_LEVEL, type EnvelopeParams } from './envelopeCore';

const SR = 1000; // 1 sample = 1 ms

function makeCore(params: Partial<EnvelopeParams> = {}, setup?: (core: EnvelopeCore) => void) {
  const core = new EnvelopeCore(SR);
  core.velocitySens = 0;
  setup?.(core);
  core.prepare({ attack: 0.1, decay: 0.2, sustain: 0.5, release: 0.3, ...params });
  return core;
}

/** Steps `n` samples with constant inputs; returns the outputs. */
function run(core: EnvelopeCore, n: number, gate: number, retrigger = 0, velocity = 1) {
  return Array.from({ length: n }, () => core.step(gate, retrigger, velocity));
}

const maxJump = (values: number[]) =>
  values.slice(1).reduce((max, v, i) => Math.max(max, Math.abs(v - values[i]!)), 0);

describe('EnvelopeCore', () => {
  it('is idle and silent until the gate opens', () => {
    const core = makeCore();
    expect(run(core, 10, 0).every((v) => v === 0)).toBe(true);
    expect(core.isIdle).toBe(true);
  });

  it.each(['exponential', 'linear'] as const)(
    '%s attack reaches full level in the attack time, then decays to sustain',
    (curve) => {
      const core = makeCore({}, (c) => (c.curve = curve));
      const attack = run(core, 100, 1);
      expect(attack[98]!).toBeLessThan(1);
      expect(attack[99]!).toBeCloseTo(1, 6);
      expect(core.stage).toBe('decay');
      run(core, 200, 1);
      expect(core.output).toBeCloseTo(0.5, 2);
      run(core, 100, 1);
      expect(core.stage).toBe('sustain');
      expect(core.output).toBe(0.5);
    },
  );

  it('exponential attack is concave (rises fastest at the start)', () => {
    const attack = run(makeCore(), 100, 1);
    expect(attack[49]!).toBeGreaterThan(0.6);
  });

  it('linear attack rises at a constant rate', () => {
    const attack = run(
      makeCore({}, (c) => (c.curve = 'linear')),
      100,
      1,
    );
    expect(attack[49]!).toBeCloseTo(0.5, 6);
  });

  it('exponential release falls 60 dB in the release time, then goes idle', () => {
    const core = makeCore();
    run(core, 1000, 1);
    const release = run(core, 300, 0);
    expect(release[299]! / 0.5).toBeCloseTo(0.001, 4);
    expect(core.stage).toBe('release');
    run(core, 200, 0);
    expect(core.isIdle).toBe(true);
    expect(core.output).toBe(0);
  });

  it('linear release reaches zero in the release time', () => {
    const core = makeCore({}, (c) => (c.curve = 'linear'));
    run(core, 1000, 1);
    const release = run(core, 300, 0);
    expect(release[149]!).toBeCloseTo(0.25, 6);
    expect(release[299]!).toBeLessThanOrEqual(IDLE_LEVEL);
    expect(core.isIdle).toBe(true);
  });

  it('releasing mid-attack continues from the current level', () => {
    const core = makeCore();
    const values = [...run(core, 30, 1), ...run(core, 50, 0)];
    expect(maxJump(values)).toBeLessThan(0.05);
    expect(core.stage).toBe('release');
  });

  it('a new note during release restarts the attack from the current level', () => {
    const core = makeCore({ sustain: 1 });
    run(core, 1000, 1);
    const values = [...run(core, 50, 0), ...run(core, 100, 1)];
    expect(maxJump(values)).toBeLessThan(0.05);
    expect(values[values.length - 1]).toBeCloseTo(1, 6);
  });

  it('retrigger restarts the attack while the gate stays high', () => {
    const core = makeCore();
    run(core, 1000, 1);
    expect(core.stage).toBe('sustain');
    run(core, 1, 1, 1);
    expect(core.stage).toBe('attack');
    run(core, 99, 1, 1);
    expect(core.stage).toBe('decay');
    // Holding retrigger high doesn't retrigger again; only a new rising edge does.
    run(core, 1000, 1, 1);
    expect(core.stage).toBe('sustain');
    run(core, 1, 1, 0);
    run(core, 1, 1, 1);
    expect(core.stage).toBe('attack');
  });

  it('ignores retrigger while the gate is closed', () => {
    const core = makeCore();
    run(core, 10, 0, 1);
    run(core, 1, 0, 0);
    run(core, 1, 0, 1);
    expect(core.isIdle).toBe(true);
  });

  it.each([
    [1, 0.5, 0.5],
    [0, 0.5, 1],
    [0.5, 0, 0.5],
    [1, 1, 1],
  ])('velocity sens %s with velocity %s peaks at %s', (sens, velocity, expected) => {
    const core = makeCore({ sustain: 1 }, (c) => (c.velocitySens = sens));
    const values = run(core, 200, 1, 0, velocity);
    expect(Math.max(...values)).toBeCloseTo(expected, 6);
  });

  it.each(['exponential', 'linear'] as const)(
    '%s: a softer note over a louder tail decays smoothly instead of jumping',
    (curve) => {
      const core = makeCore({ sustain: 1 }, (c) => {
        c.velocitySens = 1;
        c.curve = curve;
      });
      run(core, 200, 1, 0, 1);
      const values = [...run(core, 10, 0, 0, 0.3), ...run(core, 600, 1, 0, 0.3)];
      expect(maxJump(values)).toBeLessThan(0.05);
      expect(values[values.length - 1]).toBeCloseTo(0.3, 3);
      expect(core.stage).toBe('sustain');
    },
  );

  it('treats zero times as a short minimum', () => {
    const core = makeCore({ attack: 0, decay: 0, release: 0 });
    run(core, 5, 1);
    expect(core.output).toBeCloseTo(0.5, 3);
    run(core, 5, 0);
    expect(core.isIdle).toBe(true);
  });
});
