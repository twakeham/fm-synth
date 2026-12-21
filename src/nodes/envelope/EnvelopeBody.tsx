import { useRef, useState, type PointerEvent } from 'react';
import { numberParam } from '@/audio/params';
import { formatParamValue } from '@/model/params';
import { usePatchStoreApi } from '@/state/patchStores';
import type { NodeBodyProps } from '../types';
import {
  GRAPH_HEIGHT,
  GRAPH_WIDTH,
  adsrPath,
  dragAdsrHandle,
  handleDefaults,
  handlePosition,
  layoutAdsr,
  type AdsrHandle,
  type AdsrValues,
} from './graph';
import { ATTACK, DECAY, RELEASE, SUSTAIN } from './params';
import './envelope.css';

const HANDLES: readonly AdsrHandle[] = ['attack', 'decay', 'release'];
const HANDLE_LABELS: Record<AdsrHandle, string> = {
  attack: 'Attack',
  decay: 'Decay / Sustain',
  release: 'Release',
};

function readout(handle: AdsrHandle, v: AdsrValues): string {
  switch (handle) {
    case 'attack':
      return `Attack ${formatParamValue(ATTACK, v.attack)}`;
    case 'decay':
      return `Decay ${formatParamValue(DECAY, v.decay)} · Sustain ${formatParamValue(SUSTAIN, v.sustain)}`;
    case 'release':
      return `Release ${formatParamValue(RELEASE, v.release)}`;
  }
}

interface Drag {
  handle: AdsrHandle;
  /** Values so far: each move applies its delta to these, so Shift can be toggled mid-drag. */
  values: AdsrValues;
  x: number;
  y: number;
}

/**
 * ADSR graph with draggable handles: Attack (time), Decay/Sustain (time and
 * level) and Release (time). Shift drags finely; double-click resets.
 */
export function EnvelopeBody({ nodeId, node }: NodeBodyProps) {
  const store = usePatchStoreApi();
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<Drag | null>(null);
  const [active, setActive] = useState<AdsrHandle | null>(null);
  const [hover, setHover] = useState<AdsrHandle | null>(null);

  const values: AdsrValues = {
    attack: numberParam(node.params['attack'], ATTACK.default),
    decay: numberParam(node.params['decay'], DECAY.default),
    sustain: numberParam(node.params['sustain'], SUSTAIN.default),
    release: numberParam(node.params['release'], RELEASE.default),
  };
  const curve = node.params['curve'] === 'linear' ? 'linear' : 'exponential';
  const layout = layoutAdsr(values);

  const apply = (next: Partial<AdsrValues>) => {
    const { setParam } = store.getState();
    for (const [id, value] of Object.entries(next)) {
      if (value !== values[id as keyof AdsrValues]) setParam(nodeId, id, value);
    }
  };

  /** Pointer position in graph units; the node may be zoomed by the canvas. */
  const toGraph = (event: PointerEvent) => {
    const rect = svgRef.current!.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) * GRAPH_WIDTH) / (rect.width || GRAPH_WIDTH),
      y: ((event.clientY - rect.top) * GRAPH_HEIGHT) / (rect.height || GRAPH_HEIGHT),
    };
  };

  const onPointerDown = (handle: AdsrHandle) => (event: PointerEvent<SVGGElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    drag.current = { handle, values, ...toGraph(event) };
    setActive(handle);
  };

  const onPointerMove = (event: PointerEvent<SVGGElement>) => {
    const current = drag.current;
    if (!current) return;
    const { x, y } = toGraph(event);
    const change = dragAdsrHandle(
      current.handle,
      current.values,
      x - current.x,
      y - current.y,
      event.shiftKey,
    );
    drag.current = { ...current, values: { ...current.values, ...change }, x, y };
    apply(change);
  };

  const endDrag = (event: PointerEvent<SVGGElement>) => {
    if (!drag.current) return;
    drag.current = null;
    setActive(null);
    event.currentTarget.releasePointerCapture?.(event.pointerId);
  };

  const shown = active ?? hover;
  const path = adsrPath(layout, curve);

  return (
    <div className="envelope-body nodrag nopan">
      <svg
        ref={svgRef}
        className="envelope-graph"
        viewBox={`0 0 ${GRAPH_WIDTH} ${GRAPH_HEIGHT}`}
        width="100%"
        data-testid="envelope-graph"
        role="img"
        aria-label={`Envelope: ${readout('attack', values)}, ${readout('decay', values)}, ${readout('release', values)}`}
      >
        <path className="envelope-fill" d={`${path} L ${layout.start.x} ${layout.end.y} Z`} />
        <path className="envelope-line" d={path} />
        <line
          className="envelope-sustain-guide"
          x1={layout.sustainStart.x}
          x2={layout.sustainEnd.x}
          y1={layout.sustainStart.y}
          y2={layout.sustainEnd.y}
        />
        {HANDLES.map((handle) => {
          const p = handlePosition(layout, handle);
          return (
            <g
              key={handle}
              className={`envelope-handle${shown === handle ? ' is-active' : ''}`}
              data-testid={`envelope-handle-${handle}`}
              aria-label={HANDLE_LABELS[handle]}
              transform={`translate(${p.x} ${p.y})`}
              onPointerDown={onPointerDown(handle)}
              onPointerMove={onPointerMove}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              onPointerEnter={() => setHover(handle)}
              onPointerLeave={() => setHover(null)}
              onDoubleClick={(e) => {
                e.stopPropagation();
                apply(handleDefaults(handle));
              }}
            >
              <title>{`${HANDLE_LABELS[handle]} (drag; Shift for fine; double-click to reset)`}</title>
              <circle className="envelope-handle-hit" r={8} />
              <circle className="envelope-handle-dot" r={4} />
            </g>
          );
        })}
      </svg>
      <div className="envelope-readout" data-testid="envelope-readout">
        {shown ? readout(shown, values) : '\u00a0'}
      </div>
    </div>
  );
}
