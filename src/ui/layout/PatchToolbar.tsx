import {
  Copy,
  FileDown,
  FilePlus,
  FileUp,
  FolderOpen,
  Save,
  SaveAll,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import {
  chooseImportFile,
  duplicatePatch,
  exportPatch,
  newPatch,
  renamePatch,
  savePatch,
  savePatchAs,
} from '@/app/patchActions';
import { formatHotkey, type Hotkey } from '@/commands/hotkeys';
import { showOpenPatchDialog, useDialogStore } from '@/state/dialogStore';
import { selectDirty } from '@/state/patchStore';
import { usePatch, usePatchStoreApi } from '@/state/patchStores';

interface ToolbarButtonProps {
  icon: LucideIcon;
  label: string;
  hotkey?: Hotkey;
  testId: string;
  onClick: () => void;
}

function ToolbarButton({ icon: Icon, label, hotkey, testId, onClick }: ToolbarButtonProps) {
  const title = hotkey ? `${label} (${formatHotkey(hotkey)})` : label;
  return (
    <button
      type="button"
      className="clickable-icon patch-toolbar-button"
      aria-label={label}
      title={title}
      data-testid={testId}
      onClick={onClick}
    >
      <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
    </button>
  );
}

/** The patch name; click (or the Rename command) to edit it in place. */
function PatchName() {
  const store = usePatchStoreApi();
  const name = usePatch((s) => s.doc.name);
  const [editing, setEditing] = useState(false);
  const finished = useRef(false);
  const renameRequest = useDialogStore((s) => s.renameRequest);
  const seenRequest = useRef(renameRequest);

  const startEditing = () => {
    finished.current = false;
    setEditing(true);
  };

  useEffect(() => {
    if (renameRequest === seenRequest.current) return;
    seenRequest.current = renameRequest;
    startEditing();
  }, [renameRequest]);

  if (!editing) {
    return (
      <button
        type="button"
        className="patch-name"
        title="Rename patch"
        data-testid="patch-name"
        onClick={startEditing}
      >
        {name}
      </button>
    );
  }

  const finish = (value: string | null) => {
    // Enter/Escape unmount the input, which can also fire blur; only act once.
    if (finished.current) return;
    finished.current = true;
    if (value !== null) renamePatch(value, store);
    setEditing(false);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') finish(event.currentTarget.value);
    else if (event.key === 'Escape') finish(null);
    else return;
    event.preventDefault();
  };
  return (
    <input
      className="patch-name-input"
      aria-label="Patch name"
      data-testid="patch-name-input"
      defaultValue={name}
      // eslint-disable-next-line jsx-a11y/no-autofocus -- editing starts from an explicit click
      autoFocus
      onFocus={(e) => e.currentTarget.select()}
      onKeyDown={onKeyDown}
      onBlur={(e) => finish(e.currentTarget.value)}
    />
  );
}

function SaveStatus() {
  const dirty = usePatch(selectDirty);
  const inLibrary = usePatch((s) => s.inLibrary);
  const [text, title] = dirty
    ? ['Unsaved changes', 'Changes since this patch was last saved']
    : inLibrary
      ? ['Saved', 'Saved in your patch library']
      : ['Not saved', 'This patch isn’t in your library yet'];
  return (
    <span
      className={`patch-status${dirty ? ' is-dirty' : ''}`}
      data-testid="patch-status"
      title={title}
    >
      {text}
    </span>
  );
}

/** File operations for the active patch, joined to its tab. */
export function PatchToolbar() {
  const store = usePatchStoreApi();
  return (
    <div className="patch-toolbar" role="toolbar" aria-label="Patch" data-testid="patch-toolbar">
      <ToolbarButton icon={FilePlus} label="New patch" testId="toolbar-new" onClick={newPatch} />
      <ToolbarButton
        icon={FolderOpen}
        label="Open patch"
        hotkey={{ mod: true, key: 'o' }}
        testId="toolbar-open"
        onClick={showOpenPatchDialog}
      />
      <ToolbarButton
        icon={Save}
        label="Save patch"
        hotkey={{ mod: true, key: 's' }}
        testId="toolbar-save"
        onClick={() => void savePatch(store)}
      />
      <ToolbarButton
        icon={SaveAll}
        label="Save patch as"
        hotkey={{ mod: true, shift: true, key: 's' }}
        testId="toolbar-save-as"
        onClick={() => void savePatchAs(store)}
      />
      <span className="patch-toolbar-separator" role="separator" />
      <ToolbarButton
        icon={Copy}
        label="Duplicate patch"
        testId="toolbar-duplicate"
        onClick={() => duplicatePatch(store)}
      />
      <span className="patch-toolbar-separator" role="separator" />
      <ToolbarButton
        icon={FileUp}
        label="Import patch file"
        testId="toolbar-import"
        onClick={chooseImportFile}
      />
      <ToolbarButton
        icon={FileDown}
        label="Export patch file"
        testId="toolbar-export"
        onClick={() => exportPatch(store)}
      />
      <div className="patch-toolbar-title">
        <PatchName />
        <SaveStatus />
      </div>
    </div>
  );
}
