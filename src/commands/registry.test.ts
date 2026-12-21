import { describe, expect, it, vi } from 'vitest';
import { CommandRegistry } from './registry';

const ctrl = (key: string) => ({
  key,
  ctrlKey: true,
  metaKey: false,
  shiftKey: false,
  altKey: false,
});

describe('CommandRegistry', () => {
  it('registers, lists by name and unregisters via the returned disposer', () => {
    const registry = new CommandRegistry();
    const dispose = registry.register({ id: 'b', name: 'Beta', run: vi.fn() });
    registry.register({ id: 'a', name: 'Alpha', run: vi.fn() });

    expect(registry.list().map((c) => c.id)).toEqual(['a', 'b']);
    dispose();
    expect(registry.list().map((c) => c.id)).toEqual(['a']);
  });

  it('rejects duplicate ids', () => {
    const registry = new CommandRegistry();
    registry.register({ id: 'x', name: 'X', run: vi.fn() });
    expect(() => registry.register({ id: 'x', name: 'X2', run: vi.fn() })).toThrow(/already/);
  });

  it('keeps list() referentially stable until the registry changes', () => {
    const registry = new CommandRegistry();
    registry.register({ id: 'x', name: 'X', run: vi.fn() });
    const first = registry.list();
    expect(registry.list()).toBe(first);
    registry.register({ id: 'y', name: 'Y', run: vi.fn() });
    expect(registry.list()).not.toBe(first);
  });

  it('runs enabled commands only', () => {
    const registry = new CommandRegistry();
    const run = vi.fn();
    let enabled = false;
    registry.register({ id: 'x', name: 'X', run, isEnabled: () => enabled });

    expect(registry.run('x')).toBe(false);
    enabled = true;
    expect(registry.run('x')).toBe(true);
    expect(registry.run('missing')).toBe(false);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('finds enabled commands by hotkey', () => {
    const registry = new CommandRegistry();
    registry.register({ id: 'p', name: 'P', hotkey: { mod: true, key: 'p' }, run: vi.fn() });
    registry.register({
      id: 'd',
      name: 'D',
      hotkey: { mod: true, key: 'd' },
      isEnabled: () => false,
      run: vi.fn(),
    });

    expect(registry.findByHotkey(ctrl('p'), false)?.id).toBe('p');
    expect(registry.findByHotkey(ctrl('d'), false)).toBeUndefined();
  });

  it('notifies subscribers on change until unsubscribed', () => {
    const registry = new CommandRegistry();
    const listener = vi.fn();
    const unsubscribe = registry.subscribe(listener);
    registry.register({ id: 'x', name: 'X', run: vi.fn() });
    unsubscribe();
    registry.unregister('x');
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
