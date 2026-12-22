import { z } from 'zod';
import { SCHEMA_VERSION } from '@/model/patch';
import type { PatchDoc } from '@/model/types';

/*
 * The saved patch format (library records, session data and .fmpatch.json
 * files): a PatchDoc with a `schemaVersion`. Older documents are upgraded by
 * `MIGRATIONS`, one version at a time, before validation.
 */

const xy = z.object({ x: z.number(), y: z.number() });
const portRef = z.object({ node: z.string(), port: z.string() });
const paramValue = z.union([z.number(), z.string(), z.boolean()]);

const edgeSchema = z.object({
  id: z.string(),
  source: portRef,
  target: portRef,
  amount: z.number().optional(),
});

const graphSchema: z.ZodType = z.lazy(() =>
  z.object({ nodes: z.array(nodeSchema), edges: z.array(edgeSchema) }),
);

const nodeSchema = z.object({
  id: z.string(),
  type: z.string(),
  position: xy,
  params: z.record(z.string(), paramValue),
  domain: z.enum(['auto', 'voice', 'global']).optional(),
  label: z.string().optional(),
  subgraph: graphSchema.optional(),
  data: z.record(z.string(), z.unknown()).optional(),
});

export const patchSchema = z.object({
  schemaVersion: z.number().int(),
  id: z.string().min(1),
  name: z.string(),
  settings: z.object({ voices: z.number(), tempo: z.number().optional() }),
  graph: graphSchema,
  meta: z.object({
    created: z.string(),
    modified: z.string(),
    tags: z.array(z.string()).optional(),
  }),
});

export interface Migration {
  /** The version this migration upgrades from (to `from + 1`). */
  from: number;
  migrate: (doc: Record<string, unknown>) => Record<string, unknown>;
}

/** Version 1 is the first saved format, so there is nothing to upgrade yet. */
export const MIGRATIONS: readonly Migration[] = [];

/** A file or record that isn't a usable patch; the message is shown to the user. */
export class PatchFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PatchFormatError';
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Validates (and if needed upgrades) a saved patch. Throws PatchFormatError
 * with a readable reason when it can't be used.
 */
export function parsePatch(
  input: unknown,
  {
    migrations = MIGRATIONS,
    version = SCHEMA_VERSION,
  }: { migrations?: readonly Migration[]; version?: number } = {},
): PatchDoc {
  if (!isRecord(input) || !('graph' in input || 'schemaVersion' in input)) {
    throw new PatchFormatError('This isn’t an FM Synth patch.');
  }
  let doc = input;
  let from = doc['schemaVersion'];
  if (typeof from !== 'number' || !Number.isInteger(from)) {
    throw new PatchFormatError('The patch has no valid format version.');
  }
  if (from > version) {
    throw new PatchFormatError(
      `This patch was made by a newer version of FM Synth (format ${from}; this version reads up to ${version}).`,
    );
  }
  while (from < version) {
    const step = migrations.find((m) => m.from === from);
    if (!step) throw new PatchFormatError(`Patches in format ${from} can’t be upgraded.`);
    doc = { ...step.migrate(doc), schemaVersion: from + 1 };
    from++;
  }

  const result = patchSchema.safeParse(doc);
  if (!result.success) {
    const issue = result.error.issues[0]!;
    const where = issue.path.length ? ` at ${issue.path.join('.')}` : '';
    throw new PatchFormatError(`The patch is damaged${where}: ${issue.message}.`);
  }
  // zod's inferred optionals allow explicit `undefined`, which JSON never produces.
  return result.data as PatchDoc;
}

/** Parses JSON text (a .fmpatch.json file) into a patch. */
export function parsePatchJson(text: string): PatchDoc {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new PatchFormatError('The file isn’t valid JSON.');
  }
  return parsePatch(json);
}

export function serializePatch(doc: PatchDoc): string {
  return `${JSON.stringify(doc, null, 2)}\n`;
}

export const PATCH_FILE_EXTENSION = '.fmpatch.json';

/** A safe file name for exporting `name`. */
export function patchFileName(name: string): string {
  const slug = name
    .trim()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
  return `${slug || 'patch'}${PATCH_FILE_EXTENSION}`;
}
