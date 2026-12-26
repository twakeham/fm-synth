import {
  Background,
  BackgroundVariant,
  ControlButton,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Connection,
  type Edge,
  type EdgeTypes,
  type NodeTypes,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { Magnet, Map as MapIcon } from 'lucide-react';
import { useCallback, useEffect, useRef, type DragEvent } from 'react';
import type { XY } from '@/model/types';
import { nodeRegistry } from '@/nodes/registry';
import { usePatchStoreApi } from '@/state/patchStores';
import { GRID_SIZE, useUiStore } from '@/state/uiStore';
import { CommentNode } from './CommentNode';
import { ConnectionLine } from './ConnectionLine';
import { NODE_DRAG_MIME, setEditorApi } from './editorBridge';
import { connectionToRequest, type SynthFlowNode, type TypedFlowEdge } from './flowAdapter';
import {
  NODE_WIDTH,
  estimateNodeSize,
  findFreePosition,
  scrollIntoView,
  snapPosition,
} from './geometry';
import { SynthNode } from './SynthNode';
import { TypedEdge } from './TypedEdge';
import { useFlowElements } from './useFlowElements';
import './graph.css';

const nodeTypes = { synth: SynthNode, comment: CommentNode } satisfies NodeTypes;
const edgeTypes = { typed: TypedEdge } satisfies EdgeTypes;
const DEFAULT_VIEWPORT = { x: 0, y: 0, zoom: 1 };
const DELETE_KEYS = ['Delete', 'Backspace'];
const SNAP_GRID: [number, number] = [GRID_SIZE, GRID_SIZE];
/** Offset so a dropped node's header lands under the cursor. */
const DROP_OFFSET: XY = { x: 90, y: 14 };

function FlowEditor() {
  const store = usePatchStoreApi();
  const { nodes, edges, onNodesChange, onEdgesChange } = useFlowElements(store);
  const snapToGrid = useUiStore((s) => s.snapToGrid);
  const showMinimap = useUiStore((s) => s.showMinimap);
  const toggleSnapToGrid = useUiStore((s) => s.toggleSnapToGrid);
  const toggleMinimap = useUiStore((s) => s.toggleMinimap);
  const { screenToFlowPosition, getNode, getNodes, getViewport, setViewport, setCenter } =
    useReactFlow<SynthFlowNode, TypedFlowEdge>();
  const wrapperRef = useRef<HTMLDivElement>(null);

  const placeNode = useCallback(
    (type: string, position: XY) => {
      const state = store.getState();
      const result = state.addNode(type, snapPosition(position, useUiStore.getState().snapToGrid));
      if (result.ok) state.setSelection({ nodes: [result.id], edges: [] });
      return result;
    },
    [store],
  );

  useEffect(() => {
    setEditorApi({
      addNodeAtCenter: (type) => {
        const definition = nodeRegistry.get(type);
        const rect = wrapperRef.current?.getBoundingClientRect();
        if (!definition || !rect) return placeNode(type, { x: 0, y: 0 });
        const topLeft = screenToFlowPosition({ x: rect.left, y: rect.top });
        const bottomRight = screenToFlowPosition({ x: rect.right, y: rect.bottom });
        const visible = {
          ...topLeft,
          width: bottomRight.x - topLeft.x,
          height: bottomRight.y - topLeft.y,
        };
        const size = estimateNodeSize(definition);
        // A companion added alongside (Voices brings a Keyboard) is placed and revealed with it.
        const companion = definition.companion;
        const partner =
          companion && !store.getState().doc.graph.nodes.some((n) => n.type === companion.type)
            ? nodeRegistry.get(companion.type)
            : undefined;
        const partnerSize = partner ? estimateNodeSize(partner) : null;
        const off = partner && companion ? companion.offset : { x: 0, y: 0 };
        const left = Math.min(0, off.x);
        const top = Math.min(0, off.y);
        const block = partnerSize
          ? {
              width: Math.max(size.width, off.x + partnerSize.width) - left,
              height: Math.max(size.height, off.y + partnerSize.height) - top,
            }
          : size;
        const obstacles = getNodes().map((n) => ({
          ...n.position,
          width: n.measured?.width ?? NODE_WIDTH,
          height: n.measured?.height ?? NODE_WIDTH,
        }));
        // Keep new nodes out from under the minimap and zoom controls.
        for (const overlay of wrapperRef.current?.querySelectorAll(
          '.react-flow__minimap, .react-flow__controls',
        ) ?? []) {
          const r = overlay.getBoundingClientRect();
          const a = screenToFlowPosition({ x: r.left, y: r.top });
          const b = screenToFlowPosition({ x: r.right, y: r.bottom });
          obstacles.push({ ...a, width: b.x - a.x, height: b.y - a.y });
        }
        const desired = {
          x: visible.x + (visible.width - block.width) / 2,
          y: visible.y + (visible.height - block.height) / 2,
        };
        const spot = findFreePosition(desired, block, obstacles, { bounds: visible });
        const position = { x: spot.x - left, y: spot.y - top };
        const result = placeNode(type, position);
        // No free spot in view: pan just enough to bring the new node(s) fully into view.
        const shift = scrollIntoView(visible, { ...spot, ...block }, GRID_SIZE);
        if (result.ok && (shift.x !== 0 || shift.y !== 0)) {
          const viewport = getViewport();
          void setViewport({
            x: viewport.x + shift.x * viewport.zoom,
            y: viewport.y + shift.y * viewport.zoom,
            zoom: viewport.zoom,
          });
        }
        return result;
      },
      revealNode: (id) => {
        const node = getNode(id);
        if (!node) return;
        const width = node.measured?.width ?? NODE_WIDTH;
        const height = node.measured?.height ?? NODE_WIDTH;
        void setCenter(node.position.x + width / 2, node.position.y + height / 2, {
          zoom: getViewport().zoom,
          duration: 200,
        });
      },
    });
    return () => setEditorApi(null);
  }, [
    getNode,
    getNodes,
    getViewport,
    placeNode,
    screenToFlowPosition,
    setCenter,
    setViewport,
    store,
  ]);

  const isValidConnection = useCallback(
    (connection: Connection | Edge) => {
      const request = connectionToRequest(connection);
      return request !== null && store.getState().validate(request).ok;
    },
    [store],
  );

  const onConnect = useCallback(
    (connection: Connection) => {
      const request = connectionToRequest(connection);
      if (request) store.getState().connect(request);
    },
    [store],
  );

  const onDragOver = (event: DragEvent<HTMLDivElement>) => {
    if (!event.dataTransfer.types.includes(NODE_DRAG_MIME)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    const type = event.dataTransfer.getData(NODE_DRAG_MIME);
    if (!type) return;
    event.preventDefault();
    const point = screenToFlowPosition({ x: event.clientX, y: event.clientY });
    placeNode(type, { x: point.x - DROP_OFFSET.x, y: point.y - DROP_OFFSET.y });
  };

  return (
    <div
      ref={wrapperRef}
      className="graph-canvas"
      data-testid="graph-canvas"
      onDragOver={onDragOver}
      onDrop={onDrop}
    >
      <ReactFlow<SynthFlowNode, TypedFlowEdge>
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        isValidConnection={isValidConnection}
        connectionLineComponent={ConnectionLine}
        defaultViewport={store.getState().viewport ?? DEFAULT_VIEWPORT}
        onMoveEnd={(_, viewport) => store.getState().setViewport(viewport)}
        snapToGrid={snapToGrid}
        snapGrid={SNAP_GRID}
        deleteKeyCode={DELETE_KEYS}
        multiSelectionKeyCode="Shift"
        minZoom={0.2}
        maxZoom={2}
        forceColorMode="dark"
        attributionPosition="top-right"
      >
        <Background variant={BackgroundVariant.Dots} gap={GRID_SIZE} size={1} />
        <Controls showInteractive={false} position="bottom-left">
          <ControlButton
            onClick={toggleSnapToGrid}
            title="Snap to grid"
            aria-label="Snap to grid"
            aria-pressed={snapToGrid}
            className={snapToGrid ? 'is-active' : ''}
            data-testid="toggle-snap"
          >
            <Magnet size={14} aria-hidden="true" />
          </ControlButton>
          <ControlButton
            onClick={toggleMinimap}
            title="Minimap"
            aria-label="Minimap"
            aria-pressed={showMinimap}
            className={showMinimap ? 'is-active' : ''}
            data-testid="toggle-minimap"
          >
            <MapIcon size={14} aria-hidden="true" />
          </ControlButton>
        </Controls>
        {showMinimap && (
          <MiniMap
            pannable
            zoomable
            position="bottom-right"
            nodeBorderRadius={6}
            data-testid="minimap"
          />
        )}
      </ReactFlow>
    </div>
  );
}

/** The node-graph editor for the patch in the surrounding PatchStoreContext. */
export function GraphCanvas() {
  return (
    <ReactFlowProvider>
      <FlowEditor />
    </ReactFlowProvider>
  );
}
