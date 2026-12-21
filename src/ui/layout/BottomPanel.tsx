import { ChevronDown, Piano } from 'lucide-react';
import { useUiStore } from '@/state/uiStore';

export function BottomPanel() {
  const open = useUiStore((s) => s.bottomPanelOpen);
  const toggle = useUiStore((s) => s.toggleBottomPanel);
  if (!open) return null;

  return (
    <section className="bottom-panel" aria-label="Keyboard panel" data-testid="bottom-panel">
      <div className="bottom-panel-header">
        <Piano size={16} strokeWidth={1.75} aria-hidden="true" />
        <span className="sidebar-title">Keyboard</span>
        <button
          type="button"
          className="clickable-icon bottom-panel-collapse"
          aria-label="Hide keyboard panel"
          title="Hide keyboard panel"
          onClick={toggle}
        >
          <ChevronDown size={16} aria-hidden="true" />
        </button>
      </div>
      <div className="bottom-panel-content">
        <div className="empty-state">The on-screen keyboard will appear here.</div>
      </div>
    </section>
  );
}
