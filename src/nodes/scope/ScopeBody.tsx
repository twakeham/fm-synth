import { useEffect, useRef, useState } from 'react';
import { numberParam } from '@/audio/params';
import { getNodeAnalyser } from '@/audio/probes';
import type { NodeBodyProps } from '../types';
import {
  SILENCE_AMPLITUDE,
  SPECTRUM_MIN_DB,
  findTrigger,
  peakAmplitude,
  spectrumPoints,
  waveformPoints,
} from './draw';
import './scope.css';

const HEIGHT = 110;

function cssVar(el: Element, name: string, fallback: string): string {
  return getComputedStyle(el).getPropertyValue(name).trim() || fallback;
}

/** Live waveform/spectrum display, redrawn every animation frame while visible. */
export function ScopeBody({ nodeId, node }: NodeBodyProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hasSignal, setHasSignal] = useState(false);
  const mode = node.params['mode'] === 'spectrum' ? 'spectrum' : 'scope';
  const windowMs = numberParam(node.params['window'], 10);

  useEffect(() => {
    const canvas = canvasRef.current;
    const g = canvas?.getContext('2d');
    if (!canvas || !g) return;

    const colors = {
      trace: cssVar(canvas, '--port-audio', '#7f6df2'),
      grid: cssVar(canvas, '--background-modifier-border', '#363636'),
      text: cssVar(canvas, '--text-faint', '#666'),
    };
    let visible = true;
    const observer =
      typeof IntersectionObserver === 'function'
        ? new IntersectionObserver(([entry]) => (visible = entry?.isIntersecting ?? true))
        : null;
    observer?.observe(canvas);

    let samples = new Float32Array(0);
    let spectrum = new Float32Array(0);
    let lastSignal = false;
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

      const analyser = getNodeAnalyser(nodeId);
      let points: number[] | null = null;
      let signal = false;
      if (analyser) {
        const sampleRate = analyser.context.sampleRate;
        if (mode === 'scope') {
          if (samples.length !== analyser.fftSize) samples = new Float32Array(analyser.fftSize);
          analyser.getFloatTimeDomainData(samples);
          const length = Math.min(
            samples.length,
            Math.max(2, Math.round((windowMs / 1000) * sampleRate)),
          );
          signal = peakAmplitude(samples) > SILENCE_AMPLITUDE;
          points = waveformPoints(samples, findTrigger(samples, length), length, width, height);
        } else {
          if (spectrum.length !== analyser.frequencyBinCount) {
            spectrum = new Float32Array(analyser.frequencyBinCount);
          }
          analyser.getFloatFrequencyData(spectrum);
          signal = spectrum.some((db) => db > SPECTRUM_MIN_DB + 10);
          points = spectrumPoints(spectrum, sampleRate, width, height);
        }
      }

      if (points && signal) {
        g.strokeStyle = colors.trace;
        g.lineWidth = 1.5 * dpr;
        g.lineJoin = 'round';
        g.beginPath();
        points.forEach((y, x) => (x === 0 ? g.moveTo(x, y) : g.lineTo(x, y)));
        g.stroke();
        if (mode === 'spectrum') {
          g.lineTo(width, height);
          g.lineTo(0, height);
          g.closePath();
          g.globalAlpha = 0.18;
          g.fillStyle = colors.trace;
          g.fill();
          g.globalAlpha = 1;
        }
      } else {
        g.fillStyle = colors.text;
        g.font = `${11 * dpr}px sans-serif`;
        g.textAlign = 'center';
        g.fillText(analyser ? 'No signal' : 'Audio off', width / 2, height / 2 - 6 * dpr);
      }

      if (signal !== lastSignal) {
        lastSignal = signal;
        setHasSignal(signal);
      }
    };
    raf = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(raf);
      observer?.disconnect();
    };
  }, [nodeId, mode, windowMs]);

  return (
    <div className="scope-body">
      <canvas
        ref={canvasRef}
        className="scope-canvas nodrag"
        style={{ height: HEIGHT }}
        role="img"
        aria-label={mode === 'scope' ? 'Waveform display' : 'Spectrum display'}
        data-testid="scope-canvas"
        data-mode={mode}
        data-signal={hasSignal}
      />
      {mode === 'spectrum' && (
        <div className="scope-axis" aria-hidden="true">
          <span>20</span>
          <span>200</span>
          <span>2k</span>
          <span>20k Hz</span>
        </div>
      )}
    </div>
  );
}
