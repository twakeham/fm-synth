import { useRef, useState, type KeyboardEvent } from 'react';
import { formatParamValue, parseParamInput } from '@/model/params';
import type { NumberParamSpec } from '@/model/types';
import './NumberField.css';

interface NumberFieldProps {
  spec: NumberParamSpec;
  value: number;
  label: string;
  onChange: (value: number) => void;
  testId?: string;
}

/**
 * Typed entry for a number param. Shows the formatted value; on focus it can
 * be edited (`2k`, `440 Hz`, `300 ms`, `50%`…). Enter or leaving the field
 * applies it (clamped to the range); Escape cancels. Text that isn't a value
 * is flagged on Enter and discarded on leaving.
 */
export function NumberField({ spec, value, label, onChange, testId }: NumberFieldProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  // Escape blurs the field; its blur must not apply the cancelled text.
  const cancelled = useRef(false);

  const commit = (keepEditing: boolean) => {
    if (draft === null) return;
    const next = parseParamInput(spec, draft);
    if (next === null) {
      if (keepEditing) {
        setInvalid(true);
        return;
      }
    } else if (next !== value) {
      onChange(next);
    }
    setDraft(null);
    setInvalid(false);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    event.stopPropagation();
    if (event.key === 'Enter') {
      commit(true);
    } else if (event.key === 'Escape') {
      cancelled.current = true;
      setDraft(null);
      setInvalid(false);
      event.currentTarget.blur();
    }
  };

  return (
    <input
      type="text"
      inputMode="decimal"
      className={`number-field${invalid ? ' is-invalid' : ''}`}
      aria-label={label}
      aria-invalid={invalid}
      title="Type a value, e.g. 2k, 440 Hz or 300 ms. Enter to apply, Esc to cancel."
      data-testid={testId}
      value={draft ?? formatParamValue(spec, value)}
      onFocus={(event) => event.currentTarget.select()}
      onChange={(event) => {
        setDraft(event.target.value);
        setInvalid(false);
      }}
      onKeyDown={onKeyDown}
      onBlur={() => {
        if (cancelled.current) cancelled.current = false;
        else commit(false);
      }}
    />
  );
}
