import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
} from 'react';
import { fuzzyFilter } from '@/commands/fuzzy';
import { formatHotkey } from '@/commands/hotkeys';
import { commandRegistry, type Command, type CommandRegistry } from '@/commands/registry';
import { useUiStore } from '@/state/uiStore';
import './CommandPalette.css';

interface CommandPaletteProps {
  registry?: CommandRegistry;
}

export function CommandPalette({ registry = commandRegistry }: CommandPaletteProps) {
  const open = useUiStore((s) => s.commandPaletteOpen);
  const setOpen = useUiStore((s) => s.setCommandPaletteOpen);
  if (!open) return null;
  return <CommandPaletteDialog registry={registry} onClose={() => setOpen(false)} />;
}

function HighlightedText({ text, indices }: { text: string; indices: readonly number[] }) {
  if (indices.length === 0) return <>{text}</>;
  const marked = new Set(indices);
  return (
    <>
      {[...text].map((char, i) =>
        marked.has(i) ? (
          <span key={i} className="suggestion-highlight">
            {char}
          </span>
        ) : (
          char
        ),
      )}
    </>
  );
}

interface DialogProps {
  registry: CommandRegistry;
  onClose: () => void;
}

function CommandPaletteDialog({ registry, onClose }: DialogProps) {
  const commands = useSyncExternalStore(registry.subscribe, () => registry.list());
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  const results = useMemo(
    () =>
      fuzzyFilter(
        query,
        commands.filter((c) => c.isEnabled?.() ?? true),
        (c) => c.name,
      ),
    [query, commands],
  );
  const activeIndex = Math.min(selectedIndex, Math.max(results.length - 1, 0));

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    inputRef.current?.focus();
    return () => previouslyFocused?.focus?.();
  }, []);

  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>('[aria-selected="true"]')
      ?.scrollIntoView?.({ block: 'nearest' });
  }, [activeIndex]);

  const runCommand = (command: Command) => {
    onClose();
    command.run();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const count = results.length;
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        if (count) setSelectedIndex((activeIndex + 1) % count);
        break;
      case 'ArrowUp':
        event.preventDefault();
        if (count) setSelectedIndex((activeIndex - 1 + count) % count);
        break;
      case 'Enter': {
        event.preventDefault();
        const selected = results[activeIndex];
        if (selected) runCommand(selected.item);
        break;
      }
      case 'Escape':
        event.preventDefault();
        onClose();
        break;
    }
  };

  const optionId = (index: number) => `${listId}-option-${index}`;

  return (
    <div
      className="modal-container"
      data-testid="command-palette-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="presentation"
    >
      <div
        className="prompt"
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        data-testid="command-palette"
      >
        <input
          ref={inputRef}
          className="prompt-input"
          type="text"
          placeholder="Select a command..."
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setSelectedIndex(0);
          }}
          onKeyDown={onKeyDown}
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={results.length ? optionId(activeIndex) : undefined}
          aria-label="Search commands"
          data-testid="command-palette-input"
        />
        <div ref={listRef} id={listId} className="prompt-results" role="listbox">
          {results.length === 0 ? (
            <div className="suggestion-empty">No commands found.</div>
          ) : (
            results.map(({ item, match }, index) => {
              const Icon = item.icon;
              return (
                // Keyboard selection is handled by the combobox input via aria-activedescendant.
                // eslint-disable-next-line jsx-a11y/click-events-have-key-events
                <div
                  key={item.id}
                  id={optionId(index)}
                  role="option"
                  aria-selected={index === activeIndex}
                  tabIndex={-1}
                  className={`suggestion-item${index === activeIndex ? ' is-selected' : ''}`}
                  data-testid={`command-${item.id}`}
                  onMouseMove={() => index !== activeIndex && setSelectedIndex(index)}
                  onClick={() => runCommand(item)}
                >
                  {Icon && <Icon className="suggestion-icon" size={16} aria-hidden="true" />}
                  <span className="suggestion-title">
                    <HighlightedText text={item.name} indices={match.indices} />
                  </span>
                  {item.hotkey && (
                    <kbd className="suggestion-hotkey">{formatHotkey(item.hotkey)}</kbd>
                  )}
                </div>
              );
            })
          )}
        </div>
        <div className="prompt-instructions" aria-hidden="true">
          <span>
            <kbd>↑↓</kbd> to navigate
          </span>
          <span>
            <kbd>↵</kbd> to use
          </span>
          <span>
            <kbd>esc</kbd> to dismiss
          </span>
        </div>
      </div>
    </div>
  );
}
