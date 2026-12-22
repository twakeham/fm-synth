import { FileMusic, Trash2 } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { deleteFromLibrary, openFromLibrary } from '@/app/patchActions';
import { fuzzyFilter } from '@/commands/fuzzy';
import { patchLibrary, type PatchSummary } from '@/persistence/library';
import { cancelDialog, useDialogStore, type Dialog } from '@/state/dialogStore';
import { findTabByPatchId } from '@/state/patchStores';
import '@/ui/commands/CommandPalette.css';
import './dialogs.css';

function Backdrop({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div
      className="modal-container"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {children}
    </div>
  );
}

const formatModified = (iso: string) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
};

/** Searchable list of library patches; Enter or click opens, the bin deletes (after a confirm click). */
function OpenPatchDialog() {
  const [patches, setPatches] = useState<PatchSummary[] | null>(null);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(0);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  const reload = () =>
    void patchLibrary
      .list()
      .then(setPatches)
      .catch(() => setPatches([]));
  useEffect(reload, []);
  useEffect(() => inputRef.current?.focus(), []);

  const results = useMemo(
    () => fuzzyFilter(query, patches ?? [], (p) => p.name).map((r) => r.item),
    [query, patches],
  );
  const active = Math.min(selected, Math.max(results.length - 1, 0));

  const open = (patch: PatchSummary) => {
    cancelDialog();
    void openFromLibrary(patch.id);
  };
  const remove = async (patch: PatchSummary) => {
    if (confirmDelete !== patch.id) {
      setConfirmDelete(patch.id);
      return;
    }
    setConfirmDelete(null);
    if (await deleteFromLibrary(patch.id)) reload();
    inputRef.current?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const count = results.length;
    if (event.key === 'ArrowDown' && count) setSelected((active + 1) % count);
    else if (event.key === 'ArrowUp' && count) setSelected((active - 1 + count) % count);
    else if (event.key === 'Enter' && results[active]) open(results[active]);
    else if (event.key === 'Escape') cancelDialog();
    else return;
    event.preventDefault();
  };

  return (
    <Backdrop onClose={cancelDialog}>
      <div
        className="prompt"
        role="dialog"
        aria-modal="true"
        aria-label="Open patch"
        data-testid="open-patch-dialog"
      >
        <input
          ref={inputRef}
          className="prompt-input"
          placeholder="Find a saved patch..."
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setSelected(0);
          }}
          onKeyDown={onKeyDown}
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-label="Search patches"
          data-testid="open-patch-input"
        />
        <div id={listId} className="prompt-results" role="listbox">
          {patches === null ? null : results.length === 0 ? (
            <div className="suggestion-empty">
              {patches.length ? 'No patches match.' : 'No saved patches yet. Use Save to add one.'}
            </div>
          ) : (
            results.map((patch, index) => (
              // Keyboard selection is handled by the search input.
              // eslint-disable-next-line jsx-a11y/click-events-have-key-events
              <div
                key={patch.id}
                role="option"
                aria-selected={index === active}
                tabIndex={-1}
                className={`suggestion-item${index === active ? ' is-selected' : ''}`}
                data-testid="open-patch-item"
                onMouseMove={() => index !== active && setSelected(index)}
                onClick={() => open(patch)}
              >
                <FileMusic className="suggestion-icon" size={16} aria-hidden="true" />
                <span className="suggestion-title">{patch.name}</span>
                {findTabByPatchId(patch.id) && <span className="suggestion-flag">Open</span>}
                <span className="suggestion-note">{formatModified(patch.modified)}</span>
                <button
                  type="button"
                  className={`clickable-icon suggestion-delete${confirmDelete === patch.id ? ' is-confirming' : ''}`}
                  aria-label={
                    confirmDelete === patch.id
                      ? `Confirm delete ${patch.name}`
                      : `Delete ${patch.name}`
                  }
                  title={confirmDelete === patch.id ? 'Click again to delete' : 'Delete'}
                  onClick={(e) => {
                    e.stopPropagation();
                    void remove(patch);
                  }}
                >
                  <Trash2 size={14} aria-hidden="true" />
                  {confirmDelete === patch.id && <span>Delete?</span>}
                </button>
              </div>
            ))
          )}
        </div>
        <div className="prompt-instructions" aria-hidden="true">
          <span>
            <kbd>↑↓</kbd> to navigate
          </span>
          <span>
            <kbd>↵</kbd> to open
          </span>
          <span>
            <kbd>esc</kbd> to dismiss
          </span>
        </div>
      </div>
    </Backdrop>
  );
}

function PromptDialog({ dialog }: { dialog: Extract<Dialog, { kind: 'prompt' }> }) {
  const [value, setValue] = useState(dialog.value);
  return (
    <Backdrop onClose={() => dialog.resolve(null)}>
      <form
        className="prompt modal-form"
        role="dialog"
        aria-modal="true"
        aria-label={dialog.title}
        data-testid="prompt-dialog"
        onSubmit={(e) => {
          e.preventDefault();
          if (value.trim()) dialog.resolve(value);
        }}
      >
        <div className="modal-title">{dialog.title}</div>
        <label className="modal-field">
          <span>{dialog.label}</span>
          <input
            className="modal-input"
            value={value}
            // eslint-disable-next-line jsx-a11y/no-autofocus -- the dialog exists to take this input
            autoFocus
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                dialog.resolve(null);
              }
            }}
            data-testid="prompt-input"
          />
        </label>
        <div className="modal-buttons">
          <button type="button" className="mod-muted" onClick={() => dialog.resolve(null)}>
            Cancel
          </button>
          <button type="submit" className="mod-cta" disabled={!value.trim()}>
            {dialog.confirmLabel}
          </button>
        </div>
      </form>
    </Backdrop>
  );
}

function ConfirmDialog({ dialog }: { dialog: Extract<Dialog, { kind: 'confirm' }> }) {
  useEffect(() => {
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') dialog.resolve(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dialog]);

  return (
    <Backdrop onClose={() => dialog.resolve(false)}>
      <div
        className="prompt modal-form"
        role="alertdialog"
        aria-modal="true"
        aria-label={dialog.title}
        data-testid="confirm-dialog"
      >
        <div className="modal-title">{dialog.title}</div>
        <p className="modal-message">{dialog.message}</p>
        <div className="modal-buttons">
          <button
            type="button"
            className="mod-muted"
            // eslint-disable-next-line jsx-a11y/no-autofocus -- the safe choice gets focus
            autoFocus
            onClick={() => dialog.resolve(false)}
          >
            Cancel
          </button>
          <button
            type="button"
            className={dialog.danger ? 'mod-warning' : 'mod-cta'}
            onClick={() => dialog.resolve(true)}
          >
            {dialog.confirmLabel}
          </button>
        </div>
      </div>
    </Backdrop>
  );
}

/** Renders whichever modal dialog is open. */
export function DialogHost() {
  const dialog = useDialogStore((s) => s.dialog);
  switch (dialog?.kind) {
    case 'open-patch':
      return <OpenPatchDialog />;
    case 'prompt':
      return <PromptDialog dialog={dialog} />;
    case 'confirm':
      return <ConfirmDialog dialog={dialog} />;
    default:
      return null;
  }
}
