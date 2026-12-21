import type { EdgeChangeset, NodeChangeset } from '@xyflow/react';
import { useCallback, useMemo, useState } from 'react';
import { useStore } from 'zustand';
import type { XY } from '@/model/types';
import type { PatchStore } from '@/state/patchStore';
import {
  toFlowEdges,
  toFlowNodeCached,
  type NodeViewState,
  type SynthFlowNode,
  type TypedFlowEdge,
} from './flowAdapter';

function applySelection(
  current: readonly string[],
  changes: readonly { id: string; selected: boolean }[],
): string[] {
  const set = new Set(current);
  for (const c of changes) {
    if (c.selected) set.add(c.id);
    else set.delete(c.id);
  }
  return [...set];
}

/**
 * Derives controlled React Flow nodes/edges from a patch store and routes
 * React Flow changes back into model operations.
 */
export function useFlowElements(store: PatchStore) {
  const graph = useStore(store, (s) => s.doc.graph);
  const selection = useStore(store, (s) => s.selection);
  const [view, setView] = useState<ReadonlyMap<string, NodeViewState>>(() => new Map());

  const nodes = useMemo(() => {
    const selected = new Set(selection.nodes);
    return graph.nodes.map((n) => toFlowNodeCached(n, selected.has(n.id), view.get(n.id)));
  }, [graph.nodes, selection.nodes, view]);

  const edges = useMemo(() => toFlowEdges(graph, selection.edges), [graph, selection.edges]);

  const onNodesChange = useCallback(
    (changes: NodeChangeset<SynthFlowNode>) => {
      const dimensions = changes.getByType('dimensions');
      const positions = changes.getByType('position');

      if (dimensions.length || positions.length) {
        setView((prev) => {
          let next: Map<string, NodeViewState> | null = null;
          const update = (id: string, patch: NodeViewState) => {
            next ??= new Map(prev);
            next.set(id, { ...next.get(id), ...patch });
          };
          for (const d of dimensions) {
            const m = prev.get(d.id)?.measured;
            if (
              d.dimensions &&
              (m?.width !== d.dimensions.width || m.height !== d.dimensions.height)
            ) {
              update(d.id, {
                measured: { width: d.dimensions.width, height: d.dimensions.height },
              });
            }
          }
          for (const p of positions) {
            const dragging = p.dragging ?? false;
            if ((prev.get(p.id)?.dragging ?? false) !== dragging) update(p.id, { dragging });
          }
          return next ?? prev;
        });
      }

      const moved: Record<string, XY> = {};
      for (const p of positions) if (p.position) moved[p.id] = p.position;
      const state = store.getState();
      if (Object.keys(moved).length) state.moveNodes(moved);

      const selects = changes.getByType('select');
      if (selects.length) {
        const { selection: current } = store.getState();
        state.setSelection({ ...current, nodes: applySelection(current.nodes, selects) });
      }

      const removed = changes.getByType('remove').map((r) => r.id);
      if (removed.length) state.removeElements({ nodes: removed });
    },
    [store],
  );

  const onEdgesChange = useCallback(
    (changes: EdgeChangeset<TypedFlowEdge>) => {
      const state = store.getState();
      const selects = changes.getByType('select');
      if (selects.length) {
        const { selection: current } = state;
        state.setSelection({ ...current, edges: applySelection(current.edges, selects) });
      }
      const removed = changes.getByType('remove').map((r) => r.id);
      if (removed.length) state.disconnect(removed);
    },
    [store],
  );

  return { nodes, edges, onNodesChange, onEdgesChange };
}
