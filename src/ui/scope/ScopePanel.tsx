import { Activity, Plus } from 'lucide-react';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { emptyGraph } from '@/model/graph';
import type { NumberParamSpec } from '@/model/types';
import { SCOPE_CHANNELS, scopeInputId } from '@/nodes/scope/audio';
import { SCOPE_RANGES, formatRange } from '@/nodes/scope/options';
import { ScopeDisplay } from '@/nodes/scope/ScopeDisplay';
import { useOptionalPatchStore } from '@/state/patchStores';
import { useUiStore } from '@/state/uiStore';
import { Knob } from '@/ui/controls/Knob';
import { getEditorApi } from '@/ui/graph/editorBridge';
import './ScopePanel.css';

const EMPTY_GRAPH = emptyGraph();
const noopSubscribe = () => () => {};
const ALL_CHANNELS = Array.from({ length: SCOPE_CHANNELS }, (_, i) => i);

const TIME_SPEC: NumberParamSpec = {
  kind: 'number',
  id: 'window',
  label: 'Time',
  min: 1,
  max: 100,
  default: 10,
  unit: 'ms',
  curve: 'exponential',
};

/**
 * Bottom-panel scope: a larger view of any Scope node in the active patch,
 * with its own view/range/time settings (independent of the node's).
 */
export function ScopePanel() {
  const store = useOptionalPatchStore();
  const graph = useSyncExternalStore(
    store?.subscribe ?? noopSubscribe,
    () => store?.getState().doc.graph ?? EMPTY_GRAPH,
  );
  const settings = useUiStore((s) => s.scopePanel);
  const setScopePanel = useUiStore((s) => s.setScopePanel);
  const [chosenId, setChosenId] = useState<string | null>(null);

  const scopes = useMemo(() => graph.nodes.filter((n) => n.type === 'scope'), [graph.nodes]);
  const selected = scopes.find((s) => s.id === chosenId) ?? scopes[0] ?? null;

  // Follow the canvas: selecting a single Scope node shows it here.
  useEffect(
    () =>
      store?.subscribe((next, prev) => {
        if (next.selection === prev.selection || next.selection.nodes.length !== 1) return;
        const id = next.selection.nodes[0];
        if (next.doc.graph.nodes.some((n) => n.id === id && n.type === 'scope')) {
          setChosenId(id ?? null);
        }
      }),
    [store],
  );

  const connectedKey = selected
    ? graph.edges
        .filter((e) => e.target.node === selected.id)
        .map((e) => e.target.port)
        .sort()
        .join('\n')
    : '';
  const connected = useMemo(
    () => ALL_CHANNELS.filter((ch) => connectedKey.split('\n').includes(scopeInputId(ch))),
    [connectedKey],
  );

  if (!store) {
    return <div className="empty-state">Open a patch to use the scope.</div>;
  }

  if (!selected) {
    return (
      <div className="empty-state" data-testid="scope-panel-empty">
        <Activity size={22} strokeWidth={1.5} aria-hidden="true" />
        <div>Add a Scope node to view it here.</div>
        <button
          type="button"
          className="mod-cta"
          onClick={() => getEditorApi()?.addNodeAtCenter('scope')}
        >
          <Plus size={14} aria-hidden="true" />
          Add Scope node
        </button>
      </div>
    );
  }

  const choose = (id: string) => {
    setChosenId(id);
    // Highlight the chosen node on the canvas so it's clear which one is shown.
    store.getState().setSelection({ nodes: [id], edges: [] });
  };

  return (
    <div className="scope-panel" data-testid="scope-panel">
      <div className="scope-panel-toolbar">
        <label className="scope-panel-field">
          <span>Source</span>
          <select
            aria-label="Scope source"
            data-testid="scope-panel-source"
            value={selected.id}
            onChange={(e) => choose(e.target.value)}
          >
            {scopes.map((scope, i) => (
              <option key={scope.id} value={scope.id}>
                {scope.label ?? `Scope ${i + 1}`}
              </option>
            ))}
          </select>
        </label>
        <label className="scope-panel-field">
          <span>View</span>
          <select
            aria-label="Scope panel view"
            value={settings.mode}
            onChange={(e) =>
              setScopePanel({ mode: e.target.value === 'spectrum' ? 'spectrum' : 'scope' })
            }
          >
            <option value="scope">Scope</option>
            <option value="spectrum">Spectrum</option>
          </select>
        </label>
        <label className="scope-panel-field">
          <span>Range</span>
          <select
            aria-label="Scope panel range"
            value={String(settings.range)}
            disabled={settings.mode === 'spectrum'}
            onChange={(e) => setScopePanel({ range: Number(e.target.value) })}
          >
            {SCOPE_RANGES.map((r) => (
              <option key={r} value={String(r)}>
                {formatRange(r)}
              </option>
            ))}
          </select>
        </label>
        <div className="scope-panel-field">
          <span>Time</span>
          <Knob
            spec={TIME_SPEC}
            value={settings.windowMs}
            label="Scope panel time"
            size={18}
            onChange={(windowMs) => setScopePanel({ windowMs })}
          />
        </div>
      </div>
      <div className="scope-panel-display">
        <ScopeDisplay
          key={selected.id}
          nodeId={selected.id}
          mode={settings.mode}
          range={settings.range}
          windowMs={settings.windowMs}
          connected={connected}
          testId="scope-panel-canvas"
        />
      </div>
    </div>
  );
}
