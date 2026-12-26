import { CircleHelp, Link2Off, SlidersHorizontal, SquareActivity } from 'lucide-react';
import { useEffect, useMemo, useState, type KeyboardEvent } from 'react';
import { useStore } from 'zustand';
import { compileGraph, type CompiledGraph } from '@/audio/compiler';
import { isModulatable } from '@/model/params';
import type {
  Domain,
  Graph,
  GraphEdge,
  GraphNode,
  ParamSpec,
  ParamValue,
  PortRef,
  PortSpec,
} from '@/model/types';
import { nodeRegistry } from '@/nodes/registry';
import type { NodeDefinition } from '@/nodes/types';
import type { PatchStore } from '@/state/patchStore';
import { useOptionalPatchStore } from '@/state/patchStores';
import { useUiStore } from '@/state/uiStore';
import { Knob } from '@/ui/controls/Knob';
import { NumberField } from '@/ui/controls/NumberField';
import { getEditorApi } from '@/ui/graph/editorBridge';
import './inspector.css';

const nodeName = (graph: Graph, id: string) => {
  const node = graph.nodes.find((n) => n.id === id);
  return node?.label ?? (node && nodeRegistry.get(node.type)?.label) ?? id;
};

const portLabel = (graph: Graph, ref: PortRef, direction: 'input' | 'output') => {
  const node = graph.nodes.find((n) => n.id === ref.node);
  const ports = node && nodeRegistry.getPorts(node.type);
  const list = direction === 'input' ? ports?.inputs : ports?.outputs;
  return list?.find((p) => p.id === ref.port)?.label ?? ref.port;
};

/** Selects a node and centres the canvas on it. */
function jumpTo(store: PatchStore, id: string) {
  store.getState().setSelection({ nodes: [id], edges: [] });
  getEditorApi()?.revealNode(id);
}

interface EdgeRowProps {
  store: PatchStore;
  graph: Graph;
  edge: GraphEdge;
  /** The end to show: the node at the other end of the wire. */
  other: 'source' | 'target';
}

/** Highlights a canvas node while the pointer or focus is on an element; clears it on unmount. */
function useHighlightNode(nodeId: string) {
  const setHighlighted = useUiStore((s) => s.setHighlightedNode);
  const clear = () => {
    if (useUiStore.getState().highlightedNodeId === nodeId) setHighlighted(null);
  };
  useEffect(
    () => () => {
      if (useUiStore.getState().highlightedNodeId === nodeId) setHighlighted(null);
    },
    [nodeId, setHighlighted],
  );
  return {
    onMouseEnter: () => setHighlighted(nodeId),
    onMouseLeave: clear,
    onFocus: () => setHighlighted(nodeId),
    onBlur: clear,
  };
}

/**
 * One wire: the node at its other end (click to jump to it; hover highlights
 * it on the canvas), its depth if it has one, and disconnect.
 */
function EdgeRow({ store, graph, edge, other }: EdgeRowProps) {
  const ref = edge[other];
  const highlight = useHighlightNode(ref.node);
  const name = `${nodeName(graph, ref.node)} › ${portLabel(graph, ref, other === 'source' ? 'output' : 'input')}`;
  const target = graph.nodes.find((n) => n.id === edge.target.node);
  const amountSpec = target && nodeRegistry.getAmountSpec(target.type, edge.target.port);
  const amount = edge.amount ?? amountSpec?.default ?? 1;
  const setAmount = (value: number) => store.getState().setEdgeAmount(edge.id, value);
  return (
    <li className="inspector-edge" data-testid={`inspector-edge-${edge.id}`} {...highlight}>
      <div className="inspector-edge-line">
        <span className="inspector-muted" aria-hidden="true">
          {other === 'source' ? '←' : '→'}
        </span>
        <button
          type="button"
          className="inspector-link"
          title="Select it on the canvas"
          onClick={() => jumpTo(store, ref.node)}
        >
          {name}
        </button>
        <button
          type="button"
          className="clickable-icon inspector-edge-remove"
          aria-label={`Disconnect ${name}`}
          title="Disconnect"
          onClick={() => store.getState().disconnect([edge.id])}
        >
          <Link2Off size={14} aria-hidden="true" />
        </button>
      </div>
      {amountSpec && (
        <div className="inspector-number inspector-edge-amount">
          <Knob
            spec={amountSpec}
            value={amount}
            label={`${amountSpec.label} from ${name}`}
            onChange={setAmount}
            size={20}
            showValue={false}
            wheel
          />
          <NumberField
            spec={amountSpec}
            value={amount}
            label={`${amountSpec.label} from ${name} value`}
            onChange={setAmount}
          />
        </div>
      )}
    </li>
  );
}

interface ParamControlProps {
  spec: ParamSpec;
  value: ParamValue | undefined;
  onChange: (value: ParamValue) => void;
}

function ParamControl({ spec, value, onChange }: ParamControlProps) {
  switch (spec.kind) {
    case 'number': {
      const n = typeof value === 'number' ? value : spec.default;
      return (
        <div className="inspector-number">
          <Knob
            spec={spec}
            value={n}
            label={spec.label}
            onChange={onChange}
            size={22}
            showValue={false}
            wheel
          />
          <NumberField
            spec={spec}
            value={n}
            label={`${spec.label} value`}
            onChange={onChange}
            testId={`inspector-field-${spec.id}`}
          />
        </div>
      );
    }
    case 'enum':
      return (
        <select
          className="inspector-select"
          aria-label={spec.label}
          value={typeof value === 'string' ? value : spec.default}
          onChange={(e) => onChange(e.target.value)}
        >
          {spec.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      );
    case 'boolean': {
      const checked = typeof value === 'boolean' ? value : spec.default;
      return (
        <label className="inspector-toggle">
          <input
            type="checkbox"
            aria-label={spec.label}
            checked={checked}
            onChange={(e) => onChange(e.target.checked)}
          />
          {checked ? 'On' : 'Off'}
        </label>
      );
    }
  }
}

interface ParamRowProps {
  store: PatchStore;
  graph: Graph;
  node: GraphNode;
  definition: NodeDefinition;
  spec: ParamSpec;
}

/** A setting: its label (with ? for its help text), its control, and the wires modulating it. */
function ParamRow({ store, graph, node, definition, spec }: ParamRowProps) {
  const [showHelp, setShowHelp] = useState(false);
  const help = definition.help.params?.[spec.id] ?? spec.description;
  const modulation = isModulatable(spec)
    ? graph.edges.filter((e) => e.target.node === node.id && e.target.port === spec.id)
    : [];
  return (
    <li className="inspector-param" data-testid={`inspector-param-${spec.id}`}>
      <div className="inspector-row">
        <span className="inspector-label">
          {spec.label}
          {help && (
            <button
              type="button"
              className="inspector-help-toggle"
              aria-label={`About ${spec.label}`}
              aria-expanded={showHelp}
              title={showHelp ? 'Hide help' : 'What does this do?'}
              onClick={() => setShowHelp(!showHelp)}
            >
              <CircleHelp size={12} aria-hidden="true" />
            </button>
          )}
        </span>
        <ParamControl
          spec={spec}
          value={node.params[spec.id]}
          onChange={(value) => store.getState().setParam(node.id, spec.id, value)}
        />
      </div>
      {showHelp && help && <p className="inspector-help-text">{help}</p>}
      {modulation.length > 0 && (
        <ul className="inspector-edges" aria-label={`${spec.label} modulation`}>
          {modulation.map((edge) => (
            <EdgeRow key={edge.id} store={store} graph={graph} edge={edge} other="source" />
          ))}
        </ul>
      )}
    </li>
  );
}

const DOMAIN_TEXT = { voice: 'Per voice', global: 'Shared' } as const;

interface DomainControlProps {
  store: PatchStore;
  node: GraphNode;
  compiled: CompiledGraph;
}

function DomainControl({ store, node, compiled }: DomainControlProps) {
  const resolved = compiled.nodes.get(node.id)?.domain ?? 'global';
  return (
    <div className="inspector-row inspector-domain">
      <span className="inspector-label">Polyphony</span>
      <select
        className="inspector-select"
        aria-label="Polyphony"
        data-testid="inspector-domain"
        title="Shared: one copy for all notes. Per voice: a copy for every voice. Auto: per voice when it follows Voices."
        value={node.domain ?? 'auto'}
        onChange={(e) => store.getState().setNodeDomain(node.id, e.target.value as Domain)}
      >
        <option value="auto">Auto ({DOMAIN_TEXT[resolved]})</option>
        <option value="global">Shared</option>
        <option value="voice">Per voice</option>
      </select>
    </div>
  );
}

interface NameFieldProps {
  store: PatchStore;
  node: GraphNode;
  definition: NodeDefinition;
}

/** The node's canvas title: Enter or leaving applies, Escape cancels, blank restores the type name. */
function NameField({ store, node, definition }: NameFieldProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft !== null) store.getState().setNodeLabel(node.id, draft);
    setDraft(null);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    event.stopPropagation();
    if (event.key === 'Enter') commit();
    else if (event.key === 'Escape') setDraft(null);
  };
  return (
    <input
      type="text"
      className="inspector-name"
      aria-label="Node name"
      data-testid="inspector-name"
      placeholder={definition.label}
      title="Rename this node on the canvas. Leave blank for its type name."
      value={draft ?? node.label ?? ''}
      onChange={(e) => setDraft(e.target.value)}
      onKeyDown={onKeyDown}
      onBlur={commit}
    />
  );
}

interface PortConnectionsProps {
  store: PatchStore;
  graph: Graph;
  node: GraphNode;
  ports: readonly PortSpec[];
  direction: 'input' | 'output';
}

/** Signal sockets and their wires (modulation wires are listed under their settings). */
function PortConnections({ store, graph, node, ports, direction }: PortConnectionsProps) {
  return ports.map((port) => {
    const edges = graph.edges.filter((e) =>
      direction === 'input'
        ? e.target.node === node.id && e.target.port === port.id
        : e.source.node === node.id && e.source.port === port.id,
    );
    return (
      <li
        key={`${direction}-${port.id}`}
        className="inspector-port"
        data-testid={`inspector-port-${direction}-${port.id}`}
      >
        <span className="inspector-port-name">
          <span className={`inspector-socket port-${port.type}`} aria-hidden="true" />
          {port.label}
          <span className="inspector-muted">{direction === 'input' ? 'in' : 'out'}</span>
        </span>
        {edges.length ? (
          <ul className="inspector-edges" aria-label={`${port.label} connections`}>
            {edges.map((edge) => (
              <EdgeRow
                key={edge.id}
                store={store}
                graph={graph}
                edge={edge}
                other={direction === 'input' ? 'source' : 'target'}
              />
            ))}
          </ul>
        ) : (
          <span className="inspector-muted">Not connected</span>
        )}
      </li>
    );
  });
}

interface NodeInspectorProps {
  store: PatchStore;
  graph: Graph;
  node: GraphNode;
}

function NodeInspector({ store, graph, node }: NodeInspectorProps) {
  const definition = nodeRegistry.get(node.type);
  const compiled = useMemo(() => compileGraph(graph), [graph]);
  if (!definition) return <div className="inspector-empty">Unknown node type “{node.type}”.</div>;

  const Icon = definition.icon;
  const groups = definition.paramGroups ?? [
    { label: 'Settings', params: definition.params.map((p) => p.id) },
  ];
  const showDomain =
    Boolean(definition.createAudio) &&
    !definition.voiceSource &&
    !definition.domainParam &&
    !definition.domainLocked;

  return (
    <article
      className="inspector-node"
      data-testid="inspector-node"
      aria-label={`${definition.label} settings`}
    >
      <header className="inspector-header">
        <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
        <div className="inspector-header-text">
          <NameField store={store} node={node} definition={definition} />
          <div className="inspector-muted">{definition.label}</div>
        </div>
      </header>

      {showDomain && <DomainControl store={store} node={node} compiled={compiled} />}
      {node.type === 'scope' && (
        <button
          type="button"
          className="inspector-button"
          data-testid="inspector-scope-open"
          onClick={() => useUiStore.getState().showBottomPanelView('scope')}
        >
          <SquareActivity size={14} aria-hidden="true" />
          Open in Scope panel
        </button>
      )}

      {definition.params.length > 0 &&
        groups.map((group) => (
          <section key={group.label} className="inspector-section" aria-label={group.label}>
            <h3 className="inspector-section-title">{group.label}</h3>
            <ul className="inspector-list">
              {group.params.map((id) => {
                const spec = definition.params.find((p) => p.id === id);
                return spec ? (
                  <ParamRow
                    key={id}
                    store={store}
                    graph={graph}
                    node={node}
                    definition={definition}
                    spec={spec}
                  />
                ) : null;
              })}
            </ul>
          </section>
        ))}

      {definition.inputs.length + definition.outputs.length > 0 && (
        <section className="inspector-section" aria-label="Connections">
          <h3 className="inspector-section-title">Connections</h3>
          <ul className="inspector-list">
            <PortConnections
              store={store}
              graph={graph}
              node={node}
              ports={definition.inputs}
              direction="input"
            />
            <PortConnections
              store={store}
              graph={graph}
              node={node}
              ports={definition.outputs}
              direction="output"
            />
          </ul>
        </section>
      )}
    </article>
  );
}

function EdgeInspector({
  store,
  graph,
  edge,
}: {
  store: PatchStore;
  graph: Graph;
  edge: GraphEdge;
}) {
  return (
    <article className="inspector-node" data-testid="inspector-wire" aria-label="Wire settings">
      <header className="inspector-header">
        <h2 className="inspector-title">Wire</h2>
      </header>
      <section className="inspector-section">
        <h3 className="inspector-section-title">From</h3>
        <ul className="inspector-list">
          <EdgeRow store={store} graph={graph} edge={edge} other="source" />
        </ul>
      </section>
      <section className="inspector-section">
        <h3 className="inspector-section-title">To</h3>
        <ul className="inspector-list">
          <EdgeRow store={store} graph={graph} edge={edge} other="target" />
        </ul>
      </section>
    </article>
  );
}

function Empty() {
  return (
    <div className="empty-state" data-testid="inspector-empty">
      <SlidersHorizontal size={28} strokeWidth={1.5} aria-hidden="true" />
      <div>Nothing selected</div>
      <div className="empty-state-hint">Select a node or wire to edit its settings here.</div>
    </div>
  );
}

function SelectionInspector({ store }: { store: PatchStore }) {
  const selection = useStore(store, (s) => s.selection);
  const graph = useStore(store, (s) => s.doc.graph);
  if (selection.nodes.length === 1) {
    const node = graph.nodes.find((n) => n.id === selection.nodes[0]);
    if (node) return <NodeInspector key={node.id} store={store} graph={graph} node={node} />;
  }
  if (selection.nodes.length > 1) {
    return (
      <div className="inspector-empty" data-testid="inspector-multiple">
        {selection.nodes.length} nodes selected. Select one to edit its settings.
      </div>
    );
  }
  if (selection.edges.length === 1) {
    const edge = graph.edges.find((e) => e.id === selection.edges[0]);
    if (edge) return <EdgeInspector store={store} graph={graph} edge={edge} />;
  }
  return <Empty />;
}

/** Right-sidebar Inspector tab: edits the selected node or wire in the active patch. */
export function InspectorPanel() {
  const store = useOptionalPatchStore();
  return (
    <div className="inspector" data-testid="inspector">
      {store ? <SelectionInspector store={store} /> : <Empty />}
    </div>
  );
}
