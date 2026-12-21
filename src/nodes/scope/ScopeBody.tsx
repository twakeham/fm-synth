import { useEffect, useMemo, useRef, useState } from 'react';
import { numberParam } from '@/audio/params';
import { getLiveAnalysers, getPreviewCapture } from '@/audio/probes';
import type { NodeBodyProps } from '../types';
import { SCOPE_CHANNELS, scopeInputId } from './audio';
import {
  SILENCE_AMPLITUDE,
  SPECTRUM_MIN_DB,
  estimateFrequency,
  findSharedTrigger,
  peakAmplitude,
  spectrumPoints,
  waveformPoints,
} from './draw';
import './scope.css';

const HEIGHT = 110;
const CHANNEL_COLOR_VARS = ['--scope-1', '--scope-2', '--scope-3', '--scope-4'];
const CHANNEL_FALLBACK_COLORS = ['#7f6df2', '#2ec4b6', '#f0a35e', '#e5678a'];
const ALL_CHANNELS = Array.from({ length: SCOPE_CHANNELS }, (_, i) => i);

type Source = 'live' | 'preview' | 'none';

interface DisplayStatus {
  source: Source;
  /** 1-based channel numbers currently showing a signal. */
  active: string;
  /** Channel-1 fundamental (Hz, 0.1 resolution) in scope mode; null otherwise. */
  frequency: number | null;
}

const sameStatus = (a: DisplayStatus, b: DisplayStatus) =>
  a.source === b.source && a.active === b.active && a.frequency === b.frequency;

function cssVar(el: Element, name: string, fallback: string): string {
  return getComputedStyle(el).getPropertyValue(name).trim() || fallback;
}

/**
 * Waveform/spectrum display for up to four channels. Reads live analysers
 * while audio runs, otherwise a static offline-rendered preview, so the
 * picture follows parameter changes even when nothing is playing.
 */
export function ScopeBody({ nodeId, node, connectedInputs }: NodeBodyProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState<DisplayStatus>({
    source: 'none',
    active: '',
    frequency: null,
  });
  const mode = node.params['mode'] === 'spectrum' ? 'spectrum' : 'scope';
  const windowMs = numberParam(node.params['window'], 10);
  const connected = useMemo(
    () => ALL_CHANNELS.filter((ch) => connectedInputs.has(scopeInputId(ch))),
    [connectedInputs],
  );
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
    let last: DisplayStatus = { source: 'none', active: '', frequency: null };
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

      const series: { channel: number; data: Float32Array }[] = [];
      for (const channel of channels) {
        const analyser = live?.[channel];
        let data: Float32Array | undefined;
        if (mode === 'scope') {
          if (analyser) {
            const b = buffer(channel, analyser.fftSize);
            analyser.getFloatTimeDomainData(b);
            data = b;
          } else data = capture?.timeDomain[channel];
        } else if (analyser) {
          const b = buffer(channel, analyser.frequencyBinCount);
          analyser.getFloatFrequencyData(b);
          data = b;
        } else data = capture?.spectrum[channel];
        const hasSignal =
          data &&
          (mode === 'scope'
            ? peakAmplitude(data) > SILENCE_AMPLITUDE
            : data.some((db) => db > SPECTRUM_MIN_DB + 10));
        if (data && hasSignal) series.push({ channel, data });
      }

      const length = mode === 'scope' ? Math.max(2, Math.round((windowMs / 1000) * sampleRate)) : 0;
      const trigger =
        mode === 'scope'
          ? findSharedTrigger(
              series.map((s) => s.data),
              length,
            )
          : 0;

      for (const { channel, data } of series) {
        const color = colors.channels[channel]!;
        const points =
          mode === 'scope'
            ? waveformPoints(data, trigger, Math.min(length, data.length - trigger), width, height)
            : spectrumPoints(data, sampleRate, width, height);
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
      const frequency = mode === 'scope' && lead ? estimateFrequency(lead.data, sampleRate) : null;
      const next: DisplayStatus = {
        source,
        active: series.map((s) => s.channel + 1).join(','),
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
  }, [nodeId, mode, windowMs, connectedKey]);

  return (
    <div className="scope-body">
      <div className="scope-screen">
        <canvas
          ref={canvasRef}
          className="scope-canvas nodrag"
          style={{ height: HEIGHT }}
          role="img"
          aria-label={mode === 'scope' ? 'Waveform display' : 'Spectrum display'}
          data-testid="scope-canvas"
          data-mode={mode}
          data-source={status.source}
          data-signal={status.active !== ''}
          data-channels={status.active}
          data-frequency={status.frequency ?? ''}
        />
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
              className={`scope-legend-item${connected.includes(ch) ? ' is-connected' : ''}`}
              style={{ color: `var(${CHANNEL_COLOR_VARS[ch]})` }}
            >
              ● <span className="scope-legend-label">{ch + 1}</span>
            </span>
          ))}
        </div>
        {mode === 'spectrum' && (
          <div className="scope-axis" aria-hidden="true">
            <span>20</span>
            <span>200</span>
            <span>2k</span>
            <span>20k Hz</span>
          </div>
        )}
      </div>
    </div>
  );
}
