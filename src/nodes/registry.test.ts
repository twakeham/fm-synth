import { describe, expect, it } from 'vitest';
import { isModulatable } from '@/model/params';
import { ALL_NODE_DEFINITIONS, NodeRegistry, nodeRegistry } from './registry';
import { NODE_CATEGORIES } from './types';

// The v1 node set from DESIGN §5 (groups/inlets/outlets arrive in Phase 10, sequencer later).
const V1_TYPES = [
  'operator',
  'envelope',
  'gain',
  'mixer',
  'filter',
  'output',
  'keyboard',
  'constant',
  'scope',
  'lfo',
  'delay',
  'reverb',
  'distortion',
  'noise',
  'math',
  'comment',
  'chord',
  'arp',
  'voices',
];

describe('node registry', () => {
  it('registers every v1 node type', () => {
    expect(
      nodeRegistry
        .list()
        .map((d) => d.type)
        .sort(),
    ).toEqual([...V1_TYPES].sort());
  });

  it('rejects duplicate registrations and unknown types', () => {
    const registry = new NodeRegistry(ALL_NODE_DEFINITIONS);
    expect(() => registry.register(ALL_NODE_DEFINITIONS[0]!)).toThrow(/already registered/);
    expect(registry.getPorts('nope')).toBeUndefined();
    expect(() => registry.createNode('nope', { x: 0, y: 0 })).toThrow(/Unknown node type/);
  });

  describe.each(ALL_NODE_DEFINITIONS.map((d) => [d.type, d] as const))(
    '%s',
    (_type, definition) => {
      it('belongs to a known category', () => {
        expect(NODE_CATEGORIES.map((c) => c.id)).toContain(definition.category);
      });

      it('puts every setting in exactly one Inspector section, if it has sections', () => {
        if (!definition.paramGroups) return;
        const grouped = definition.paramGroups.flatMap((g) => g.params);
        expect(grouped.sort()).toEqual(definition.params.map((p) => p.id).sort());
        for (const group of definition.paramGroups) expect(group.params.length).toBeGreaterThan(0);
      });

      it('has help for every socket, setting and option, and none for things it lacks', () => {
        const { help } = definition;
        expect(help.summary.length).toBeGreaterThan(20);
        const ids = (ports: readonly { id: string }[]) => ports.map((p) => p.id).sort();
        expect(Object.keys(help.inputs ?? {}).sort()).toEqual(ids(definition.inputs));
        expect(Object.keys(help.outputs ?? {}).sort()).toEqual(ids(definition.outputs));
        for (const spec of definition.params) {
          expect(help.params?.[spec.id] ?? spec.description, spec.id).toBeTruthy();
          if (spec.kind === 'enum') {
            expect(Object.keys(help.options?.[spec.id] ?? {}).sort(), spec.id).toEqual(
              spec.options.map((o) => o.value).sort(),
            );
          }
        }
        const paramIds = new Set(definition.params.map((p) => p.id));
        for (const id of [...Object.keys(help.params ?? {}), ...Object.keys(help.options ?? {})]) {
          expect(paramIds, `stale help for ${id}`).toContain(id);
        }
      });

      it('has unique ids across inputs, outputs and param modulation inputs', () => {
        const ports = nodeRegistry.getPorts(definition.type)!;
        const inputIds = ports.inputs.map((p) => p.id);
        expect(new Set(inputIds).size).toBe(inputIds.length);
        const outputIds = ports.outputs.map((p) => p.id);
        expect(new Set(outputIds).size).toBe(outputIds.length);
        const paramIds = definition.params.map((p) => p.id);
        expect(new Set(paramIds).size).toBe(paramIds.length);
      });

      it('has valid parameter specs and defaults', () => {
        for (const spec of definition.params) {
          if (spec.kind === 'number') {
            expect(spec.min).toBeLessThan(spec.max);
            expect(spec.default).toBeGreaterThanOrEqual(spec.min);
            expect(spec.default).toBeLessThanOrEqual(spec.max);
            if (spec.curve === 'exponential') expect(spec.min).toBeGreaterThan(0);
          } else if (spec.kind === 'enum') {
            expect(spec.options.map((o) => o.value)).toContain(spec.default);
          }
        }
      });

      it('creates nodes with default params', () => {
        const node = nodeRegistry.createNode(definition.type, { x: 1, y: 2 });
        expect(node.type).toBe(definition.type);
        expect(node.position).toEqual({ x: 1, y: 2 });
        expect(Object.keys(node.params).sort()).toEqual(definition.params.map((p) => p.id).sort());
      });
    },
  );

  it('derives one control input per modulatable param, after signal inputs', () => {
    const operator = nodeRegistry.get('operator')!;
    const ports = nodeRegistry.getPorts('operator')!;
    const modulatable = operator.params.filter(isModulatable).map((p) => p.id);
    expect(ports.inputs.map((p) => p.id)).toEqual(['pitch', 'fm', ...modulatable]);
    expect(ports.inputs.find((p) => p.id === 'level')).toMatchObject({
      type: 'control',
      param: 'level',
    });
    expect(ports.inputs.find((p) => p.id === 'feedback')?.feedback).toBe(true);
    expect(ports.inputs.find((p) => p.id === 'waveform')).toBeUndefined();
  });

  it('gives depth specs only for parameter modulation inputs', () => {
    expect(nodeRegistry.getAmountSpec('operator', 'level')).toMatchObject({
      min: -1,
      max: 1,
      curve: 'cubic',
    });
    expect(nodeRegistry.getAmountSpec('operator', 'frequency')?.unit).toBe('Hz');
    // Ports can declare their own depth: the FM input's is the modulation index.
    expect(nodeRegistry.getAmountSpec('operator', 'fm')).toMatchObject({
      label: 'FM index',
      default: 1,
    });
    expect(nodeRegistry.getAmountSpec('operator', 'pitch')).toBeUndefined();
    expect(nodeRegistry.getAmountSpec('nope', 'level')).toBeUndefined();
  });

  it('marks feedback-capable inputs on the delay and singletons on I/O nodes', () => {
    expect(nodeRegistry.getPorts('delay')!.inputs.find((p) => p.id === 'in')?.feedback).toBe(true);
    expect(nodeRegistry.get('output')?.singleton).toBe(true);
    expect(nodeRegistry.get('keyboard')?.singleton).toBe(true);
  });

  it('gives comments default data and no ports', () => {
    const comment = nodeRegistry.createNode('comment', { x: 0, y: 0 });
    expect(comment.data).toEqual({ text: '' });
    expect(nodeRegistry.getPorts('comment')).toEqual({ inputs: [], outputs: [] });
  });
});
