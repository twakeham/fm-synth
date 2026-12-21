import { describe, expect, it } from 'vitest';
import {
  FINE_FACTOR,
  GRAPH_HEIGHT,
  GRAPH_PAD,
  GRAPH_WIDTH,
  SEGMENT_SPAN,
  adsrPath,
  dragAdsrHandle,
  handleDefaults,
  handlePosition,
  layoutAdsr,
  type AdsrValues,
} from './graph';
import { ATTACK, DECAY, RELEASE, SUSTAIN } from './params';

const DEFAULTS: AdsrValues = { attack: 0.01, decay: 0.2, sustain: 0.7, release: 0.5 };
const MAXED: AdsrValues = {
  attack: ATTACK.max,
  decay: DECAY.max,
  sustain: 1,
  release: RELEASE.max,
};

describe('ADSR graph layout', () => {
  it('places the points left to right, inside the graph, at the right levels', () => {
    const l = layoutAdsr(DEFAULTS);
    const xs = [l.start, l.peak, l.sustainStart, l.sustainEnd, l.end].map((p) => p.x);
    expect([...xs].sort((a, b) => a - b)).toEqual(xs);
    expect(l.start.y).toBe(GRAPH_HEIGHT - GRAPH_PAD);
    expect(l.peak.y).toBe(GRAPH_PAD);
    expect(l.sustainStart.y).toBeCloseTo(GRAPH_PAD + 0.3 * (GRAPH_HEIGHT - 2 * GRAPH_PAD));
    expect(l.end.y).toBe(l.start.y);
  });

  it('fits within the width with every time at its maximum', () => {
    expect(layoutAdsr(MAXED).end.x).toBeCloseTo(GRAPH_WIDTH - GRAPH_PAD, 6);
  });

  it('keeps minimum times visible as short segments', () => {
    const l = layoutAdsr({ attack: 0, decay: 0, sustain: 0.5, release: 0 });
    expect(l.peak.x).toBeGreaterThan(l.start.x);
    expect(l.end.x).toBeGreaterThan(l.sustainEnd.x);
  });

  it('places handles at the peak, sustain start and end', () => {
    const l = layoutAdsr(DEFAULTS);
    expect(handlePosition(l, 'attack')).toBe(l.peak);
    expect(handlePosition(l, 'decay')).toBe(l.sustainStart);
    expect(handlePosition(l, 'release')).toBe(l.end);
  });

  it('draws straight segments for the linear curve and sampled curves for exp', () => {
    const l = layoutAdsr(DEFAULTS);
    const linear = adsrPath(l, 'linear');
    expect(linear.match(/L/g)).toHaveLength(4);
    expect(linear.endsWith(`L ${l.end.x.toFixed(2)} ${l.end.y.toFixed(2)}`)).toBe(true);
    const exp = adsrPath(l, 'exponential');
    expect(exp.match(/L/g)!.length).toBeGreaterThan(40);
    expect(exp.endsWith(`L ${l.end.x.toFixed(2)} ${l.end.y.toFixed(2)}`)).toBe(true);
  });
});

describe('dragging ADSR handles', () => {
  it('moves the handle with the pointer', () => {
    for (const handle of ['attack', 'decay', 'release'] as const) {
      const next = { ...DEFAULTS, ...dragAdsrHandle(handle, DEFAULTS, 10, 0) };
      const before = handlePosition(layoutAdsr(DEFAULTS), handle);
      expect(handlePosition(layoutAdsr(next), handle).x).toBeCloseTo(before.x + 10, 6);
    }
  });

  it('the decay handle sets sustain from vertical movement', () => {
    const dy = (GRAPH_HEIGHT - 2 * GRAPH_PAD) * 0.2;
    const next = dragAdsrHandle('decay', DEFAULTS, 0, dy);
    expect(next.decay).toBeCloseTo(DEFAULTS.decay, 9);
    expect(next.sustain).toBeCloseTo(0.5, 9);
  });

  it('only changes the params its handle controls', () => {
    expect(Object.keys(dragAdsrHandle('attack', DEFAULTS, 5, 5))).toEqual(['attack']);
    expect(Object.keys(dragAdsrHandle('release', DEFAULTS, 5, 5))).toEqual(['release']);
  });

  it('clamps to the param ranges', () => {
    expect(dragAdsrHandle('attack', DEFAULTS, SEGMENT_SPAN * 2, 0).attack).toBe(ATTACK.max);
    expect(dragAdsrHandle('release', DEFAULTS, -SEGMENT_SPAN * 2, 0).release).toBe(RELEASE.min);
    expect(dragAdsrHandle('decay', DEFAULTS, 0, -GRAPH_HEIGHT).sustain).toBe(SUSTAIN.max);
    expect(dragAdsrHandle('decay', DEFAULTS, 0, GRAPH_HEIGHT).sustain).toBe(SUSTAIN.min);
  });

  it('Shift scales the movement down for fine control', () => {
    const fine = dragAdsrHandle('decay', DEFAULTS, 10, 10, true);
    const coarse = dragAdsrHandle('decay', DEFAULTS, 10 * FINE_FACTOR, 10 * FINE_FACTOR);
    expect(fine.decay).toBeCloseTo(coarse.decay!, 9);
    expect(fine.sustain).toBeCloseTo(coarse.sustain!, 9);
  });

  it('double-click defaults cover each handle’s params', () => {
    expect(handleDefaults('attack')).toEqual({ attack: ATTACK.default });
    expect(handleDefaults('decay')).toEqual({ decay: DECAY.default, sustain: SUSTAIN.default });
    expect(handleDefaults('release')).toEqual({ release: RELEASE.default });
  });
});
