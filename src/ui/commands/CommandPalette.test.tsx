import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CommandRegistry } from '@/commands/registry';
import { DEFAULT_LAYOUT, useUiStore } from '@/state/uiStore';
import { CommandPalette } from './CommandPalette';

function setup() {
  const registry = new CommandRegistry();
  const runs = {
    left: vi.fn(),
    right: vi.fn(),
    reset: vi.fn(),
  };
  registry.register({ id: 'left', name: 'Toggle left sidebar', run: runs.left });
  registry.register({
    id: 'right',
    name: 'Toggle right sidebar',
    hotkey: { mod: true, key: 'r' },
    run: runs.right,
  });
  registry.register({ id: 'reset', name: 'Reset layout', run: runs.reset });
  registry.register({ id: 'hidden', name: 'Hidden command', isEnabled: () => false, run: vi.fn() });

  useUiStore.setState({ commandPaletteOpen: true });
  render(<CommandPalette registry={registry} />);
  return { runs, user: userEvent.setup() };
}

const optionNames = () => screen.getAllByRole('option').map((o) => o.textContent);
const selectedName = () =>
  screen.getAllByRole('option').find((o) => o.getAttribute('aria-selected') === 'true')
    ?.textContent;

beforeEach(() => {
  useUiStore.setState({ ...DEFAULT_LAYOUT, commandPaletteOpen: false });
});

describe('CommandPalette', () => {
  it('renders nothing while closed', () => {
    render(<CommandPalette registry={new CommandRegistry()} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('focuses the input and lists enabled commands alphabetically with hotkeys', () => {
    setup();
    expect(screen.getByRole('combobox')).toHaveFocus();
    expect(optionNames()).toEqual([
      'Reset layout',
      'Toggle left sidebar',
      'Toggle right sidebarCtrl+R',
    ]);
  });

  it('filters as the user types and highlights matched characters', async () => {
    const { user } = setup();
    await user.type(screen.getByRole('combobox'), 'right');
    expect(optionNames()).toEqual(['Toggle right sidebarCtrl+R']);
    const highlighted = document.querySelectorAll('.suggestion-highlight');
    expect([...highlighted].map((el) => el.textContent).join('')).toBe('right');
  });

  it('shows an empty message when nothing matches', async () => {
    const { user } = setup();
    await user.type(screen.getByRole('combobox'), 'zzz');
    expect(screen.getByText('No commands found.')).toBeInTheDocument();
  });

  it('navigates with arrow keys (wrapping) and runs the selection on Enter', async () => {
    const { runs, user } = setup();
    expect(selectedName()).toBe('Reset layout');
    await user.keyboard('{ArrowDown}');
    expect(selectedName()).toBe('Toggle left sidebar');
    await user.keyboard('{ArrowUp}{ArrowUp}');
    expect(selectedName()).toMatch(/^Toggle right sidebar/);
    await user.keyboard('{Enter}');

    expect(runs.right).toHaveBeenCalledOnce();
    expect(useUiStore.getState().commandPaletteOpen).toBe(false);
  });

  it('resets the selection to the top result when the query changes', async () => {
    const { user } = setup();
    await user.keyboard('{ArrowDown}{ArrowDown}');
    await user.type(screen.getByRole('combobox'), 'toggle');
    expect(selectedName()).toBe('Toggle left sidebar');
  });

  it('runs a command on click', async () => {
    const { runs, user } = setup();
    await user.click(screen.getByText('Reset layout'));
    expect(runs.reset).toHaveBeenCalledOnce();
    expect(useUiStore.getState().commandPaletteOpen).toBe(false);
  });

  it('closes on Escape and on backdrop click without running anything', async () => {
    const { runs, user } = setup();
    await user.keyboard('{Escape}');
    expect(useUiStore.getState().commandPaletteOpen).toBe(false);

    act(() => useUiStore.setState({ commandPaletteOpen: true }));
    await user.click(screen.getByTestId('command-palette-backdrop'));
    expect(useUiStore.getState().commandPaletteOpen).toBe(false);
    expect(Object.values(runs).every((fn) => fn.mock.calls.length === 0)).toBe(true);
  });
});
