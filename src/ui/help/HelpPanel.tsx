import { useMemo } from 'react';
import { useStore } from 'zustand';
import { compileGraph } from '@/audio/compiler';
import { formatParamValue, isModulatable, modulationAmountSpec } from '@/model/params';
import { PORT_TYPE_LABELS, canConnectTypes } from '@/model/ports';
import {
  PORT_TYPES,
  type Graph,
  type GraphEdge,
  type GraphNode,
  type ParamSpec,
  type PortRef,
  type PortSpec,
  type PortType,
} from '@/model/types';
import { nodeRegistry } from '@/nodes/registry';
import type { NodeDefinition } from '@/nodes/types';
import type { PatchStore } from '@/state/patchStore';
import { useOptionalPatchStore } from '@/state/patchStores';
import './help.css';

const PORT_TYPE_MEANINGS: Record<PortType, string> = {
  audio: 'Sound-rate signals: what you hear, and FM modulators.',
  control: 'Slower modulation: envelopes, velocity, constants.',
  gate: 'On/off signals: high while a key is held.',
  pitch: 'A frequency in Hz, from Voices to operators.',
  notes: 'Note events (not a signal): Keyboard → Chord/Arp → Voices.',
};

function Socket({ type }: { type: PortType }) {
  return <span className={`help-socket port-${type}`} aria-hidden="true" />;
}

const nodeName = (graph: Graph, id: string) => {
  const node = graph.nodes.find((n) => n.id === id);
  const definition = node && nodeRegistry.get(node.type);
  return node?.label ?? definition?.label ?? id;
};

const portName = (graph: Graph, ref: PortRef, direction: 'input' | 'output') => {
  const node = graph.nodes.find((n) => n.id === ref.node);
  const ports = node && nodeRegistry.getPorts(node.type);
  const list = direction === 'input' ? ports?.inputs : ports?.outputs;
  return list?.find((p) => p.id === ref.port)?.label ?? ref.port;
};

const endpoint = (graph: Graph, ref: PortRef, direction: 'input' | 'output') =>
  `${nodeName(graph, ref.node)} › ${portName(graph, ref, direction)}`;

/** "depth 900 Hz" for edges into parameter sockets; null for plain signal wires. */
function depthText(graph: Graph, edge: GraphEdge): string | null {
  const target = graph.nodes.find((n) => n.id === edge.target.node);
  const spec = target && nodeRegistry.getAmountSpec(target.type, edge.target.port);
  return spec ? `depth ${formatParamValue(spec, edge.amount ?? spec.default)}` : null;
}

interface ConnectionsProps {
  graph: Graph;
  node: GraphNode;
  port: string;
  direction: 'input' | 'output';
}

function Connections({ graph, node, port, direction }: ConnectionsProps) {
  const edges = graph.edges.filter((e) =>
    direction === 'input'
      ? e.target.node === node.id && e.target.port === port
      : e.source.node === node.id && e.source.port === port,
  );
  if (!edges.length) return <div className="help-connection is-empty">Not connected</div>;
  return (
    <>
      {edges.map((edge) => {
        const depth = direction === 'input' ? depthText(graph, edge) : null;
        return (
          <div key={edge.id} className="help-connection">
            {direction === 'input'
              ? `← ${endpoint(graph, edge.source, 'output')}`
              : `→ ${endpoint(graph, edge.target, 'input')}`}
            {depth && <span className="help-depth"> ({depth})</span>}
          </div>
        );
      })}
    </>
  );
}

interface PortItemProps {
  graph: Graph;
  node: GraphNode;
  port: PortSpec;
  text: string | undefined;
  direction: 'input' | 'output';
}

function PortItem({ graph, node, port, text, direction }: PortItemProps) {
  return (
    <li className="help-item" data-testid={`help-${direction}-${port.id}`}>
      <div className="help-item-title">
        <Socket type={port.type} />
        <span className="help-item-name">{port.label}</span>
        <span className="help-item-meta">{PORT_TYPE_LABELS[port.type]}</span>
      </div>
      {text && <p className="help-text">{text}</p>}
      <Connections graph={graph} node={node} port={port.id} direction={direction} />
    </li>
  );
}

function rangeText(spec: ParamSpec): string | null {
  if (spec.kind !== 'number') return null;
  const f = (v: number) => formatParamValue(spec, v);
  return `${f(spec.min)} – ${f(spec.max)} · default ${f(spec.default)}`;
}

interface ParamItemProps {
  graph: Graph;
  node: GraphNode;
  spec: ParamSpec;
  definition: NodeDefinition;
}

function ParamItem({ graph, node, spec, definition }: ParamItemProps) {
  const value = node.params[spec.id] ?? spec.default;
  const text = definition.help.params?.[spec.id] ?? spec.description;
  const options = spec.kind === 'enum' ? definition.help.options?.[spec.id] : undefined;
  const range = rangeText(spec);
  return (
    <li className="help-item" data-testid={`help-param-${spec.id}`}>
      <div className="help-item-title">
        {isModulatable(spec) && <Socket type="control" />}
        <span className="help-item-name">{spec.label}</span>
        <span className="help-item-value">{formatParamValue(spec, value)}</span>
      </div>
      {text && <p className="help-text">{text}</p>}
      {range && <div className="help-meta">{range}</div>}
      {spec.kind === 'enum' && (
        <ul className="help-options">
          {spec.options.map((option) => {
            const current = option.value === value;
            return (
              <li
                key={option.value}
                className={current ? 'is-current' : undefined}
                aria-current={current ? 'true' : undefined}
              >
                <span className="help-option-name">{option.label}</span>
                {options?.[option.value] && <span>: {options[option.value]}</span>}
              </li>
            );
          })}
        </ul>
      )}
      {isModulatable(spec) && (
        <>
          <div className="help-meta">
            Modulatable: wired signals add to it (depth up to ±
            {formatParamValue(spec, modulationAmountSpec(spec).max)}).
          </div>
          <Connections graph={graph} node={node} port={spec.id} direction="input" />
        </>
      )}
    </li>
  );
}

function domainBadge(graph: Graph, node: GraphNode, definition: NodeDefinition) {
  if (!definition.createAudio) return null;
  return compileGraph(graph).nodes.get(node.id)?.domain === 'voice'
    ? { text: 'Per voice', title: 'Downstream of Voices: copied once for every voice.' }
    : { text: 'Shared', title: 'One copy, shared by all voices.' };
}

function NodeHelp({ graph, node }: { graph: Graph; node: GraphNode }) {
  const definition = nodeRegistry.get(node.type);
  const badge = useMemo(
    () => (definition ? domainBadge(graph, node, definition) : null),
    [graph, node, definition],
  );
  if (!definition) return <div className="help-empty">Unknown node type “{node.type}”.</div>;

  const { help } = definition;
  const Icon = definition.icon;
  const unbuilt =
    !definition.createAudio &&
    !definition.noteSource &&
    !definition.createNoteProcessor &&
    definition.view !== 'comment';

  return (
    <article className="help-node" data-testid="node-help" aria-label={`${definition.label} help`}>
      <header className="help-node-header">
        <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
        <div>
          <h2 className="help-node-title">{node.label ?? definition.label}</h2>
          {node.label && <div className="help-meta">{definition.label}</div>}
        </div>
      </header>
      {(unbuilt || badge) && (
        <div className="help-badges">
          {unbuilt && (
            <span className="help-badge is-warning" data-testid="help-unbuilt">
              No sound yet: coming in a later phase
            </span>
          )}
          {badge && (
            <span className="help-badge" title={badge.title} data-testid="help-domain">
              {badge.text}
            </span>
          )}
        </div>
      )}
      <p className="help-summary">{help.summary}</p>

      {definition.inputs.length > 0 && (
        <section>
          <h3 className="help-section-title">Inputs</h3>
          <ul className="help-list">
            {definition.inputs.map((port) => (
              <PortItem
                key={port.id}
                graph={graph}
                node={node}
                port={port}
                text={help.inputs?.[port.id]}
                direction="input"
              />
            ))}
          </ul>
        </section>
      )}
      {definition.outputs.length > 0 && (
        <section>
          <h3 className="help-section-title">Outputs</h3>
          <ul className="help-list">
            {definition.outputs.map((port) => (
              <PortItem
                key={port.id}
                graph={graph}
                node={node}
                port={port}
                text={help.outputs?.[port.id]}
                direction="output"
              />
            ))}
          </ul>
        </section>
      )}
      {definition.params.length > 0 && (
        <section>
          <h3 className="help-section-title">Settings</h3>
          <ul className="help-list">
            {definition.params.map((spec) => (
              <ParamItem
                key={spec.id}
                graph={graph}
                node={node}
                spec={spec}
                definition={definition}
              />
            ))}
          </ul>
        </section>
      )}
      {help.tips && help.tips.length > 0 && (
        <section>
          <h3 className="help-section-title">Tips</h3>
          <ul className="help-tips">
            {help.tips.map((tip) => (
              <li key={tip}>{tip}</li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}

function EdgeHelp({ graph, edge }: { graph: Graph; edge: GraphEdge }) {
  const source = graph.nodes.find((n) => n.id === edge.source.node);
  const sourcePort =
    source && nodeRegistry.getPorts(source.type)?.outputs.find((p) => p.id === edge.source.port);
  const depth = depthText(graph, edge);
  return (
    <article className="help-node" data-testid="edge-help" aria-label="Wire help">
      <h2 className="help-node-title">Wire</h2>
      <p className="help-summary">
        {sourcePort && <Socket type={sourcePort.type} />} {endpoint(graph, edge.source, 'output')} →{' '}
        {endpoint(graph, edge.target, 'input')}
      </p>
      {depth ? (
        <p className="help-text">
          A modulation wire: the source’s signal × the depth is added to{' '}
          {portName(graph, edge.target, 'input')}. Current {depth}; drag the pill on the wire to
          change it (negative values invert the modulation).
        </p>
      ) : (
        <p className="help-text">Carries the signal as it is. Press Delete to remove the wire.</p>
      )}
    </article>
  );
}

/** Shown when nothing is selected: how patching works. */
function Guide() {
  return (
    <article className="help-node" data-testid="help-guide" aria-label="Patching guide">
      <h2 className="help-node-title">Patching basics</h2>
      <p className="help-summary">
        Select a node or wire to see what each socket and setting does. A few basics:
      </p>
      <ul className="help-tips">
        <li>Add nodes from the palette on the left (click, or drag onto the canvas).</li>
        <li>
          Drag from an output socket (right side of a node) to an input (left side) to connect them.
          Invalid connections are refused with a reason.
        </li>
        <li>
          To play notes: Keyboard → Voices → operators. Adding Voices brings a wired Keyboard; play
          the piano in the bottom panel.
        </li>
        <li>
          Sockets beside knobs are modulation inputs: their wires are dashed, and the pill on the
          wire sets how much the signal moves that knob.
        </li>
        <li>Save, open, import and export patches from the toolbar above the canvas.</li>
      </ul>
      <h3 className="help-section-title">Socket colours</h3>
      <ul className="help-list">
        {PORT_TYPES.map((type) => (
          <li key={type} className="help-item" data-testid={`help-port-type-${type}`}>
            <div className="help-item-title">
              <Socket type={type} />
              <span className="help-item-name">{PORT_TYPE_LABELS[type]}</span>
            </div>
            <p className="help-text">{PORT_TYPE_MEANINGS[type]}</p>
            <div className="help-meta">
              Connects to:{' '}
              {PORT_TYPES.filter((t) => canConnectTypes(type, t))
                .map((t) => PORT_TYPE_LABELS[t])
                .join(', ')}
            </div>
          </li>
        ))}
      </ul>
    </article>
  );
}

function SelectionHelp({ store }: { store: PatchStore }) {
  const selection = useStore(store, (s) => s.selection);
  const graph = useStore(store, (s) => s.doc.graph);
  if (selection.nodes.length === 1) {
    const node = graph.nodes.find((n) => n.id === selection.nodes[0]);
    if (node) return <NodeHelp graph={graph} node={node} />;
  }
  if (selection.nodes.length > 1) {
    return (
      <div className="help-empty" data-testid="help-multiple">
        {selection.nodes.length} nodes selected. Select one to see its help.
      </div>
    );
  }
  if (selection.edges.length === 1) {
    const edge = graph.edges.find((e) => e.id === selection.edges[0]);
    if (edge) return <EdgeHelp graph={graph} edge={edge} />;
  }
  return <Guide />;
}

/** Right-sidebar Help tab: follows the selection in the active patch. */
export function HelpPanel() {
  const store = useOptionalPatchStore();
  return (
    <div className="help-panel" data-testid="help-panel">
      {store ? <SelectionHelp store={store} /> : <Guide />}
    </div>
  );
}
