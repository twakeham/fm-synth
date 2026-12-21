import { useEffect, useRef, useState } from 'react';
import { getLiveAnalysers, getPreviewCapture } from '@/audio/probes';
import { SCOPE_CHANNELS } from './audio';
import {
  FULL_SCALE,
  SILENCE_AMPLITUDE,
  SPECTRUM_MIN_DB,
  amplitudeToY,
  estimateFrequency,
  findSharedTrigger,
  peakAmplitude,
  spectrumPoints,
  updateClipHold,
  waveformPoints,
} from './draw';
import './scope.css';

const CHANNEL_COLOR_VARS = ['--scope-1', '--scope-2', '--scope-3', '--scope-4'];
const CHANNEL_FALLBACK_COLORS = ['#7f6df2', '#2ec4b6', '#f0a35e', '#e5678a'];
const ALL_CHANNELS = Array.from({ length: SCOPE_CHANNELS }, (_, i) => i);

type Source = 'live' | 'preview' | 'none';

interface DisplayStatus {
  source: Source;
  /** 1-based channel numbers currently showing a signal. */
  active: string;
  /** 1-based channel numbers whose clip warning is lit. */
  clipping: string;
  /** Channel-1 fundamental (Hz, 0.1 resolution) in scope mode; null otherwise. */
  frequency: number | null;
}

const INITIAL_STATUS: DisplayStatus = { source: 'none', active: '', clipping: '', frequency: null };

const sameStatus = (a: DisplayStatus, b: DisplayStatus) =>
  a.source === b.source &&
  a.active === b.active &&
  a.clipping === b.clipping &&
  a.frequency === b.frequency;

function cssVar(el: Element, name: string, fallback: string): string {
  return getComputedStyle(el).getPropertyValue(name).trim() || fallback;
}

export interface ScopeDisplayProps {
  /** The Scope node whose channels are shown. */
  nodeId: string;
  mode: 'scope' | 'spectrum';
  range: number;
  windowMs: number;
  /** 0-based indices of the channels that have an input connected. */
  connected: readonly number[];
  /** Canvas height in px; when omitted the canvas fills its container's height. */
  height?: number;
  testId?: string;
}

/**
 * Waveform/spectrum display for up to four channels of a Scope node. Reads
 * live analysers while audio runs, otherwise a static offline-rendered
 * preview, so the picture follows parameter changes even when nothing is
 * playing. Used by the node itself and by the bottom-panel scope.
 */
export function ScopeDisplay({
  nodeId,
  mode,
  range,
  windowMs,
  connected,
  height: cssHeight,
  testId = 'scope-canvas',
}: ScopeDisplayProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState<DisplayStatus>(INITIAL_STATUS);
  const connectedKey = connected.join(',');

  useEffect(() => {
    const canvas = canvasRef.current;
    const g = canvas?.getContext('2d');
    if (!canvas || !g) return;
    const channels = connectedKey ? connectedKey.split(',').map(Number) : [];

    const colors = {
      channels: CHANNEL_COLOR_VARS.map((v, i) => cssVar(canvas, v, CHANNEL_FALLBACK_COLORS[i]!)),
      grid: cssVar(canvas, '--background-modifier-border', '#363636'),
      text: cssVar(canvas, '--text-faint', '#666'),
      clip: cssVar(canvas, '--text-error', '#fb464c'),
    };
    let visible = true;
    const observer =
      typeof IntersectionObserver === 'function'
        ? new IntersectionObserver(([entry]) => (visible = entry?.isIntersecting ?? true))
        : null;
    observer?.observe(canvas);

    const buffers = new Map<number, Float32Array<ArrayBuffer>>();
    const buffer = (channel: number, size: number) => {
      let b = buffers.get(channel);
      if (b?.length !== size) {
        b = new Float32Array(size);
        buffers.set(channel, b);
      }
      return b;
    };
    let last = INITIAL_STATUS;
    const clipHold = new Map<number, number>();
    let raf = 0;

    const draw = () => {
      raf = requestAnimationFrame(draw);
      if (!visible) return;

      const dpr = window.devicePixelRatio || 1;
      const width = Math.round(canvas.clientWidth * dpr);
      const height = Math.round(canvas.clientHeight * dpr);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      g.clearRect(0, 0, width, height);

      g.strokeStyle = colors.grid;
      g.lineWidth = dpr;
      g.beginPath();
      if (mode === 'scope') {
        g.moveTo(0, height / 2);
        g.lineTo(width, height / 2);
      } else {
        for (const db of [-25, -50, -75]) {
          const y = height * (db / SPECTRUM_MIN_DB);
          g.moveTo(0, y);
          g.lineTo(width, y);
        }
      }
      g.stroke();

      const live = getLiveAnalysers(nodeId);
      const capture = live ? null : getPreviewCapture(nodeId);
      const source: Source = live ? 'live' : capture ? 'preview' : 'none';
      const sampleRate = live?.[0]?.context.sampleRate ?? capture?.sampleRate ?? 48000;

      // Time-domain data is read in both views: it drives clip detection.
      const series: { channel: number; wave: Float32Array; spectrum?: Float32Array }[] = [];
      const peaks = new Map<number, number>();
      for (const channel of channels) {
        const analyser = live?.[channel];
        let wave: Float32Array | undefined;
        let spectrum: Float32Array | undefined;
        if (analyser) {
          const w = buffer(channel, analyser.fftSize);
          analyser.getFloatTimeDomainData(w);
          wave = w;
          if (mode === 'spectrum') {
            const s = buffer(channel + SCOPE_CHANNELS, analyser.frequencyBinCount);
            analyser.getFloatFrequencyData(s);
            spectrum = s;
          }
        } else {
          wave = capture?.timeDomain[channel];
          spectrum = mode === 'spectrum' ? capture?.spectrum[channel] : undefined;
        }
        if (!wave) continue;
        const peak = peakAmplitude(wave);
        peaks.set(channel, peak);
        if (peak <= SILENCE_AMPLITUDE) continue;
        series.push(spectrum ? { channel, wave, spectrum } : { channel, wave });
      }
      const clipping = updateClipHold(clipHold, peaks, performance.now());

      if (mode === 'scope' && range > FULL_SCALE) {
        // Mark full scale so overshoot is easy to judge.
        g.strokeStyle = colors.clip;
        g.globalAlpha = 0.5;
        g.setLineDash([4 * dpr, 4 * dpr]);
        g.beginPath();
        for (const level of [FULL_SCALE, -FULL_SCALE]) {
          const y = amplitudeToY(level, height, range);
          g.moveTo(0, y);
          g.lineTo(width, y);
        }
        g.stroke();
        g.setLineDash([]);
        g.globalAlpha = 1;
      }

      const length = mode === 'scope' ? Math.max(2, Math.round((windowMs / 1000) * sampleRate)) : 0;
      const trigger =
        mode === 'scope'
          ? findSharedTrigger(
              series.map((s) => s.wave),
              length,
            )
          : 0;

      for (const { channel, wave, spectrum } of series) {
        const color = colors.channels[channel]!;
        const points =
          mode === 'scope'
            ? waveformPoints(
                wave,
                trigger,
                Math.min(length, wave.length - trigger),
                width,
                height,
                range,
              )
            : spectrum
              ? spectrumPoints(spectrum, sampleRate, width, height)
              : null;
        if (!points) continue;
        g.strokeStyle = color;
        g.lineWidth = 1.5 * dpr;
        g.lineJoin = 'round';
        g.beginPath();
        points.forEach((y, x) => (x === 0 ? g.moveTo(x, y) : g.lineTo(x, y)));
        g.stroke();
        if (mode === 'spectrum') {
          g.lineTo(width, height);
          g.lineTo(0, height);
          g.closePath();
          g.globalAlpha = 0.14;
          g.fillStyle = color;
          g.fill();
          g.globalAlpha = 1;
        }
      }

      if (!series.length) {
        g.fillStyle = colors.text;
        g.font = `${11 * dpr}px sans-serif`;
        g.textAlign = 'center';
        g.fillText(
          channels.length ? 'No signal' : 'Connect an input',
          width / 2,
          height / 2 - 6 * dpr,
        );
      }

      const lead = series.find((s) => s.channel === 0);
      const frequency = mode === 'scope' && lead ? estimateFrequency(lead.wave, sampleRate) : null;
      const next: DisplayStatus = {
        source,
        active: series.map((s) => s.channel + 1).join(','),
        clipping: clipping.map((ch) => ch + 1).join(','),
        frequency: frequency === null ? null : Math.round(frequency * 10) / 10,
      };
      if (!sameStatus(next, last)) {
        last = next;
        setStatus(next);
      }
    };
    raf = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(raf);
      observer?.disconnect();
    };
  }, [nodeId, mode, windowMs, range, connectedKey]);

  const clippingChannels = status.clipping ? status.clipping.split(',').map(Number) : [];

  return (
    <div className={`scope-display${cssHeight === undefined ? ' is-fill' : ''}`}>
      <div className="scope-screen">
        <canvas
          ref={canvasRef}
          className="scope-canvas nodrag"
          style={cssHeight === undefined ? undefined : { height: cssHeight }}
          role="img"
          aria-label={mode === 'scope' ? 'Waveform display' : 'Spectrum display'}
          data-testid={testId}
          data-mode={mode}
          data-range={range}
          data-source={status.source}
          data-signal={status.active !== ''}
          data-channels={status.active}
          data-clipping={status.clipping}
          data-frequency={status.frequency ?? ''}
        />
        {clippingChannels.length > 0 && (
          <span
            className="scope-clip"
            role="alert"
            title="Signal exceeds ±1.0 (full scale) and would clip if sent to the output"
            data-testid="scope-clip"
          >
            Clip {status.clipping}
          </span>
        )}
        {status.source === 'preview' && status.active !== '' && (
          <span className="scope-badge" title="Audio is off: showing an offline-rendered preview">
            Preview
          </span>
        )}
      </div>
      <div className="scope-footer">
        <div className="scope-legend" aria-label="Channels">
          {ALL_CHANNELS.map((ch) => (
            <span
              key={ch}
              className={`scope-legend-item${connected.includes(ch) ? ' is-connected' : ''}${
                clippingChannels.includes(ch + 1) ? ' is-clipping' : ''
              }`}
              style={{ color: `var(${CHANNEL_COLOR_VARS[ch]})` }}
            >
              ● <span className="scope-legend-label">{ch + 1}</span>
            </span>
          ))}
        </div>
        {mode === 'spectrum' ? (
          <div className="scope-axis" aria-hidden="true">
            <span>20</span>
            <span>200</span>
            <span>2k</span>
            <span>20k Hz</span>
          </div>
        ) : (
          <span className="scope-range" aria-hidden="true">
            ±{range}
          </span>
        )}
      </div>
    </div>
  );
}
