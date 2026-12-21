import { useEffect } from 'react';
import { commandRegistry } from '@/commands/registry';

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

/** Dispatches registered command hotkeys from window keydown events. */
export function useGlobalHotkeys(registry = commandRegistry): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat) return;
      const command = registry.findByHotkey(event);
      if (!command) return;
      // Plain-key hotkeys must not fire while the user is typing.
      if (!command.hotkey?.mod && isEditableTarget(event.target)) return;
      event.preventDefault();
      command.run();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [registry]);
}
