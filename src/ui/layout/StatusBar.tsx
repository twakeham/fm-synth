import { TriangleAlert, Volume2, VolumeX } from 'lucide-react';
import { audioEngine, type AudioStatus } from '@/audio/engine';
import { formatHotkey } from '@/commands/hotkeys';
import { useEngineStore } from '@/state/engineStore';

function audioLabel(status: AudioStatus, sampleRate: number | null): string {
  switch (status) {
    case 'running':
      return sampleRate ? `Audio on · ${(sampleRate / 1000).toFixed(1)} kHz` : 'Audio on';
    case 'suspended':
      return 'Audio paused';
    case 'unsupported':
      return 'Audio unsupported';
    case 'error':
      return 'Audio error';
    case 'off':
      return 'Audio off';
  }
}

export function StatusBar() {
  const status = useEngineStore((s) => s.status);
  const sampleRate = useEngineStore((s) => s.sampleRate);
  const voices = useEngineStore((s) => s.voices);
  const overloaded = useEngineStore((s) => s.overloaded);
  const running = status === 'running';
  const Icon = running ? Volume2 : VolumeX;

  return (
    <footer className="status-bar" data-testid="status-bar">
      {overloaded && running && (
        <span
          className="status-bar-item is-warning"
          data-testid="status-overload"
          role="status"
          title="The audio can't keep up and is glitching. Play fewer notes, lower the Voices count, or remove operators or effects."
        >
          <TriangleAlert size={13} aria-hidden="true" />
          Audio overloaded
        </span>
      )}
      {voices.total > 0 && (
        <span
          className={`status-bar-item${voices.active ? ' is-on' : ''}`}
          data-testid="status-voices"
          title="Voices sounding / polyphony (set on the Voices node)"
        >
          Voices {voices.active}/{voices.total}
        </span>
      )}
      <button
        type="button"
        className={`status-bar-item status-bar-button${running ? ' is-on' : ''}`}
        data-testid="status-audio"
        disabled={status === 'unsupported'}
        title={running ? 'Pause audio' : 'Enable audio'}
        onClick={() => void audioEngine.toggle()}
      >
        <Icon size={13} aria-hidden="true" />
        {audioLabel(status, sampleRate)}
      </button>
      <span className="status-bar-item status-bar-hint">
        {formatHotkey({ mod: true, key: 'p' })} for commands
      </span>
    </footer>
  );
}
