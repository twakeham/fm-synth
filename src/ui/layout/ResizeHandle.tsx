import { useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { SIDEBAR_MAX_WIDTH, SIDEBAR_MIN_WIDTH } from '@/state/uiStore';

export const RESIZE_KEYBOARD_STEP = 16;

interface ResizeHandleProps {
  /** Which panel this handle resizes; determines axis and drag direction. */
  side: 'left' | 'right' | 'bottom';
  /** Current width (sidebars) or height (bottom panel) in px. */
  size: number;
  min?: number;
  max?: number;
  label: string;
  onResize: (size: number) => void;
  onReset: () => void;
  testId?: string;
}

export function ResizeHandle({
  side,
  size,
  min = SIDEBAR_MIN_WIDTH,
  max = SIDEBAR_MAX_WIDTH,
  label,
  onResize,
  onReset,
  testId,
}: ResizeHandleProps) {
  const drag = useRef<{ start: number; startSize: number } | null>(null);
  const vertical = side === 'bottom';
  // Dragging away from the panel grows it.
  const direction = side === 'left' ? 1 : -1;
  const coordinate = (event: PointerEvent) => (vertical ? event.clientY : event.clientX);

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    drag.current = { start: coordinate(event), startSize: size };
    document.body.classList.add(vertical ? 'is-resizing-rows' : 'is-resizing');
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    onResize(drag.current.startSize + direction * (coordinate(event) - drag.current.start));
  };

  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    drag.current = null;
    event.currentTarget.releasePointerCapture?.(event.pointerId);
    document.body.classList.remove('is-resizing', 'is-resizing-rows');
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const deltas: Record<string, number> = vertical
      ? { ArrowUp: RESIZE_KEYBOARD_STEP, ArrowDown: -RESIZE_KEYBOARD_STEP }
      : {
          ArrowRight: RESIZE_KEYBOARD_STEP * direction,
          ArrowLeft: -RESIZE_KEYBOARD_STEP * direction,
        };
    const delta = deltas[event.key];
    if (delta !== undefined) {
      event.preventDefault();
      onResize(size + delta);
    } else if (event.key === 'Home') {
      event.preventDefault();
      onResize(min);
    } else if (event.key === 'End') {
      event.preventDefault();
      onResize(max);
    }
  };

  return (
    // A focusable separator is an interactive ARIA widget (window splitter pattern).
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <div
      className={`resize-handle resize-handle-${side}`}
      role="separator"
      aria-orientation={vertical ? 'horizontal' : 'vertical'}
      aria-label={label}
      aria-valuenow={size}
      aria-valuemin={min}
      aria-valuemax={max}
      tabIndex={0}
      data-testid={testId}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onDoubleClick={onReset}
      onKeyDown={onKeyDown}
    />
  );
}
