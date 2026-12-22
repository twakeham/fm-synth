import { emptyGraph } from './graph';
import { createId } from './ids';
import type { Graph, PatchDoc } from './types';

/** Saved-patch format version; bump it with a migration in src/persistence/migrations.ts. */
export const SCHEMA_VERSION = 2;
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
