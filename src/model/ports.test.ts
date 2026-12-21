import { describe, expect, it } from 'vitest';
import { canConnectTypes } from './ports';
import { PORT_TYPES, type PortType } from './types';

// Mirrors the DESIGN §4.1 table: rows are sources, columns are targets.
const MATRIX: Record<PortType, Record<PortType, boolean>> = {
  audio: { audio: true, control: true, gate: false, pitch: false },
  control: { audio: true, control: true, gate: true, pitch: false },
  gate: { audio: false, control: true, gate: true, pitch: false },
  pitch: { audio: false, control: true, gate: false, pitch: true },
};

describe('canConnectTypes', () => {
  const cases = PORT_TYPES.flatMap((source) =>
    PORT_TYPES.map((target) => [source, target, MATRIX[source][target]] as const),
  );

  it('covers every source/target pair', () => {
    expect(cases).toHaveLength(16);
  });

  it.each(cases)('%s → %s is %s', (source, target, allowed) => {
    expect(canConnectTypes(source, target)).toBe(allowed);
  });
});
