/*
 * Arpeggiator patterns and timing. Pure functions, shared by the note
 * processor and the node's preview.
 */

export const ARP_MODES = [
  { id: 'up', label: 'Up' },
  { id: 'down', label: 'Down' },
  { id: 'updown', label: 'Up/Down' },
  { id: 'downup', label: 'Down/Up' },
  { id: 'played', label: 'As played' },
  { id: 'random', label: 'Random' },
  { id: 'chord', label: 'Chord' },
] as const;

/** Note values relative to a quarter note (1 beat). Triplets fit 3 in the time of 2. */
export const ARP_DIVISIONS = [
  { id: '1/4', label: '1/4', beats: 1 },
  { id: '1/8', label: '1/8', beats: 1 / 2 },
  { id: '1/8T', label: '1/8 T', beats: 1 / 3 },
  { id: '1/16', label: '1/16', beats: 1 / 4 },
  { id: '1/16T', label: '1/16 T', beats: 1 / 6 },
  { id: '1/32', label: '1/32', beats: 1 / 8 },
] as const;

export interface ArpNote {
  note: number;
  velocity: number;
}

export interface ArpSettings {
  mode: string;
  bpm: number;
  division: string;
  octaves: number;
  /** Note length as a fraction of the step (0–1). */
  gate: number;
  latch: boolean;
}

export function stepSeconds(bpm: number, division: string): number {
  const beats = ARP_DIVISIONS.find((d) => d.id === division)?.beats ?? 1 / 4;
  return (60 / Math.max(1, bpm)) * beats;
}

/**
 * One cycle of the pattern for `held` (in the order the keys were pressed),
 * spread over `octaves`. Each entry is a step; Chord mode plays every note on
 * each step. Random is resolved per step by the processor, so it returns the
 * ascending pool here.
 */
export function arpCycle(held: readonly ArpNote[], mode: string, octaves: number): ArpNote[][] {
  const spread = (notes: readonly ArpNote[]) => {
    const out: ArpNote[] = [];
    for (let o = 0; o < Math.max(1, Math.round(octaves)); o++) {
      for (const n of notes) {
        if (n.note + 12 * o <= 127) out.push({ ...n, note: n.note + 12 * o });
      }
    }
    return out;
  };
  const ascending = spread([...held].sort((a, b) => a.note - b.note)).sort(
    (a, b) => a.note - b.note,
  );
  const single = (notes: ArpNote[]) => notes.map((n) => [n]);
  // Up/Down turns around without repeating the top and bottom notes.
  const bounce = (notes: ArpNote[]) =>
    notes.length > 2 ? [...notes, ...notes.slice(1, -1).reverse()] : notes;

  switch (mode) {
    case 'down':
      return single([...ascending].reverse());
    case 'updown':
      return single(bounce(ascending));
    case 'downup':
      return single(bounce([...ascending].reverse()));
    case 'played':
      return single(spread(held));
    case 'chord':
      return ascending.length ? [ascending] : [];
    default:
      return single(ascending);
  }
}
