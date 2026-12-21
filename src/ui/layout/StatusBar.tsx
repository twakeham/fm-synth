import { VolumeX } from 'lucide-react';
import { formatHotkey } from '@/commands/hotkeys';

export function StatusBar() {
  return (
    <footer className="status-bar" data-testid="status-bar">
      <span className="status-bar-item" data-testid="status-audio">
        <VolumeX size={13} aria-hidden="true" />
        Audio off
      </span>
      <span className="status-bar-item status-bar-hint">
        {formatHotkey({ mod: true, key: 'p' })} for commands
      </span>
    </footer>
  );
}
