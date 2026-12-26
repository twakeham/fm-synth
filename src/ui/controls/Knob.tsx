import { useEffect, useEffectEvent, useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { clampNumber, formatParamValue, fromNormalized, toNormalized } from '@/model/params';
import type { NumberParamSpec } from '@/model/types';
import './Knob.css';

/** Vertical drag distance (px) that sweeps the full range. */
export const KNOB_DRAG_RANGE_PX = 150;
const FINE_FACTOR = 0.1;
const SWEEP_DEGREES = 270;

interface KnobProps {
  spec: NumberParamSpec;
  value: number;
  label: string;
  onChange: (value: number) => void;
  size?: number;
  showValue?: boolean;
  /** Scroll to adjust (Shift for fine). Off on the canvas, where the wheel zooms. */
  wheel?: boolean;
  testId?: string;
}

function polar(angleDeg: number, radius: number): [number, number] {
  const a = (angleDeg * Math.PI) / 180;
  return [12 + radius * Math.sin(a), 12 - radius * Math.cos(a)];
}

function arcPath(fromDeg: number, toDeg: number, radius: number): string {
  const [x1, y1] = polar(fromDeg, radius);
  const [x2, y2] = polar(toDeg, radius);
  const largeArc = toDeg - fromDeg > 180 ? 1 : 0;
  return `M ${x1.toFixed(3)} ${y1.toFixed(3)} A ${radius} ${radius} 0 ${largeArc} 1 ${x2.toFixed(3)} ${y2.toFixed(3)}`;
}

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

/**
 * Rotary knob. Drag vertically (Shift for fine), double-click to reset,
 * use arrow/Page/Home/End keys, or (with `wheel`) scroll. Exposed as an
 * ARIA slider.
 */
export function Knob({
  spec,
  value,
  label,
  onChange,
  size = 20,
  showValue = true,
  wheel = false,
  testId,
}: KnobProps) {
  const drag = useRef<{ t: number; y: number } | null>(null);
  const element = useRef<HTMLDivElement>(null);
  const t = toNormalized(spec, value);
  const start = -SWEEP_DEGREES / 2;
  const angle = start + t * SWEEP_DEGREES;
  const text = formatParamValue(spec, value);

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    event.currentTarget.focus();
    drag.current = { t, y: event.clientY };
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    const dy = drag.current.y - event.clientY;
    const sensitivity = (event.shiftKey ? FINE_FACTOR : 1) / KNOB_DRAG_RANGE_PX;
    drag.current = { t: clamp01(drag.current.t + dy * sensitivity), y: event.clientY };
    const next = fromNormalized(spec, drag.current.t);
    if (next !== value) onChange(next);
  };

  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    drag.current = null;
    event.currentTarget.releasePointerCapture?.(event.pointerId);
  };

  const nudge = (deltaT: number, direction: 1 | -1) => {
    let next = fromNormalized(spec, t + deltaT * direction);
    // Coarse steps can round back to the same value; move at least one step.
    if (next === value && spec.step) next = clampNumber(spec, value + spec.step * direction);
    if (next !== value) onChange(next);
  };

  const onWheel = useEffectEvent((event: WheelEvent) => {
    if (event.deltaY === 0) return;
    event.preventDefault();
    nudge(event.shiftKey ? 0.001 : 0.01, event.deltaY < 0 ? 1 : -1);
  });
  // React's wheel listeners are passive, so stopping the sidebar from
  // scrolling needs a native, non-passive listener.
  useEffect(() => {
    const el = element.current;
    if (!wheel || !el) return;
    const listener = (event: WheelEvent) => onWheel(event);
    el.addEventListener('wheel', listener, { passive: false });
    return () => el.removeEventListener('wheel', listener);
  }, [wheel]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const small = event.shiftKey ? 0.001 : 0.01;
    switch (event.key) {
      case 'ArrowUp':
      case 'ArrowRight':
        nudge(small, 1);
        break;
      case 'ArrowDown':
      case 'ArrowLeft':
        nudge(small, -1);
        break;
      case 'PageUp':
        nudge(0.1, 1);
        break;
      case 'PageDown':
        nudge(0.1, -1);
        break;
      case 'Home':
        onChange(spec.min);
        break;
      case 'End':
        onChange(spec.max);
        break;
      default:
        return;
    }
    event.preventDefault();
    event.stopPropagation();
  };

  return (
    <div
      ref={element}
      className={`knob nodrag nopan${wheel ? ' nowheel' : ''}`}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={spec.min}
      aria-valuemax={spec.max}
      aria-valuenow={value}
      aria-valuetext={text}
      title={`${label}: ${text}`}
      data-testid={testId}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onDoubleClick={(e) => {
        e.stopPropagation();
        onChange(spec.default);
      }}
      onKeyDown={onKeyDown}
    >
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
        <path className="knob-track" d={arcPath(start, start + SWEEP_DEGREES, 9)} />
        {t > 0.001 && <path className="knob-fill" d={arcPath(start, angle, 9)} />}
        <line
          className="knob-pointer"
          x1="12"
          y1="12"
          x2={polar(angle, 7)[0]}
          y2={polar(angle, 7)[1]}
        />
      </svg>
      {showValue && <span className="knob-value">{text}</span>}
    </div>
  );
}
