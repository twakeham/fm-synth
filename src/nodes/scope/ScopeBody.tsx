import { useMemo } from 'react';
import { numberParam } from '@/audio/params';
import type { NodeBodyProps } from '../types';
import { SCOPE_CHANNELS, scopeInputId } from './audio';
import { ScopeDisplay } from './ScopeDisplay';

const ALL_CHANNELS = Array.from({ length: SCOPE_CHANNELS }, (_, i) => i);
const NODE_DISPLAY_HEIGHT = 110;

/** The Scope node's inline display, driven by the node's own View/Range/Time params. */
export function ScopeBody({ nodeId, node, connectedInputs }: NodeBodyProps) {
  const connected = useMemo(
    () => ALL_CHANNELS.filter((ch) => connectedInputs.has(scopeInputId(ch))),
    [connectedInputs],
  );
  return (
    <div className="scope-body">
      <ScopeDisplay
        nodeId={nodeId}
        mode={node.params['mode'] === 'spectrum' ? 'spectrum' : 'scope'}
        range={Number(node.params['range']) > 0 ? Number(node.params['range']) : 1}
        windowMs={numberParam(node.params['window'], 10)}
        connected={connected}
        height={NODE_DISPLAY_HEIGHT}
      />
    </div>
  );
}
