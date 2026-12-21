import { describe, expect, it } from 'vitest';
import type { NoteEvent } from '@/input/notes';
import { ArpProcessor } from './processor';

const on = (note: number, velocity = 0.8): NoteEvent => ({
  kind: 'noteOn',
  note,
  velocity,
  source: 'test',
});
const off = (note: number): NoteEvent => ({ kind: 'noteOff', note, source: 'test' });

/** 120 bpm 1/16 = 0.125 s steps; 50% gate = 0.0625 s notes. */
const BASE = { mode: 'up', bpm: 120, division: '1/16', octaves: 1, gate: 50, latch: false };
const STEP = 0.125;

const ons = (events: NoteEvent[]) =>
  events.flatMap((e) => (e.kind === 'noteOn' ? [[e.note, e.time]] : []));
const offs = (events: NoteEvent[]) =>
  events.flatMap((e) => (e.kind === 'noteOff' ? [[e.note, e.time]] : []));

describe('ArpProcessor', () => {
  it('starts on the first key, at the time it was pressed, and passes nothing through', () => {
    const arp = new ArpProcessor(BASE);
    expect(arp.process(on(60), 1)).toEqual([]);
    expect(ons(arp.tick(1, 1.01))).toEqual([[60, 1]]);
  });

  it('schedules steps with exact times and gate lengths up to the horizon', () => {
    const arp = new ArpProcessor(BASE);
    arp.process(on(60), 0);
    arp.process(on(64), 0);
    arp.process(on(67), 0);
    const events = arp.tick(0, 0.4);
    expect(ons(events)).toEqual([
      [60, 0],
      [64, STEP],
      [67, 2 * STEP],
      [60, 3 * STEP],
    ]);
    expect(offs(events)).toEqual([
      [60, STEP / 2],
      [64, STEP * 1.5],
      [67, STEP * 2.5],
      [60, STEP * 3.5],
    ]);
    // Nothing is scheduled twice; the next tick continues where it stopped.
    expect(arp.tick(0.3, 0.4)).toEqual([]);
    expect(ons(arp.tick(0.45, 0.55))).toEqual([[64, 4 * STEP]]);
  });

  it('plays each held note with its own velocity', () => {
    const arp = new ArpProcessor(BASE);
    arp.process(on(60, 0.3), 0);
    arp.process(on(64, 0.9), 0);
    const velocities = arp.tick(0, 0.2).flatMap((e) => (e.kind === 'noteOn' ? [e.velocity] : []));
    expect(velocities).toEqual([0.3, 0.9]);
  });

  it('adds notes pressed while running without restarting the timing', () => {
    const arp = new ArpProcessor(BASE);
    arp.process(on(60), 0);
    arp.tick(0, 0.1);
    arp.process(on(64), 0.1);
    expect(ons(arp.tick(0.1, 0.2))).toEqual([[64, STEP]]);
  });

  it('stops when every key is released', () => {
    const arp = new ArpProcessor(BASE);
    arp.process(on(60), 0);
    arp.tick(0, 0.1);
    arp.process(off(60), 0.1);
    expect(arp.tick(0.1, 1)).toEqual([]);
    // A new key starts again from its own press time.
    arp.process(on(62), 2);
    expect(ons(arp.tick(2, 2.05))).toEqual([[62, 2]]);
  });

  it('latch keeps playing after release; the next key starts a new pattern', () => {
    const arp = new ArpProcessor({ ...BASE, latch: true });
    arp.process(on(60), 0);
    arp.process(on(64), 0);
    arp.process(off(60), 0);
    arp.process(off(64), 0);
    expect(ons(arp.tick(0, 0.2)).map(([n]) => n)).toEqual([60, 64]);
    arp.process(on(67), 0.2);
    expect(ons(arp.tick(0.2, 0.6)).map(([n]) => n)).toEqual([67, 67, 67]);
  });

  it('turning latch off stops a latched pattern with no keys down', () => {
    const arp = new ArpProcessor({ ...BASE, latch: true });
    arp.process(on(60), 0);
    arp.process(off(60), 0);
    arp.setParams({ ...BASE, latch: false });
    expect(arp.tick(0, 1)).toEqual([]);
  });

  it('applies tempo changes from the next step', () => {
    const arp = new ArpProcessor(BASE);
    arp.process(on(60), 0);
    arp.tick(0, 0.01);
    arp.setParams({ ...BASE, bpm: 60 });
    expect(ons(arp.tick(0.1, 0.7)).map(([, t]) => t)).toEqual([STEP, STEP + 0.25, STEP + 0.5]);
  });

  it('chord mode plays every note on each step', () => {
    const arp = new ArpProcessor({ ...BASE, mode: 'chord' });
    arp.process(on(60), 0);
    arp.process(on(64), 0);
    expect(ons(arp.tick(0, 0.2))).toEqual([
      [60, 0],
      [64, 0],
      [60, STEP],
      [64, STEP],
    ]);
  });

  it('random mode picks from the held notes', () => {
    const picks = [0.9, 0.1, 0.5];
    const arp = new ArpProcessor({ ...BASE, mode: 'random' }, () => picks.shift() ?? 0);
    arp.process(on(60), 0);
    arp.process(on(64), 0);
    arp.process(on(67), 0);
    expect(ons(arp.tick(0, 0.3)).map(([n]) => n)).toEqual([67, 60, 64]);
  });

  it('skips ahead after a stall instead of bursting missed steps', () => {
    const arp = new ArpProcessor(BASE);
    arp.process(on(60), 0);
    arp.tick(0, 0.01);
    expect(ons(arp.tick(5, 5.01))).toEqual([[60, 5]]);
  });

  it('all-notes-off stops and passes through', () => {
    const arp = new ArpProcessor({ ...BASE, latch: true });
    arp.process(on(60), 0);
    expect(arp.process({ kind: 'allNotesOff', source: 'test' }, 0)).toEqual([
      { kind: 'allNotesOff', source: 'test' },
    ]);
    expect(arp.tick(0, 1)).toEqual([]);
  });
});
