import { createStore, type StoreApi } from 'zustand/vanilla';
import * as ops from '@/model/graph';
import { createId } from '@/model/ids';
import { clampNumber, coerceParamValue } from '@/model/params';
import { createPatchDoc } from '@/model/patch';
import type { Domain, Graph, ParamValue, PatchDoc, XY } from '@/model/types';
import {
  validateConnection,
  type ConnectionCheck,
  type ConnectionRequest,
} from '@/model/validation';
import { nodeRegistry, type NodeRegistry } from '@/nodes/registry';

export interface Selection {
  nodes: readonly string[];
  edges: readonly string[];
}

export interface Viewport {
  x: number;
  y: number;
  zoom: number;
}

export type AddNodeResult =
  | {
      ok: true;
      id: string;
      /** A node added with it (see NodeDefinition.companion). */ companionId?: string;
    }
  | { ok: false; reason: 'unknown-type' | 'singleton' };

export interface PatchState {
  doc: PatchDoc;
  /** View state; not part of the saved document. */
  selection: Selection;
  viewport: Viewport | null;
  /** `patchSnapshot` of the document as last saved, opened or created; dirty when it differs. */
  baseline: string;
  /** Whether the document has a copy in the patch library (Save updates it in place). */
  inLibrary: boolean;

  addNode: (type: string, position: XY) => AddNodeResult;
  removeElements: (ids: { nodes?: Iterable<string>; edges?: Iterable<string> }) => void;
  moveNodes: (positions: Readonly<Record<string, XY>>) => void;
  connect: (request: ConnectionRequest) => ConnectionCheck;
  validate: (request: ConnectionRequest) => ConnectionCheck;
  disconnect: (edgeIds: Iterable<string>) => void;
  /** Sets a modulation edge's depth (clamped to its target's range); ignored for other edges. */
  setEdgeAmount: (edgeId: string, amount: number) => void;
  setParam: (nodeId: string, paramId: string, value: ParamValue) => void;
  setNodeData: (nodeId: string, data: Record<string, unknown>) => void;
  /** Renames a node on the canvas; blank restores the type's name. */
  setNodeLabel: (nodeId: string, label: string) => void;
  /** Pins a node to Shared (global) or Per voice; `auto` follows the graph. */
  setNodeDomain: (nodeId: string, domain: Domain) => void;
  setSelection: (selection: Selection) => void;
  setViewport: (viewport: Viewport) => void;
  rename: (name: string) => void;
  /** Records `doc` (a copy just written to the library) as the clean, saved state. */
  markSaved: (doc: PatchDoc) => void;
  /** Marks the document as no longer in the library (e.g. its record was deleted). */
  setInLibrary: (inLibrary: boolean) => void;
}

export type PatchStore = StoreApi<PatchState>;

export const EMPTY_SELECTION: Selection = { nodes: [], edges: [] };

/**
 * What counts as the document's content for dirty tracking: everything saved
 * except ids and timestamps.
 */
export function patchSnapshot(doc: PatchDoc): string {
  return JSON.stringify({ name: doc.name, settings: doc.settings, graph: doc.graph });
}

/** True when the document has changes that aren't in the library (or a never-saved edit). */
export const selectDirty = (state: PatchState) => patchSnapshot(state.doc) !== state.baseline;

export interface PatchStoreOptions {
  inLibrary?: boolean;
  /** Snapshot to compare against; defaults to the initial document (clean). */
  baseline?: string;
}

/** A new patch starts with just an Output node, placed to stay visible on small canvases. */
export function createDefaultPatch(registry: NodeRegistry = nodeRegistry, name?: string): PatchDoc {
  const output = registry.createNode('output', { x: 432, y: 160 });
  return createPatchDoc({ ...(name ? { name } : {}), graph: { nodes: [output], edges: [] } });
}

export function canAddNodeType(graph: Graph, type: string, registry = nodeRegistry): boolean {
  const definition = registry.get(type);
  if (!definition) return false;
  return !definition.singleton || !graph.nodes.some((n) => n.type === type);
}

export function createPatchStore(
  initialDoc?: PatchDoc,
  registry: NodeRegistry = nodeRegistry,
  options: PatchStoreOptions = {},
): PatchStore {
  return createStore<PatchState>()((set, get) => {
    const updateGraph = (update: (graph: Graph) => Graph) => {
      const { doc } = get();
      const graph = update(doc.graph);
      if (graph === doc.graph) return;
      set({
        doc: { ...doc, graph, meta: { ...doc.meta, modified: new Date().toISOString() } },
      });
    };

    const pruneSelection = (graph: Graph) => {
      const { selection } = get();
      const nodes = selection.nodes.filter((id) => graph.nodes.some((n) => n.id === id));
      const edges = selection.edges.filter((id) => graph.edges.some((e) => e.id === id));
      if (nodes.length !== selection.nodes.length || edges.length !== selection.edges.length) {
        set({ selection: { nodes, edges } });
      }
    };

    const doc = initialDoc ?? createDefaultPatch(registry);
    return {
      doc,
      selection: EMPTY_SELECTION,
      viewport: null,
      baseline: options.baseline ?? patchSnapshot(doc),
      inLibrary: options.inLibrary ?? false,

      addNode: (type, position) => {
        const definition = registry.get(type);
        if (!definition) return { ok: false, reason: 'unknown-type' };
        if (!canAddNodeType(get().doc.graph, type, registry)) {
          return { ok: false, reason: 'singleton' };
        }
        const node = registry.createNode(type, position);
        const companion = definition.companion;
        const partner =
          companion &&
          registry.get(companion.type) &&
          !get().doc.graph.nodes.some((n) => n.type === companion.type)
            ? registry.createNode(companion.type, {
                x: position.x + companion.offset.x,
                y: position.y + companion.offset.y,
              })
            : null;
        updateGraph((g) => {
          let next = ops.addNode(g, node);
          if (partner && companion) {
            next = ops.addEdge(ops.addNode(next, partner), {
              id: createId('edge'),
              source: { node: partner.id, port: companion.output },
              target: { node: node.id, port: companion.input },
            });
          }
          return next;
        });
        return { ok: true, id: node.id, ...(partner ? { companionId: partner.id } : {}) };
      },

      removeElements: ({ nodes = [], edges = [] }) => {
        updateGraph((g) => ops.removeNodes(ops.removeEdges(g, edges), nodes));
        pruneSelection(get().doc.graph);
      },

      moveNodes: (positions) => updateGraph((g) => ops.moveNodes(g, positions)),

      validate: (request) => validateConnection(get().doc.graph, registry.resolvePorts, request),

      connect: (request) => {
        const check = get().validate(request);
        if (check.ok) {
          const target = ops.findNode(get().doc.graph, request.target.node);
          const amountSpec = target && registry.getAmountSpec(target.type, request.target.port);
          const edge = {
            id: createId('edge'),
            source: { ...request.source },
            target: { ...request.target },
            ...(amountSpec ? { amount: amountSpec.default } : {}),
          };
          updateGraph((g) => ops.addEdge(g, edge));
        }
        return check;
      },

      disconnect: (edgeIds) => {
        updateGraph((g) => ops.removeEdges(g, edgeIds));
        pruneSelection(get().doc.graph);
      },

      setEdgeAmount: (edgeId, amount) => {
        const { graph } = get().doc;
        const edge = ops.findEdge(graph, edgeId);
        const target = edge && ops.findNode(graph, edge.target.node);
        const spec = target && registry.getAmountSpec(target.type, edge.target.port);
        if (!spec) return;
        updateGraph((g) => ops.setEdgeAmount(g, edgeId, clampNumber(spec, amount)));
      },

      setParam: (nodeId, paramId, value) => {
        const node = ops.findNode(get().doc.graph, nodeId);
        const spec = node && registry.get(node.type)?.params.find((p) => p.id === paramId);
        if (!spec) return;
        updateGraph((g) => ops.setNodeParam(g, nodeId, paramId, coerceParamValue(spec, value)));
      },

      setNodeData: (nodeId, data) => updateGraph((g) => ops.updateNodeData(g, nodeId, data)),

      setNodeLabel: (nodeId, label) => updateGraph((g) => ops.setNodeLabel(g, nodeId, label)),

      setNodeDomain: (nodeId, domain) => updateGraph((g) => ops.setNodeDomain(g, nodeId, domain)),

      setSelection: (selection) => set({ selection }),

      setViewport: (viewport) => set({ viewport }),

      rename: (name) => {
        const { doc } = get();
        if (name !== doc.name) set({ doc: { ...doc, name } });
      },

      markSaved: (saved) => {
        // Edits made while the save was in flight stay (and stay dirty); only the
        // identity and timestamps come from the saved copy. Keeping the graph
        // object also means the audio engine sees no change.
        const { doc } = get();
        set({
          doc: { ...doc, id: saved.id, meta: saved.meta },
          baseline: patchSnapshot(saved),
          inLibrary: true,
        });
      },

      setInLibrary: (inLibrary) => set({ inLibrary }),
    };
  });
}
