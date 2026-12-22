import { PanelRight, Plus, X } from 'lucide-react';
import { useStore } from 'zustand';
import { closePatchTab, newPatch } from '@/app/patchActions';
import { selectDirty } from '@/state/patchStore';
import { getPatchStore } from '@/state/patchStores';
import { useUiStore } from '@/state/uiStore';
import { useWorkspaceStore, type WorkspaceTab } from '@/state/workspaceStore';

function PatchTab({ tab, active }: { tab: WorkspaceTab; active: boolean }) {
  const store = getPatchStore(tab.id);
  const name = useStore(store, (s) => s.doc.name);
  const dirty = useStore(store, selectDirty);
  const activateTab = useWorkspaceStore((s) => s.activateTab);

  return (
    <div
      className={`workspace-tab${active ? ' is-active' : ''}${dirty ? ' is-dirty' : ''}`}
      data-testid="workspace-tab"
      role="presentation"
      onAuxClick={(e) => {
        if (e.button === 1) void closePatchTab(tab.id);
      }}
    >
      <button
        type="button"
        role="tab"
        aria-selected={active}
        className="workspace-tab-title"
        onClick={() => activateTab(tab.id)}
      >
        {name}
      </button>
      {dirty && (
        <span
          className="workspace-tab-dirty"
          data-testid="tab-dirty"
          title="Unsaved changes"
          aria-label="Unsaved changes"
          role="img"
        />
      )}
      <button
        type="button"
        className="clickable-icon workspace-tab-close"
        aria-label={`Close ${name}`}
        title="Close"
        onClick={() => void closePatchTab(tab.id)}
      >
        <X size={14} aria-hidden="true" />
      </button>
    </div>
  );
}

export function TabBar() {
  const tabs = useWorkspaceStore((s) => s.tabs);
  const activeTabId = useWorkspaceStore((s) => s.activeTabId);
  const rightOpen = useUiStore((s) => s.rightSidebarOpen);
  const toggleRight = useUiStore((s) => s.toggleRightSidebar);

  return (
    <div className="tab-bar" data-testid="tab-bar">
      <div className="tab-list" role="tablist" aria-label="Open patches">
        {tabs.map((tab) => (
          <PatchTab key={tab.id} tab={tab} active={tab.id === activeTabId} />
        ))}
        <button
          type="button"
          className="clickable-icon tab-new"
          aria-label="New tab"
          title="New patch"
          data-testid="new-tab"
          onClick={newPatch}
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
