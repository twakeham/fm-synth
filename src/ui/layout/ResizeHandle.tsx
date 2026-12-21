import { useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { SIDEBAR_MAX_WIDTH, SIDEBAR_MIN_WIDTH } from '@/state/uiStore';

export const RESIZE_KEYBOARD_STEP = 16;

interface ResizeHandleProps {
  /** Which sidebar this handle resizes; determines drag direction. */
  side: 'left' | 'right';
  width: number;
  label: string;
  onResize: (width: number) => void;
  onReset: () => void;
  testId?: string;
}

export function ResizeHandle({ side, width, label, onResize, onReset, testId }: ResizeHandleProps) {
  const drag = useRef<{ startX: number; startWidth: number } | null>(null);
  // Dragging away from the sidebar grows it.
  const direction = side === 'left' ? 1 : -1;

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    drag.current = { startX: event.clientX, startWidth: width };
    document.body.classList.add('is-resizing');
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    onResize(drag.current.startWidth + direction * (event.clientX - drag.current.startX));
  };

  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    drag.current = null;
    event.currentTarget.releasePointerCapture?.(event.pointerId);
    document.body.classList.remove('is-resizing');
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const deltas: Record<string, number> = {
      ArrowRight: RESIZE_KEYBOARD_STEP * direction,
      ArrowLeft: -RESIZE_KEYBOARD_STEP * direction,
    };
    const delta = deltas[event.key];
    if (delta !== undefined) {
      event.preventDefault();
      onResize(width + delta);
    } else if (event.key === 'Home') {
      event.preventDefault();
      onResize(SIDEBAR_MIN_WIDTH);
    } else if (event.key === 'End') {
      event.preventDefault();
      onResize(SIDEBAR_MAX_WIDTH);
    }
  };

  return (
    // A focusable separator is an interactive ARIA widget (window splitter pattern).
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <div
      className={`resize-handle resize-handle-${side}`}
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuenow={width}
      aria-valuemin={SIDEBAR_MIN_WIDTH}
      aria-valuemax={SIDEBAR_MAX_WIDTH}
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
