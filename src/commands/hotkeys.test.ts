import { describe, expect, it } from 'vitest';
import { formatHotkey, matchesHotkey, type KeyboardEventLike } from './hotkeys';

const event = (key: string, mods: Partial<KeyboardEventLike> = {}): KeyboardEventLike => ({
  key,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  altKey: false,
  ...mods,
});

describe('matchesHotkey', () => {
  it('maps mod to Ctrl off macOS and Cmd on macOS', () => {
    const hotkey = { mod: true, key: 'p' };
    expect(matchesHotkey(event('p', { ctrlKey: true }), hotkey, false)).toBe(true);
    expect(matchesHotkey(event('p', { metaKey: true }), hotkey, false)).toBe(false);
    expect(matchesHotkey(event('p', { metaKey: true }), hotkey, true)).toBe(true);
    expect(matchesHotkey(event('p', { ctrlKey: true }), hotkey, true)).toBe(false);
  });

  it('requires modifiers to match exactly', () => {
    const hotkey = { mod: true, key: 'z' };
    expect(matchesHotkey(event('z', { ctrlKey: true, shiftKey: true }), hotkey, false)).toBe(false);
    expect(matchesHotkey(event('Z', { ctrlKey: true }), hotkey, false)).toBe(true);
    expect(matchesHotkey(event('z'), hotkey, false)).toBe(false);
  });
});

describe('formatHotkey', () => {
  it('formats for Windows/Linux and macOS', () => {
    const hotkey = { mod: true, shift: true, key: 'z' };
    expect(formatHotkey(hotkey, false)).toBe('Ctrl+Shift+Z');
    expect(formatHotkey(hotkey, true)).toBe('⌘⇧Z');
    expect(formatHotkey({ key: 'Delete' }, false)).toBe('Delete');
  });
});
