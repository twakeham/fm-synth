import { emptyGraph } from './graph';
import { createId } from './ids';
import type { Graph, PatchDoc } from './types';

export const SCHEMA_VERSION = 1;
export const DEFAULT_VOICES = 8;

export function createPatchDoc(
  options: { name?: string; graph?: Graph; now?: Date } = {},
): PatchDoc {
  const timestamp = (options.now ?? new Date()).toISOString();
  return {
    schemaVersion: SCHEMA_VERSION,
    id: createId('patch'),
    name: options.name ?? 'Untitled patch',
    settings: { voices: DEFAULT_VOICES },
    graph: options.graph ?? emptyGraph(),
    meta: { created: timestamp, modified: timestamp },
  };
}
