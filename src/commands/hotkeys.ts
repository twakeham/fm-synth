export interface Hotkey {
  /** Ctrl on Windows/Linux, Cmd on macOS. */
  mod?: boolean;
  shift?: boolean;
  alt?: boolean;
  key: string;
}

export interface KeyboardEventLike {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}

export function isMacPlatform(): boolean {
  return typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
}

export function matchesHotkey(
  event: KeyboardEventLike,
  hotkey: Hotkey,
  isMac = isMacPlatform(),
): boolean {
  const modPressed = isMac ? event.metaKey : event.ctrlKey;
  return (
    event.key.toLowerCase() === hotkey.key.toLowerCase() &&
    modPressed === Boolean(hotkey.mod) &&
    event.shiftKey === Boolean(hotkey.shift) &&
    event.altKey === Boolean(hotkey.alt)
  );
}

export function formatHotkey(hotkey: Hotkey, isMac = isMacPlatform()): string {
  const key = hotkey.key.length === 1 ? hotkey.key.toUpperCase() : hotkey.key;
  if (isMac) {
    return `${hotkey.mod ? '⌘' : ''}${hotkey.alt ? '⌥' : ''}${hotkey.shift ? '⇧' : ''}${key}`;
  }
  return [hotkey.mod && 'Ctrl', hotkey.alt && 'Alt', hotkey.shift && 'Shift', key]
    .filter(Boolean)
    .join('+');
}
