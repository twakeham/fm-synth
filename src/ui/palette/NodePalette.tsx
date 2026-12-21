import { Search } from 'lucide-react';
import { useMemo, useState, useSyncExternalStore, type DragEvent } from 'react';
import { emptyGraph } from '@/model/graph';
import { nodeRegistry } from '@/nodes/registry';
import { NODE_CATEGORIES, type NodeDefinition } from '@/nodes/types';
import { canAddNodeType } from '@/state/patchStore';
import { useOptionalPatchStore } from '@/state/patchStores';
import { NODE_DRAG_MIME, getEditorApi } from '@/ui/graph/editorBridge';
import { filterDefinitions } from './filterDefinitions';
import './palette.css';

const EMPTY_GRAPH = emptyGraph();
const noopSubscribe = () => () => {};

interface PaletteItemProps {
  definition: NodeDefinition;
  disabledReason: string | null;
}

function PaletteItem({ definition, disabledReason }: PaletteItemProps) {
  const Icon = definition.icon;
  const onDragStart = (event: DragEvent<HTMLButtonElement>) => {
    event.dataTransfer.setData(NODE_DRAG_MIME, definition.type);
    event.dataTransfer.setData('text/plain', definition.label);
    event.dataTransfer.effectAllowed = 'copy';
  };
  return (
    <li>
      <button
        type="button"
        className="palette-item"
        draggable={disabledReason === null}
        disabled={disabledReason !== null}
        title={disabledReason ?? `${definition.description}\nDrag onto the canvas or click to add.`}
        data-testid={`palette-item-${definition.type}`}
        onDragStart={onDragStart}
        onClick={() => getEditorApi()?.addNodeAtCenter(definition.type)}
      >
        <Icon size={15} strokeWidth={1.75} aria-hidden="true" />
        <span className="palette-item-label">{definition.label}</span>
      </button>
    </li>
  );
}

export function NodePalette() {
  const [query, setQuery] = useState('');
  const store = useOptionalPatchStore();
  const graph = useSyncExternalStore(
    store?.subscribe ?? noopSubscribe,
    () => store?.getState().doc.graph ?? EMPTY_GRAPH,
  );

  const definitions = nodeRegistry.list();
  const results = useMemo(
    () => (query.trim() ? filterDefinitions(query, definitions) : null),
    [query, definitions],
  );

  const disabledReason = (d: NodeDefinition): string | null => {
    if (!store) return 'Open a patch to add nodes.';
    if (!canAddNodeType(graph, d.type)) return `Only one ${d.label} node is allowed per patch.`;
    return null;
  };

  const renderList = (defs: readonly NodeDefinition[]) => (
    <ul className="palette-list">
      {defs.map((d) => (
        <PaletteItem key={d.type} definition={d} disabledReason={disabledReason(d)} />
      ))}
    </ul>
  );

  return (
    <div className="node-palette" data-testid="node-palette">
      <div className="palette-search">
        <Search size={14} aria-hidden="true" />
        <input
          type="search"
          placeholder="Search nodes..."
          aria-label="Search nodes"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          data-testid="palette-search"
        />
      </div>
      <div className="palette-body">
        {results ? (
          results.length ? (
            renderList(results)
          ) : (
            <div className="palette-empty">No matching nodes.</div>
          )
        ) : (
          NODE_CATEGORIES.map(({ id, label }) => {
            const defs = definitions.filter((d) => d.category === id);
            if (!defs.length) return null;
            return (
              <section key={id} className="palette-category" aria-label={label}>
                <h3 className="palette-category-title">{label}</h3>
                {renderList(defs)}
              </section>
            );
          })
        )}
      </div>
    </div>
  );
}
