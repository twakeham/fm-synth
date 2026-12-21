import { clampNumber, fromNormalized, toNormalized } from '@/model/params';
import { ATTACK, DECAY, RELEASE, SUSTAIN } from './params';

/*
 * Geometry for the envelope node's ADSR graph. Each timed segment has its own
 * fixed-width slot, and its width within the slot follows the knob's
 * exponential mapping. That keeps 1 ms and 10 s both visible and draggable,
 * while the segment shapes still match the audio curves.
 */

export interface AdsrValues {
  attack: number;
  decay: number;
  sustain: number;
  release: number;
}

export type AdsrHandle = 'attack' | 'decay' | 'release';

export interface Point {
  x: number;
  y: number;
}

export interface AdsrLayout {
  start: Point;
  peak: Point;
  sustainStart: Point;
  sustainEnd: Point;
  end: Point;
}

export const GRAPH_WIDTH = 200;
export const GRAPH_HEIGHT = 84;
/** Inset so handles at the edges aren't clipped. */
export const GRAPH_PAD = 7;
const SUSTAIN_WIDTH = 28;
const MIN_SEGMENT = 3;
const PLOT_HEIGHT = GRAPH_HEIGHT - 2 * GRAPH_PAD;
/** Width a segment can grow by across its param's full range. */
export const SEGMENT_SPAN = (GRAPH_WIDTH - 2 * GRAPH_PAD - SUSTAIN_WIDTH) / 3 - MIN_SEGMENT;
/** Pointer movement multiplier while Shift is held. */
export const FINE_FACTOR = 0.1;

const segment = (spec: typeof ATTACK, value: number) =>
  MIN_SEGMENT + toNormalized(spec, value) * SEGMENT_SPAN;
const levelY = (level: number) => GRAPH_PAD + (1 - level) * PLOT_HEIGHT;

export function layoutAdsr(v: AdsrValues): AdsrLayout {
  const sustain = clampNumber(SUSTAIN, v.sustain);
  const start = { x: GRAPH_PAD, y: levelY(0) };
  const peak = { x: start.x + segment(ATTACK, v.attack), y: levelY(1) };
  const sustainStart = { x: peak.x + segment(DECAY, v.decay), y: levelY(sustain) };
  const sustainEnd = { x: sustainStart.x + SUSTAIN_WIDTH, y: sustainStart.y };
  const end = { x: sustainEnd.x + segment(RELEASE, v.release), y: levelY(0) };
  return { start, peak, sustainStart, sustainEnd, end };
}

const STEPS = 24;
// Matches EnvelopeCore: attack approaches 1.2 and reaches 1 at the attack
// time; decay and release fall 60 dB over theirs.
const ATTACK_TARGET = 1.2;
const attackShape = (u: number) => ATTACK_TARGET * (1 - Math.pow(6, -u));
const fallShape = (u: number) => (Math.pow(1000, -u) - 0.001) / 0.999;

/** SVG path of the envelope outline, with segment shapes for the given curve. */
export function adsrPath(layout: AdsrLayout, curve: 'exponential' | 'linear'): string {
  const { start, peak, sustainStart, sustainEnd, end } = layout;
  const parts = [`M ${fmt(start.x)} ${fmt(start.y)}`];
  const segmentTo = (from: Point, to: Point, shape: (u: number) => number) => {
    if (curve === 'linear') {
      parts.push(`L ${fmt(to.x)} ${fmt(to.y)}`);
      return;
    }
    for (let i = 1; i <= STEPS; i++) {
      const u = i / STEPS;
      parts.push(
        `L ${fmt(from.x + (to.x - from.x) * u)} ${fmt(from.y + (to.y - from.y) * shape(u))}`,
      );
    }
  };
  segmentTo(start, peak, attackShape);
  segmentTo(peak, sustainStart, (u) => 1 - fallShape(u));
  parts.push(`L ${fmt(sustainEnd.x)} ${fmt(sustainEnd.y)}`);
  segmentTo(sustainEnd, end, (u) => 1 - fallShape(u));
  return parts.join(' ');
}

const fmt = (n: number) => n.toFixed(2);

export function handlePosition(layout: AdsrLayout, handle: AdsrHandle): Point {
  return handle === 'attack' ? layout.peak : handle === 'decay' ? layout.sustainStart : layout.end;
}

/**
 * New param values after moving `handle` by (dx, dy) graph units from the
 * values `from`. Horizontal movement changes the segment's time; the decay
 * handle's vertical movement changes sustain.
 */
export function dragAdsrHandle(
  handle: AdsrHandle,
  from: AdsrValues,
  dx: number,
  dy: number,
  fine = false,
): Partial<AdsrValues> {
  const scale = fine ? FINE_FACTOR : 1;
  const time = (spec: typeof ATTACK, value: number) =>
    fromNormalized(spec, toNormalized(spec, value) + (dx * scale) / SEGMENT_SPAN);
  switch (handle) {
    case 'attack':
      return { attack: time(ATTACK, from.attack) };
    case 'release':
      return { release: time(RELEASE, from.release) };
    case 'decay':
      return {
        decay: time(DECAY, from.decay),
        sustain: clampNumber(SUSTAIN, from.sustain - (dy * scale) / PLOT_HEIGHT),
      };
  }
}

/** Default values for the params a handle controls (double-click reset). */
export function handleDefaults(handle: AdsrHandle): Partial<AdsrValues> {
  return handle === 'decay'
    ? { decay: DECAY.default, sustain: SUSTAIN.default }
    : { [handle]: (handle === 'attack' ? ATTACK : RELEASE).default };
}
