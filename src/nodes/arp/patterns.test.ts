import { describe, expect, it } from 'vitest';
import { arpCycle, stepSeconds, type ArpNote } from './patterns';

const held = (...notes: number[]): ArpNote[] => notes.map((note) => ({ note, velocity: 1 }));
const cycle = (notes: ArpNote[], mode: string, octaves = 1) =>
  arpCycle(notes, mode, octaves).map((step) => step.map((n) => n.note));
const flat = (notes: ArpNote[], mode: string, octaves = 1) =>
  cycle(notes, mode, octaves).map((s) => s.join('+'));

// Pressed in the order G, C, E.
const GCE = held(67, 60, 64);

describe('arpCycle', () => {
  it.each([
    ['up', ['60', '64', '67']],
    ['down', ['67', '64', '60']],
    ['updown', ['60', '64', '67', '64']],
    ['downup', ['67', '64', '60', '64']],
    ['played', ['67', '60', '64']],
    ['random', ['60', '64', '67']],
    ['chord', ['60+64+67']],
  ])('%s', (mode, steps) => {
    expect(flat(GCE, mode)).toEqual(steps);
  });

  it('spreads the pattern over octaves', () => {
    expect(flat(held(60, 64), 'up', 2)).toEqual(['60', '64', '72', '76']);
    expect(flat(held(60, 64), 'updown', 2)).toEqual(['60', '64', '72', '76', '72', '64']);
    expect(flat(held(64, 60), 'played', 2)).toEqual(['64', '60', '76', '72']);
    expect(flat(held(60), 'chord', 3)).toEqual(['60+72+84']);
  });

  it('turns around without repeats when there are only two notes', () => {
    expect(flat(held(60, 64), 'updown')).toEqual(['60', '64']);
  });

  it('drops octave copies above the MIDI range', () => {
    expect(flat(held(120), 'up', 2)).toEqual(['120']);
  });

  it('keeps each note’s velocity', () => {
    const notes = [
      { note: 60, velocity: 0.3 },
      { note: 64, velocity: 0.9 },
    ];
    expect(arpCycle(notes, 'down', 1).map((s) => s[0]!.velocity)).toEqual([0.9, 0.3]);
  });

  it('is empty with nothing held', () => {
    expect(arpCycle([], 'chord', 2)).toEqual([]);
    expect(arpCycle([], 'up', 2)).toEqual([]);
  });
});

describe('stepSeconds', () => {
  it.each([
    ['1/4', 0.5],
    ['1/8', 0.25],
    ['1/8T', 1 / 6],
    ['1/16', 0.125],
    ['1/16T', 1 / 12],
    ['1/32', 0.0625],
  ])('%s at 120 bpm', (division, seconds) => {
    expect(stepSeconds(120, division)).toBeCloseTo(seconds, 9);
  });
});
