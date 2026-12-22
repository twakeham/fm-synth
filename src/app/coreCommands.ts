import {
  Activity,
  Boxes,
  Copy,
  FileDown,
  FilePlus,
  FileUp,
  FolderOpen,
  Magnet,
  Map as MapIcon,
  OctagonX,
  PanelBottom,
  PanelLeft,
  PanelRight,
  Pencil,
  Piano,
  RotateCcw,
  Save,
  SaveAll,
  SquareTerminal,
  Volume2,
  X,
} from 'lucide-react';
import { audioEngine } from '@/audio/engine';
import { commandRegistry, type Command } from '@/commands/registry';
import { noteBus } from '@/input/noteBus';
import { nodeRegistry } from '@/nodes/registry';
import { requestRename, showOpenPatchDialog } from '@/state/dialogStore';
import { useUiStore } from '@/state/uiStore';
import { useWorkspaceStore } from '@/state/workspaceStore';
import { getEditorApi } from '@/ui/graph/editorBridge';
import {
  chooseImportFile,
  closePatchTab,
  duplicatePatch,
  exportPatch,
  newPatch,
  savePatch,
  savePatchAs,
} from './patchActions';

export const CORE_COMMAND_IDS = {
  openCommandPalette: 'app:open-command-palette',
  toggleLeftSidebar: 'layout:toggle-left-sidebar',
  toggleRightSidebar: 'layout:toggle-right-sidebar',
  toggleBottomPanel: 'layout:toggle-bottom-panel',
  showScopePanel: 'layout:show-scope-panel',
  showKeyboardPanel: 'layout:show-keyboard-panel',
  resetLayout: 'layout:reset',
  showNodePalette: 'nodes:show-palette',
  showPatchLibrary: 'patches:show-library',
  newTab: 'workspace:new-tab',
  closeTab: 'workspace:close-tab',
  openPatch: 'patches:open',
  savePatch: 'patches:save',
  savePatchAs: 'patches:save-as',
  duplicatePatch: 'patches:duplicate',
  renamePatch: 'patches:rename',
  importPatch: 'patches:import',
  exportPatch: 'patches:export',
  toggleSnapToGrid: 'editor:toggle-snap-to-grid',
  toggleMinimap: 'editor:toggle-minimap',
  toggleAudio: 'audio:toggle',
  allNotesOff: 'audio:all-notes-off',
} as const;

export function getCoreCommands(): Command[] {
  const ui = () => useUiStore.getState();
  const workspace = () => useWorkspaceStore.getState();
  const hasPatch = () => workspace().activeTabId !== null;
  const ids = CORE_COMMAND_IDS;

  return [
    {
      id: ids.openCommandPalette,
      name: 'Open command palette',
      icon: SquareTerminal,
      hotkey: { mod: true, key: 'p' },
      run: () => ui().setCommandPaletteOpen(true),
    },
    {
      id: ids.toggleLeftSidebar,
      name: 'Toggle left sidebar',
      icon: PanelLeft,
      run: () => ui().toggleLeftSidebar(),
    },
    {
      id: ids.toggleRightSidebar,
      name: 'Toggle right sidebar',
      icon: PanelRight,
      run: () => ui().toggleRightSidebar(),
    },
    {
      id: ids.toggleBottomPanel,
      name: 'Toggle bottom panel',
      icon: PanelBottom,
      run: () => ui().toggleBottomPanel(),
    },
    {
      id: ids.showScopePanel,
      name: 'Show scope panel',
      icon: Activity,
      run: () => ui().showBottomPanelView('scope'),
    },
    {
      id: ids.showKeyboardPanel,
      name: 'Show keyboard panel',
      icon: Piano,
      run: () => ui().showBottomPanelView('keyboard'),
    },
    { id: ids.resetLayout, name: 'Reset layout', icon: RotateCcw, run: () => ui().resetLayout() },
    {
      id: ids.showNodePalette,
      name: 'Show node palette',
      icon: Boxes,
      run: () => ui().showLeftSidebarView('nodes'),
    },
    {
      id: ids.showPatchLibrary,
      name: 'Show patch library',
      icon: FolderOpen,
      run: () => ui().showLeftSidebarView('patches'),
    },
    { id: ids.newTab, name: 'New patch', icon: FilePlus, run: newPatch },
    {
      id: ids.closeTab,
      name: 'Close current tab',
      icon: X,
      isEnabled: hasPatch,
      run: () => {
        const { activeTabId } = workspace();
        if (activeTabId) void closePatchTab(activeTabId);
      },
    },
    {
      id: ids.openPatch,
      name: 'Open patch…',
      icon: FolderOpen,
      hotkey: { mod: true, key: 'o' },
      run: showOpenPatchDialog,
    },
    {
      id: ids.savePatch,
      name: 'Save patch',
      icon: Save,
      hotkey: { mod: true, key: 's' },
      isEnabled: hasPatch,
      run: () => void savePatch(),
    },
    {
      id: ids.savePatchAs,
      name: 'Save patch as…',
      icon: SaveAll,
      hotkey: { mod: true, shift: true, key: 's' },
      isEnabled: hasPatch,
      run: () => void savePatchAs(),
    },
    {
      id: ids.duplicatePatch,
      name: 'Duplicate patch',
      icon: Copy,
      isEnabled: hasPatch,
      run: () => duplicatePatch(),
    },
    {
      id: ids.renamePatch,
      name: 'Rename patch',
      icon: Pencil,
      isEnabled: hasPatch,
      run: requestRename,
    },
    { id: ids.importPatch, name: 'Import patch file…', icon: FileUp, run: chooseImportFile },
    {
      id: ids.exportPatch,
      name: 'Export patch file',
      icon: FileDown,
      isEnabled: hasPatch,
      run: () => exportPatch(),
    },
    {
      id: ids.toggleSnapToGrid,
      name: 'Toggle snap to grid',
      icon: Magnet,
      run: () => ui().toggleSnapToGrid(),
    },
    {
      id: ids.toggleMinimap,
      name: 'Toggle minimap',
      icon: MapIcon,
      run: () => ui().toggleMinimap(),
    },
    {
      id: ids.toggleAudio,
      name: 'Toggle audio',
      icon: Volume2,
      isEnabled: () => audioEngine.getState().status !== 'unsupported',
      run: () => void audioEngine.toggle(),
    },
    {
      id: ids.allNotesOff,
      name: 'All notes off (panic)',
      icon: OctagonX,
      run: () => noteBus.allNotesOff('panic'),
    },
    ...nodeRegistry.list().map((definition): Command => ({
      id: `nodes:add-${definition.type}`,
      name: `Add node: ${definition.label}`,
      icon: definition.icon,
      isEnabled: () => getEditorApi() !== null,
      run: () => getEditorApi()?.addNodeAtCenter(definition.type),
    })),
  ];
}

/** Registers the built-in commands; returns a function that unregisters them. */
export function registerCoreCommands(registry = commandRegistry): () => void {
  const disposers = getCoreCommands().map((command) => registry.register(command));
  return () => disposers.forEach((dispose) => dispose());
}
