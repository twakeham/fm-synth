import { Handle, Position, type NodeProps } from '@xyflow/react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { memo, useMemo } from 'react';
import { isModulatable } from '@/model/params';
import type { ParamSpec, ParamValue, PortSpec } from '@/model/types';
import { nodeRegistry } from '@/nodes/registry';
import { usePatch, usePatchStoreApi } from '@/state/patchStores';
import { useUiStore } from '@/state/uiStore';
import { Knob } from '@/ui/controls/Knob';
import type { SynthFlowNode } from './flowAdapter';

function portTitle(port: PortSpec): string {
  const accepts = port.accepts?.length ? `, also accepts ${port.accepts.join('/')}` : '';
  return `${port.label} (${port.type}${port.feedback ? ', feedback' : ''}${accepts})`;
}

interface ParamControlProps {
  spec: ParamSpec;
  value: ParamValue;
  label: string;
  onChange: (value: ParamValue) => void;
}

function ParamControl({ spec, value, label, onChange }: ParamControlProps) {
  switch (spec.kind) {
    case 'number':
      return <Knob spec={spec} value={Number(value)} label={label} onChange={onChange} size={18} />;
    case 'enum':
      return (
        <select
          className="param-select nodrag"
          aria-label={label}
          value={String(value)}
          onChange={(e) => onChange(e.target.value)}
        >
          {spec.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      );
    case 'boolean':
      return (
        <input
          type="checkbox"
          className="param-toggle nodrag"
          aria-label={label}
          checked={Boolean(value)}
          onChange={(e) => onChange(e.target.checked)}
        />
      );
  }
}

export const SynthNode = memo(function SynthNode({ id, data, selected }: NodeProps<SynthFlowNode>) {
  const store = usePatchStoreApi();
  const highlighted = useUiStore((s) => s.highlightedNodeId === id);
  const { node } = data;
  const definition = nodeRegistry.get(node.type);
  // A string key keeps the selector stable so unrelated graph edits don't re-render.
  const connectedKey = usePatch((s) =>
    s.doc.graph.edges
      .filter((e) => e.target.node === id)
      .map((e) => e.target.port)
      .sort()
      .join('\n'),
  );
  const connectedInputs = useMemo(
    () => new Set(connectedKey ? connectedKey.split('\n') : []),
    [connectedKey],
  );

  if (!definition) {
    return <div className="synth-node is-unknown">Unknown node type “{node.type}”</div>;
  }

  const Icon = definition.icon;
  const Body = definition.Body;
  const title = node.label ?? definition.label;
  const portRows = Math.max(definition.inputs.length, definition.outputs.length);
  const bodyHidden = node.data?.['bodyHidden'] === true;
  const bodyLabel = definition.bodyLabel ?? 'display';

  return (
    <div
      className={`synth-node category-${definition.category} type-${node.type}${selected ? ' is-selected' : ''}${highlighted ? ' is-highlighted' : ''}`}
      style={definition.width ? { width: definition.width } : undefined}
      data-testid={`node-${node.type}`}
      data-node-id={id}
    >
      <div className="synth-node-header">
        <Icon size={14} strokeWidth={1.75} aria-hidden="true" />
        <span className="synth-node-title">{title}</span>
        {Body && (
          <button
            type="button"
            className="node-body-toggle nodrag"
            aria-label={`${bodyHidden ? 'Show' : 'Hide'} ${bodyLabel}`}
            aria-expanded={!bodyHidden}
            title={`${bodyHidden ? 'Show' : 'Hide'} ${bodyLabel}`}
            data-testid="node-body-toggle"
            onClick={() => store.getState().setNodeData(id, { bodyHidden: !bodyHidden })}
          >
            {bodyHidden ? (
              <ChevronDown size={14} aria-hidden="true" />
            ) : (
              <ChevronUp size={14} aria-hidden="true" />
            )}
          </button>
        )}
      </div>

      {portRows > 0 && (
        <div className="synth-node-section">
          {Array.from({ length: portRows }, (_, i) => {
            const input = definition.inputs[i];
            const output = definition.outputs[i];
            return (
              <div className="node-row" key={i}>
                {input && (
                  <>
                    <Handle
                      type="target"
                      position={Position.Left}
                      id={input.id}
                      className={`port-handle port-${input.type}`}
                      title={portTitle(input)}
                    />
                    <span className="port-label">{input.label}</span>
                  </>
                )}
                {output && (
                  <>
                    <span className="port-label port-label-out">{output.label}</span>
                    <Handle
                      type="source"
                      position={Position.Right}
                      id={output.id}
                      className={`port-handle port-${output.type}`}
                      title={portTitle(output)}
                    />
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}

      {definition.params.length > 0 && (
        <div className="synth-node-section">
          {definition.params.map((spec) => (
            <div className="node-row param-row" key={spec.id}>
              {isModulatable(spec) && (
                <Handle
                  type="target"
                  position={Position.Left}
                  id={spec.id}
                  className="port-handle port-control port-param"
                  title={`${spec.label} modulation (control${spec.feedback ? ', feedback' : ''})`}
                />
              )}
              <span className="param-label">{spec.label}</span>
              <ParamControl
                spec={spec}
                value={node.params[spec.id] ?? spec.default}
                label={`${title} ${spec.label}`}
                onChange={(value) => store.getState().setParam(id, spec.id, value)}
              />
            </div>
          ))}
        </div>
      )}

      {Body && !bodyHidden && <Body nodeId={id} node={node} connectedInputs={connectedInputs} />}
    </div>
  );
});
