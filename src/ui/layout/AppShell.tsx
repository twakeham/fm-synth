import { FilePlus, FolderOpen } from 'lucide-react';
import { newPatch } from '@/app/patchActions';
import { showOpenPatchDialog } from '@/state/dialogStore';
import {
  PatchStoreContext,
  getPatchStore,
  useOptionalPatchStore,
  usePatch,
} from '@/state/patchStores';
import { useWorkspaceStore } from '@/state/workspaceStore';
import { AudioBanner } from '@/ui/audio/AudioBanner';
import { DialogHost } from '@/ui/dialogs/DialogHost';
import { Notices } from '@/ui/dialogs/Notices';
import { GraphCanvas } from '@/ui/graph/GraphCanvas';
import { BottomPanel } from './BottomPanel';
import { LeftSidebar } from './LeftSidebar';
import { PatchToolbar } from './PatchToolbar';
import { Ribbon } from './Ribbon';
import { RightSidebar } from './RightSidebar';
import { StatusBar } from './StatusBar';
import { TabBar } from './TabBar';
import './layout.css';

function OpenEditor({ tabId }: { tabId: string }) {
  const name = usePatch((s) => s.doc.name);
  return (
    <>
      <PatchToolbar key={tabId} />
      <div className="view-content" role="tabpanel" aria-label={name}>
        <GraphCanvas key={tabId} />
        <AudioBanner />
      </div>
    </>
  );
}

function EditorArea() {
  const activeTabId = useWorkspaceStore((s) => s.activeTabId);
  const store = useOptionalPatchStore();

  if (!activeTabId || !store) {
    return (
      <div className="view-content" data-testid="no-open-patch">
        <div className="empty-state">
          <div>No patch is open</div>
          <div className="empty-state-actions">
            <button type="button" className="mod-cta" onClick={newPatch}>
              <FilePlus size={16} aria-hidden="true" />
              Create new patch
            </button>
            <button type="button" className="mod-muted" onClick={showOpenPatchDialog}>
              <FolderOpen size={16} aria-hidden="true" />
              Open patch
            </button>
          </div>
        </div>
      </div>
    );
  }

  return <OpenEditor tabId={activeTabId} />;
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
      <DialogHost />
      <Notices />
    </PatchStoreContext.Provider>
  );
}
