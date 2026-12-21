import { Activity, ChevronDown, Piano, type LucideIcon } from 'lucide-react';
import {
  BOTTOM_PANEL_MAX_HEIGHT,
  BOTTOM_PANEL_MIN_HEIGHT,
  DEFAULT_BOTTOM_HEIGHT,
  useUiStore,
  type BottomPanelView,
} from '@/state/uiStore';
import { ScopePanel } from '@/ui/scope/ScopePanel';
import { ResizeHandle } from './ResizeHandle';

const VIEWS: { id: BottomPanelView; label: string; icon: LucideIcon }[] = [
  { id: 'keyboard', label: 'Keyboard', icon: Piano },
  { id: 'scope', label: 'Scope', icon: Activity },
];

export function BottomPanel() {
  const open = useUiStore((s) => s.bottomPanelOpen);
  const view = useUiStore((s) => s.bottomPanelView);
  const height = useUiStore((s) => s.bottomPanelHeight);
  const setHeight = useUiStore((s) => s.setBottomPanelHeight);
  const showView = useUiStore((s) => s.showBottomPanelView);
  const toggle = useUiStore((s) => s.toggleBottomPanel);
  if (!open) return null;

  return (
    <>
      <ResizeHandle
        side="bottom"
        size={height}
        min={BOTTOM_PANEL_MIN_HEIGHT}
        max={BOTTOM_PANEL_MAX_HEIGHT}
        label="Resize bottom panel"
        onResize={setHeight}
        onReset={() => setHeight(DEFAULT_BOTTOM_HEIGHT)}
        testId="bottom-panel-resize"
      />
      <section
        className="bottom-panel"
        style={{ height }}
        aria-label="Bottom panel"
        data-testid="bottom-panel"
      >
        <div className="bottom-panel-header">
          <div className="bottom-panel-tabs" role="tablist" aria-label="Bottom panel views">
            {VIEWS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={view === id}
                className={`bottom-panel-tab${view === id ? ' is-active' : ''}`}
                data-testid={`bottom-tab-${id}`}
                onClick={() => showView(id)}
              >
                <Icon size={14} strokeWidth={1.75} aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="clickable-icon bottom-panel-collapse"
            aria-label="Hide bottom panel"
            title="Hide bottom panel"
            onClick={toggle}
          >
            <ChevronDown size={16} aria-hidden="true" />
          </button>
        </div>
        <div className="bottom-panel-content" role="tabpanel" data-testid={`bottom-view-${view}`}>
          {view === 'scope' ? (
            <ScopePanel />
          ) : (
            <div className="empty-state">The on-screen keyboard will appear here.</div>
          )}
        </div>
      </section>
    </>
  );
}
