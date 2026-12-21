import { FilePlus } from 'lucide-react';
import { PatchStoreContext, getPatchStore } from '@/state/patchStores';
import { useWorkspaceStore } from '@/state/workspaceStore';
import { AudioBanner } from '@/ui/audio/AudioBanner';
import { GraphCanvas } from '@/ui/graph/GraphCanvas';
import { BottomPanel } from './BottomPanel';
import { LeftSidebar } from './LeftSidebar';
import { Ribbon } from './Ribbon';
import { RightSidebar } from './RightSidebar';
import { StatusBar } from './StatusBar';
import { TabBar } from './TabBar';
import './layout.css';

function EditorArea() {
  const activeTab = useWorkspaceStore((s) => s.tabs.find((t) => t.id === s.activeTabId));
  const newTab = useWorkspaceStore((s) => s.newTab);

  if (!activeTab) {
    return (
      <div className="view-content" data-testid="no-open-patch">
        <div className="empty-state">
          <div>No patch is open</div>
          <button type="button" className="mod-cta" onClick={() => newTab()}>
            <FilePlus size={16} aria-hidden="true" />
            Create new patch
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="view-content" role="tabpanel" aria-label={activeTab.title}>
      <GraphCanvas key={activeTab.id} />
      <AudioBanner />
    </div>
  );
}

export function AppShell() {
  const activeTabId = useWorkspaceStore((s) => s.activeTabId);
  const patchStore = activeTabId ? getPatchStore(activeTabId) : null;

  return (
    <PatchStoreContext.Provider value={patchStore}>
      <div className="app-shell" data-testid="app-shell">
        <div className="app-body">
          <Ribbon />
          <LeftSidebar />
          <main className="workspace-main">
            <TabBar />
            <EditorArea />
          </main>
          <RightSidebar />
        </div>
        <BottomPanel />
        <StatusBar />
      </div>
    </PatchStoreContext.Provider>
  );
}
