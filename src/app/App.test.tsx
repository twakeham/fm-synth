import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { commandRegistry } from '@/commands/registry';
import { DEFAULT_LAYOUT, useUiStore } from '@/state/uiStore';
import { createInitialWorkspace, useWorkspaceStore } from '@/state/workspaceStore';
import { App } from './App';
import { CORE_COMMAND_IDS } from './coreCommands';

beforeEach(() => {
  useUiStore.setState({ ...DEFAULT_LAYOUT, commandPaletteOpen: false });
  useWorkspaceStore.setState(createInitialWorkspace());
});

describe('App shell', () => {
  it('renders the Obsidian-style layout regions', () => {
    render(<App />);
    for (const id of [
      'ribbon',
      'left-sidebar',
      'tab-bar',
      'graph-canvas',
      'right-sidebar',
      'bottom-panel',
      'status-bar',
    ]) {
      expect(screen.getByTestId(id)).toBeInTheDocument();
    }
  });

  it('registers core commands while mounted', () => {
    const { unmount } = render(<App />);
    expect(commandRegistry.get(CORE_COMMAND_IDS.toggleLeftSidebar)).toBeDefined();
    unmount();
    expect(commandRegistry.get(CORE_COMMAND_IDS.toggleLeftSidebar)).toBeUndefined();
  });

  it('opens the command palette with Ctrl+P and runs a command', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.keyboard('{Control>}p{/Control}');
    expect(screen.getByRole('dialog', { name: 'Command palette' })).toBeInTheDocument();

    await user.keyboard('toggle right{Enter}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByTestId('right-sidebar')).not.toBeInTheDocument();
  });

  it('toggles sidebars and the keyboard panel from the ribbon and tab bar', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByTestId('ribbon-toggle-left-sidebar'));
    expect(screen.queryByTestId('left-sidebar')).not.toBeInTheDocument();
    await user.click(screen.getByTestId('ribbon-patch-library'));
    expect(screen.getByTestId('left-sidebar-view-patches')).toBeInTheDocument();
    await user.click(screen.getByTestId('ribbon-patch-library'));
    expect(screen.queryByTestId('left-sidebar')).not.toBeInTheDocument();

    await user.click(screen.getByTestId('toggle-right-sidebar'));
    expect(screen.queryByTestId('right-sidebar')).not.toBeInTheDocument();

    await user.click(screen.getByTestId('ribbon-toggle-bottom-panel'));
    expect(screen.queryByTestId('bottom-panel')).not.toBeInTheDocument();
  });

  it('opens, switches and closes tabs, showing an empty state when none remain', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByTestId('new-tab'));

    const tabList = screen.getByRole('tablist', { name: 'Open patches' });
    expect(within(tabList).getAllByRole('tab')).toHaveLength(2);
    expect(within(tabList).getByRole('tab', { name: 'Untitled patch 2' })).toHaveAttribute(
      'aria-selected',
      'true',
    );

    await user.click(screen.getByRole('button', { name: 'Close Untitled patch 2' }));
    await user.click(screen.getByRole('button', { name: 'Close Untitled patch' }));
    expect(screen.getByTestId('no-open-patch')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Create new patch' }));
    expect(screen.getByTestId('graph-canvas')).toBeInTheDocument();
  });
});
