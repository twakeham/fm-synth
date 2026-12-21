import type { PortSpec, PortType } from './types';

export const PORT_TYPE_LABELS: Record<PortType, string> = {
  audio: 'Audio',
  control: 'Control',
  gate: 'Gate',
  pitch: 'Pitch',
  notes: 'Notes',
};

/**
 * Allowed source → target port-type connections (DESIGN §4.1).
 * Audio into control enables FM/AM; control into gate acts as a threshold.
 * Notes (event streams) only connect to notes.
 */
const ALLOWED: Record<PortType, ReadonlySet<PortType>> = {
  audio: new Set<PortType>(['audio', 'control']),
  control: new Set<PortType>(['audio', 'control', 'gate']),
  gate: new Set<PortType>(['control', 'gate']),
  pitch: new Set<PortType>(['control', 'pitch']),
  notes: new Set<PortType>(['notes']),
};

export function canConnectTypes(source: PortType, target: PortType): boolean {
  return ALLOWED[source].has(target);
}

/** Type rule for a concrete input: the matrix, plus any extra types the input accepts. */
export function canConnectToPort(source: PortType, target: PortSpec): boolean {
  return canConnectTypes(source, target.type) || (target.accepts?.includes(source) ?? false);
}
