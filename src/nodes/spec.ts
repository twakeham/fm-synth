import type {
  BooleanParamSpec,
  EnumParamSpec,
  NumberParamSpec,
  PortSpec,
  PortType,
} from '@/model/types';

type NumberOptions = Omit<NumberParamSpec, 'kind' | 'id' | 'label' | 'min' | 'max' | 'default'>;

export function num(
  id: string,
  label: string,
  min: number,
  max: number,
  defaultValue: number,
  options: NumberOptions = {},
): NumberParamSpec {
  return { kind: 'number', id, label, min, max, default: defaultValue, ...options };
}

export function choice(
  id: string,
  label: string,
  options: readonly (readonly [value: string, label: string])[],
  defaultValue: string,
): EnumParamSpec {
  return {
    kind: 'enum',
    id,
    label,
    options: options.map(([value, optionLabel]) => ({ value, label: optionLabel })),
    default: defaultValue,
  };
}

export function toggle(id: string, label: string, defaultValue: boolean): BooleanParamSpec {
  return { kind: 'boolean', id, label, default: defaultValue };
}

export function port(
  id: string,
  label: string,
  type: PortType,
  options: Pick<PortSpec, 'feedback' | 'accepts' | 'amount'> = {},
): PortSpec {
  return { id, label, type, ...options };
}
