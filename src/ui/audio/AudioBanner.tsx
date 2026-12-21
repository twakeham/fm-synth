import { CircleX, Volume2 } from 'lucide-react';
import { audioEngine } from '@/audio/engine';
import { useEngineStore } from '@/state/engineStore';
import './AudioBanner.css';

/** Floating prompt over the canvas until audio is running. */
export function AudioBanner() {
  const status = useEngineStore((s) => s.status);
  const error = useEngineStore((s) => s.error);
  if (status === 'running') return null;

  if (status === 'unsupported' || status === 'error') {
    return (
      <div className="audio-banner is-warning" role="status" data-testid="audio-banner">
        <CircleX size={14} aria-hidden="true" />
        {status === 'unsupported'
          ? 'This browser does not support Web Audio.'
          : `Audio failed to start: ${error ?? 'unknown error'}`}
      </div>
    );
  }

  const label = status === 'suspended' ? 'Audio is paused' : 'Audio is off';
  return (
    <div className="audio-banner" role="status" data-testid="audio-banner">
      <span>{label}</span>
      <button
        type="button"
        className="mod-cta audio-banner-button"
        data-testid="enable-audio"
        onClick={() => void audioEngine.start()}
      >
        <Volume2 size={14} aria-hidden="true" />
        {status === 'suspended' ? 'Resume audio' : 'Click to enable audio'}
      </button>
    </div>
  );
}
