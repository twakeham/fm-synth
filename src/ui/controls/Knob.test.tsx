import { act, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { NumberParamSpec } from '@/model/types';
import { KNOB_DRAG_RANGE_PX, Knob } from './Knob';

const spec: NumberParamSpec = { kind: 'number', id: 'x', label: 'X', min: 0, max: 1, default: 0.5 };

function ControlledKnob({
  onChange,
  initial = 0.5,
  s = spec,
  wheel = false,
}: {
  onChange?: (v: number) => void;
  initial?: number;
  s?: NumberParamSpec;
  wheel?: boolean;
}) {
  const [value, setValue] = useState(initial);
  return (
    <Knob
      spec={s}
      value={value}
      label="Level"
      wheel={wheel}
      onChange={(v) => {
        setValue(v);
        onChange?.(v);
      }}
    />
  );
}

const knob = () => screen.getByRole('slider', { name: 'Level' });
const value = () => Number(knob().getAttribute('aria-valuenow'));

describe('Knob', () => {
  it('exposes ARIA slider semantics with formatted text', () => {
    render(<ControlledKnob />);
    expect(knob()).toHaveAttribute('aria-valuemin', '0');
    expect(knob()).toHaveAttribute('aria-valuemax', '1');
    expect(knob()).toHaveAttribute('aria-valuetext', '0.50');
  });

  it('increases when dragged up and decreases when dragged down', () => {
    render(<ControlledKnob />);
    fireEvent.pointerDown(knob(), { button: 0, clientY: 300, pointerId: 1 });
    fireEvent.pointerMove(knob(), { clientY: 300 - KNOB_DRAG_RANGE_PX / 4, pointerId: 1 });
    expect(value()).toBeCloseTo(0.75, 5);
    fireEvent.pointerMove(knob(), { clientY: 300 + KNOB_DRAG_RANGE_PX, pointerId: 1 });
    expect(value()).toBe(0);
    fireEvent.pointerUp(knob(), { pointerId: 1 });
    fireEvent.pointerMove(knob(), { clientY: 0, pointerId: 1 });
    expect(value()).toBe(0);
  });

  it('moves ten times slower with Shift held', () => {
    render(<ControlledKnob />);
    fireEvent.pointerDown(knob(), { button: 0, clientY: 300, pointerId: 1 });
    fireEvent.pointerMove(knob(), {
      clientY: 300 - KNOB_DRAG_RANGE_PX / 4,
      shiftKey: true,
      pointerId: 1,
    });
    expect(value()).toBeCloseTo(0.525, 5);
  });

  it('resets to the default on double-click', () => {
    render(<ControlledKnob initial={0.9} />);
    fireEvent.doubleClick(knob());
    expect(value()).toBe(0.5);
  });

  it('supports arrow, page, Home and End keys', () => {
    render(<ControlledKnob />);
    fireEvent.keyDown(knob(), { key: 'ArrowUp' });
    expect(value()).toBeCloseTo(0.51, 5);
    fireEvent.keyDown(knob(), { key: 'PageDown' });
    expect(value()).toBeCloseTo(0.41, 5);
    fireEvent.keyDown(knob(), { key: 'End' });
    expect(value()).toBe(1);
    fireEvent.keyDown(knob(), { key: 'Home' });
    expect(value()).toBe(0);
  });

  it('moves at least one step for coarse stepped params', () => {
    const stepped: NumberParamSpec = { ...spec, min: -24, max: 24, default: 0, step: 1 };
    const onChange = vi.fn();
    render(<ControlledKnob s={stepped} initial={0} onChange={onChange} />);
    fireEvent.keyDown(knob(), { key: 'ArrowUp' });
    expect(onChange).toHaveBeenLastCalledWith(1);
    fireEvent.keyDown(knob(), { key: 'ArrowDown' });
    fireEvent.keyDown(knob(), { key: 'ArrowDown' });
    expect(onChange).toHaveBeenLastCalledWith(-1);
  });

  it('scrolls when the wheel is enabled (Shift for fine), and stops the page scrolling', () => {
    render(<ControlledKnob wheel />);
    const up = new WheelEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true });
    act(() => {
      knob().dispatchEvent(up);
    });
    expect(value()).toBeCloseTo(0.51, 6);
    expect(up.defaultPrevented).toBe(true);
    fireEvent.wheel(knob(), { deltaY: 100, shiftKey: true });
    expect(value()).toBeCloseTo(0.509, 6);
  });

  it('ignores the wheel by default (it zooms the canvas)', () => {
    const onChange = vi.fn();
    render(<ControlledKnob onChange={onChange} />);
    fireEvent.wheel(knob(), { deltaY: -100 });
    expect(onChange).not.toHaveBeenCalled();
  });
});
