import {
  Boxes,
  FolderOpen,
  PanelBottom,
  PanelLeft,
  SquareTerminal,
  Volume2,
  VolumeX,
  type LucideIcon,
} from 'lucide-react';
import { audioEngine } from '@/audio/engine';
import { formatHotkey } from '@/commands/hotkeys';
import { useEngineStore } from '@/state/engineStore';
import { useUiStore } from '@/state/uiStore';

interface RibbonButtonProps {
  icon: LucideIcon;
  label: string;
  tooltip?: string;
  active?: boolean;
  testId: string;
  onClick: () => void;
}

function RibbonButton({ icon: Icon, label, tooltip, active, testId, onClick }: RibbonButtonProps) {
  return (
    <button
      type="button"
      className={`clickable-icon ribbon-button${active ? ' is-active' : ''}`}
      aria-label={label}
      aria-pressed={active}
      title={tooltip ?? label}
      data-testid={testId}
      onClick={onClick}
    >
      <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
    </button>
  );
}

export function Ribbon() {
  const leftOpen = useUiStore((s) => s.leftSidebarOpen);
  const leftView = useUiStore((s) => s.leftSidebarView);
  const bottomOpen = useUiStore((s) => s.bottomPanelOpen);
  const audioOn = useEngineStore((s) => s.status === 'running');
  const ui = useUiStore.getState;

  return (
    <nav className="ribbon" aria-label="Ribbon" data-testid="ribbon">
      <RibbonButton
        icon={PanelLeft}
        label="Toggle left sidebar"
        active={leftOpen}
        testId="ribbon-toggle-left-sidebar"
        onClick={() => ui().toggleLeftSidebar()}
      />
      <div className="ribbon-divider" />
      <RibbonButton
        icon={Boxes}
        label="Node palette"
        active={leftOpen && leftView === 'nodes'}
        testId="ribbon-node-palette"
        onClick={() => ui().showLeftSidebarView('nodes', { toggle: true })}
      />
      <RibbonButton
        icon={FolderOpen}
        label="Patch library"
        active={leftOpen && leftView === 'patches'}
        testId="ribbon-patch-library"
        onClick={() => ui().showLeftSidebarView('patches', { toggle: true })}
      />
      <RibbonButton
        icon={SquareTerminal}
        label="Open command palette"
        tooltip={`Open command palette (${formatHotkey({ mod: true, key: 'p' })})`}
        testId="ribbon-command-palette"
        onClick={() => ui().setCommandPaletteOpen(true)}
      />
      <RibbonButton
        icon={PanelBottom}
        label="Toggle bottom panel"
        active={bottomOpen}
        testId="ribbon-toggle-bottom-panel"
        onClick={() => ui().toggleBottomPanel()}
      />
      <div className="ribbon-spacer" />
      <RibbonButton
        icon={audioOn ? Volume2 : VolumeX}
        label="Toggle audio"
        tooltip={audioOn ? 'Pause audio' : 'Enable audio'}
        active={audioOn}
        testId="ribbon-toggle-audio"
        onClick={() => void audioEngine.toggle()}
      />
    </nav>
  );
}
