/** Math operations, shared by the `fm-math` AudioWorklet and unit tests. */

export const MATH_OPS = ['add', 'subtract', 'multiply', 'min', 'max', 'abs'] as const;
export type MathOp = (typeof MATH_OPS)[number];

/** `op` (an index into MATH_OPS) applied to one sample of A and B. */
export function applyMath(op: number, a: number, b: number): number {
  switch (op) {
    case 1:
      return a - b;
    case 2:
      return a * b;
    case 3:
      return Math.min(a, b);
    case 4:
      return Math.max(a, b);
    case 5:
      return Math.abs(a);
    default:
      return a + b;
  }
}
