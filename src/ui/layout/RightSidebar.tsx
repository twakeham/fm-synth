import { SlidersHorizontal } from 'lucide-react';
import { DEFAULT_RIGHT_WIDTH, useUiStore } from '@/state/uiStore';
import { ResizeHandle } from './ResizeHandle';

export function RightSidebar() {
  const open = useUiStore((s) => s.rightSidebarOpen);
  const width = useUiStore((s) => s.rightSidebarWidth);
  const setWidth = useUiStore((s) => s.setRightSidebarWidth);

  if (!open) return null;

  return (
    <>
      <ResizeHandle
        side="right"
        width={width}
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
        <div className="sidebar-header">
          <SlidersHorizontal size={16} strokeWidth={1.75} aria-hidden="true" />
          <span className="sidebar-title">Inspector</span>
        </div>
        <div className="sidebar-content">
          <div className="empty-state">
            <div>No node selected</div>
            <div className="empty-state-hint">Select a node to edit its parameters.</div>
          </div>
        </div>
      </aside>
    </>
  );
}
