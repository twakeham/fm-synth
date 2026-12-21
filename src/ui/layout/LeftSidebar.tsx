import { Boxes, FolderOpen } from 'lucide-react';
import { DEFAULT_LEFT_WIDTH, useUiStore, type LeftSidebarView } from '@/state/uiStore';
import { ResizeHandle } from './ResizeHandle';

const VIEWS: { id: LeftSidebarView; label: string; icon: typeof Boxes }[] = [
  { id: 'nodes', label: 'Nodes', icon: Boxes },
  { id: 'patches', label: 'Patches', icon: FolderOpen },
];

export function LeftSidebar() {
  const open = useUiStore((s) => s.leftSidebarOpen);
  const width = useUiStore((s) => s.leftSidebarWidth);
  const view = useUiStore((s) => s.leftSidebarView);
  const setWidth = useUiStore((s) => s.setLeftSidebarWidth);
  const showView = useUiStore((s) => s.showLeftSidebarView);

  if (!open) return null;

  return (
    <>
      <aside
        className="sidebar sidebar-left"
        style={{ width }}
        aria-label="Left sidebar"
        data-testid="left-sidebar"
      >
        <div className="sidebar-header" role="tablist" aria-label="Left sidebar views">
          {VIEWS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={view === id}
              aria-label={label}
              title={label}
              className={`clickable-icon${view === id ? ' is-active' : ''}`}
              data-testid={`left-sidebar-tab-${id}`}
              onClick={() => showView(id)}
            >
              <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
            </button>
          ))}
        </div>
        <div className="sidebar-content" role="tabpanel" data-testid={`left-sidebar-view-${view}`}>
          {view === 'nodes' ? (
            <div className="empty-state">
              <Boxes size={28} strokeWidth={1.5} aria-hidden="true" />
              <div>Node palette</div>
              <div className="empty-state-hint">Synth nodes will appear here.</div>
            </div>
          ) : (
            <div className="empty-state">
              <FolderOpen size={28} strokeWidth={1.5} aria-hidden="true" />
              <div>Patch library</div>
              <div className="empty-state-hint">Saved patches and presets will appear here.</div>
            </div>
          )}
        </div>
      </aside>
      <ResizeHandle
        side="left"
        width={width}
        label="Resize left sidebar"
        onResize={setWidth}
        onReset={() => setWidth(DEFAULT_LEFT_WIDTH)}
        testId="left-sidebar-resize"
      />
    </>
  );
}
