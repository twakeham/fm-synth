import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SIDEBAR_MAX_WIDTH, SIDEBAR_MIN_WIDTH } from '@/state/uiStore';
import { RESIZE_KEYBOARD_STEP, ResizeHandle } from './ResizeHandle';

function renderHandle(side: 'left' | 'right', width = 300) {
  const onResize = vi.fn();
  const onReset = vi.fn();
  render(
    <ResizeHandle side={side} width={width} label="Resize" onResize={onResize} onReset={onReset} />,
  );
  return { handle: screen.getByRole('separator', { name: 'Resize' }), onResize, onReset };
}

describe('ResizeHandle', () => {
  it('exposes the current width as an ARIA value', () => {
    const { handle } = renderHandle('left', 280);
    expect(handle).toHaveAttribute('aria-valuenow', '280');
    expect(handle).toHaveAttribute('aria-valuemin', String(SIDEBAR_MIN_WIDTH));
    expect(handle).toHaveAttribute('aria-valuemax', String(SIDEBAR_MAX_WIDTH));
  });

  it('grows the left sidebar when dragged right', () => {
    const { handle, onResize } = renderHandle('left');
    fireEvent.pointerDown(handle, { button: 0, clientX: 100, pointerId: 1 });
    fireEvent.pointerMove(handle, { clientX: 150, pointerId: 1 });
    fireEvent.pointerUp(handle, { clientX: 150, pointerId: 1 });
    fireEvent.pointerMove(handle, { clientX: 400, pointerId: 1 });

    expect(onResize).toHaveBeenCalledTimes(1);
    expect(onResize).toHaveBeenCalledWith(350);
  });

  it('grows the right sidebar when dragged left', () => {
    const { handle, onResize } = renderHandle('right');
    fireEvent.pointerDown(handle, { button: 0, clientX: 500, pointerId: 1 });
    fireEvent.pointerMove(handle, { clientX: 460, pointerId: 1 });
    expect(onResize).toHaveBeenLastCalledWith(340);
  });

  it('ignores non-primary buttons', () => {
    const { handle, onResize } = renderHandle('left');
    fireEvent.pointerDown(handle, { button: 2, clientX: 100 });
    fireEvent.pointerMove(handle, { clientX: 200 });
    expect(onResize).not.toHaveBeenCalled();
  });

  it('resizes with arrow, Home and End keys respecting direction', () => {
    const left = renderHandle('left');
    fireEvent.keyDown(left.handle, { key: 'ArrowRight' });
    expect(left.onResize).toHaveBeenLastCalledWith(300 + RESIZE_KEYBOARD_STEP);
    fireEvent.keyDown(left.handle, { key: 'Home' });
    expect(left.onResize).toHaveBeenLastCalledWith(SIDEBAR_MIN_WIDTH);
    fireEvent.keyDown(left.handle, { key: 'End' });
    expect(left.onResize).toHaveBeenLastCalledWith(SIDEBAR_MAX_WIDTH);
  });

  it('treats ArrowLeft as grow for the right sidebar', () => {
    const { handle, onResize } = renderHandle('right');
    fireEvent.keyDown(handle, { key: 'ArrowLeft' });
    expect(onResize).toHaveBeenLastCalledWith(300 + RESIZE_KEYBOARD_STEP);
  });

  it('resets on double-click', () => {
    const { handle, onReset } = renderHandle('left');
    fireEvent.doubleClick(handle);
    expect(onReset).toHaveBeenCalledOnce();
  });
});
