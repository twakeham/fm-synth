import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { NumberParamSpec } from '@/model/types';
import { NumberField } from './NumberField';

const spec: NumberParamSpec = {
  kind: 'number',
  id: 'cutoff',
  label: 'Cutoff',
  min: 20,
  max: 20000,
  default: 2000,
  unit: 'Hz',
};

function setup(value = 2000) {
  const onChange = vi.fn();
  render(<NumberField spec={spec} value={value} label="Cutoff value" onChange={onChange} />);
  return { onChange, field: screen.getByRole('textbox', { name: 'Cutoff value' }) };
}

describe('NumberField', () => {
  it('shows the formatted value and applies typed values on Enter', async () => {
    const { onChange, field } = setup();
    expect(field).toHaveValue('2.00 kHz');
    await userEvent.clear(field);
    await userEvent.type(field, '440 Hz{Enter}');
    expect(onChange).toHaveBeenCalledWith(440);
  });

  it('flags text that is not a value on Enter, and discards it on leaving', async () => {
    const { onChange, field } = setup();
    await userEvent.clear(field);
    await userEvent.type(field, 'loud{Enter}');
    expect(field).toHaveAttribute('aria-invalid', 'true');
    fireEvent.blur(field);
    expect(field).toHaveValue('2.00 kHz');
    expect(field).toHaveAttribute('aria-invalid', 'false');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('applies on leaving the field, clamps, and cancels with Escape', async () => {
    const { onChange, field } = setup();
    await userEvent.clear(field);
    await userEvent.type(field, '99k');
    fireEvent.blur(field);
    expect(onChange).toHaveBeenCalledWith(20000);

    await userEvent.clear(field);
    await userEvent.type(field, '100{Escape}');
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(field).toHaveValue('2.00 kHz');
  });
});
