import { PanelRight, Plus, X } from 'lucide-react';
import { useUiStore } from '@/state/uiStore';
import { useWorkspaceStore } from '@/state/workspaceStore';

export function TabBar() {
  const tabs = useWorkspaceStore((s) => s.tabs);
  const activeTabId = useWorkspaceStore((s) => s.activeTabId);
  const { activateTab, closeTab, newTab } = useWorkspaceStore.getState();
  const rightOpen = useUiStore((s) => s.rightSidebarOpen);
  const toggleRight = useUiStore((s) => s.toggleRightSidebar);

  return (
    <div className="tab-bar" data-testid="tab-bar">
      <div className="tab-list" role="tablist" aria-label="Open patches">
        {tabs.map((tab) => {
          const active = tab.id === activeTabId;
          return (
            <div
              key={tab.id}
              className={`workspace-tab${active ? ' is-active' : ''}`}
              data-testid="workspace-tab"
              role="presentation"
              onAuxClick={(e) => {
                if (e.button === 1) closeTab(tab.id);
              }}
            >
              <button
                type="button"
                role="tab"
                aria-selected={active}
                className="workspace-tab-title"
                onClick={() => activateTab(tab.id)}
              >
                {tab.title}
              </button>
              <button
                type="button"
                className="clickable-icon workspace-tab-close"
                aria-label={`Close ${tab.title}`}
                title="Close"
                onClick={() => closeTab(tab.id)}
              >
                <X size={14} aria-hidden="true" />
              </button>
            </div>
          );
        })}
        <button
          type="button"
          className="clickable-icon tab-new"
          aria-label="New tab"
          title="New tab"
          data-testid="new-tab"
          onClick={() => newTab()}
        >
          <Plus size={16} aria-hidden="true" />
        </button>
      </div>
      <button
        type="button"
        className={`clickable-icon tab-bar-sidebar-toggle${rightOpen ? ' is-active' : ''}`}
        aria-label="Toggle right sidebar"
        aria-pressed={rightOpen}
        title="Toggle right sidebar"
        data-testid="toggle-right-sidebar"
        onClick={toggleRight}
      >
        <PanelRight size={18} strokeWidth={1.75} aria-hidden="true" />
      </button>
    </div>
  );
}
