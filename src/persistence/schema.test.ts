import { describe, expect, it } from 'vitest';
import { createPatchDoc } from '@/model/patch';
import { nodeRegistry } from '@/nodes/registry';
import {
  PatchFormatError,
  parsePatch,
  parsePatchJson,
  patchFileName,
  serializePatch,
} from './schema';

const doc = () => {
  const op = nodeRegistry.createNode('operator', { x: 10, y: 20 }, 'op');
  const out = nodeRegistry.createNode('output', { x: 200, y: 20 }, 'out');
  return createPatchDoc({
    name: 'Bell',
    graph: {
      nodes: [{ ...op, data: { bodyHidden: true } }, out],
      edges: [
        {
          id: 'e',
          source: { node: 'op', port: 'out' },
          target: { node: 'out', port: 'in' },
          amount: 0.5,
        },
      ],
    },
  });
};

const reason = (fn: () => unknown) => {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(PatchFormatError);
    return (error as Error).message;
  }
  throw new Error('expected a PatchFormatError');
};

describe('parsePatch', () => {
  it('round-trips a patch through JSON', () => {
    const original = doc();
    expect(parsePatchJson(serializePatch(original))).toEqual(original);
  });

  it('rejects things that are not patches, with readable reasons', () => {
    expect(reason(() => parsePatchJson('{oops'))).toMatch(/isn’t valid JSON/);
    expect(reason(() => parsePatch([1, 2]))).toMatch(/isn’t an FM Synth patch/);
    expect(reason(() => parsePatch({ hello: 'world' }))).toMatch(/isn’t an FM Synth patch/);
    expect(reason(() => parsePatch({ ...doc(), schemaVersion: 'one' }))).toMatch(
      /no valid format version/,
    );
  });

  it('points at the damaged field', () => {
    const broken = doc();
    (broken.graph.nodes[0] as unknown as { position: unknown }).position = { x: 'left' };
    expect(reason(() => parsePatch(broken))).toMatch(/damaged at graph\.nodes\.0\.position\.x/);
  });

  it('refuses patches from a newer format', () => {
    expect(reason(() => parsePatch({ ...doc(), schemaVersion: 99 }))).toMatch(/newer version/);
  });

  it('upgrades older formats one version at a time', () => {
    // A hypothetical v0 kept nodes and edges at the top level.
    const { graph, ...rest } = doc();
    const v0 = { ...rest, schemaVersion: 0, nodes: graph.nodes, edges: graph.edges };
    const migrations = [
      {
        from: 0,
        migrate: ({ nodes, edges, ...other }: Record<string, unknown>) => ({
          ...other,
          graph: { nodes, edges },
        }),
      },
    ];
    expect(parsePatch(v0, { migrations, version: 1 }).graph).toEqual(graph);
    expect(reason(() => parsePatch(v0, { migrations: [], version: 1 }))).toMatch(
      /format 0 can’t be upgraded/,
    );
  });
});

describe('patchFileName', () => {
  it('makes a safe .fmpatch.json name', () => {
    expect(patchFileName('Tubular Bell #2')).toBe('Tubular-Bell-2.fmpatch.json');
    expect(patchFileName('Électrique')).toBe('Électrique.fmpatch.json');
    expect(patchFileName('  ***  ')).toBe('patch.fmpatch.json');
  });
});
