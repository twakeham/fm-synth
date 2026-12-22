import { CircleHelp, SlidersHorizontal } from 'lucide-react';
import { DEFAULT_RIGHT_WIDTH, useUiStore, type RightSidebarView } from '@/state/uiStore';
import { HelpPanel } from '@/ui/help/HelpPanel';
import { ResizeHandle } from './ResizeHandle';

const VIEWS: { id: RightSidebarView; label: string; icon: typeof CircleHelp }[] = [
  { id: 'inspector', label: 'Inspector', icon: SlidersHorizontal },
  { id: 'help', label: 'Help', icon: CircleHelp },
];

export function RightSidebar() {
  const open = useUiStore((s) => s.rightSidebarOpen);
  const width = useUiStore((s) => s.rightSidebarWidth);
  const view = useUiStore((s) => s.rightSidebarView);
  const setWidth = useUiStore((s) => s.setRightSidebarWidth);
  const showView = useUiStore((s) => s.showRightSidebarView);

  if (!open) return null;
  const active = VIEWS.find((v) => v.id === view) ?? VIEWS[0]!;

  return (
    <>
      <ResizeHandle
        side="right"
        size={width}
        label="Resize right sidebar"
        onResize={setWidth}
        onReset={() => setWidth(DEFAULT_RIGHT_WIDTH)}
        testId="right-sidebar-resize"
      />
      <aside
        className="sidebar sidebar-right"
        style={{ width }}
        aria-label="Right sidebar"
        data-testid="right-sidebar"
      >
        <div className="sidebar-header" role="tablist" aria-label="Right sidebar views">
          {VIEWS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={view === id}
              aria-label={label}
              title={label}
              className={`clickable-icon${view === id ? ' is-active' : ''}`}
              data-testid={`right-sidebar-tab-${id}`}
              onClick={() => showView(id)}
            >
              <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
            </button>
          ))}
          <span className="sidebar-tab-title">{active.label}</span>
        </div>
        <div
          className="sidebar-content"
          role="tabpanel"
          aria-label={active.label}
          data-testid={`right-sidebar-view-${view}`}
        >
          {view === 'help' ? (
            <HelpPanel />
          ) : (
            <div className="empty-state">
              <SlidersHorizontal size={28} strokeWidth={1.5} aria-hidden="true" />
              <div>Inspector</div>
              <div className="empty-state-hint">
                Coming soon: edit the selected node’s settings here. Meanwhile, the Help tab
                explains each node.
              </div>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
