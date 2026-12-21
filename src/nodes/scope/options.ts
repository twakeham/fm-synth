/** Vertical ranges offered by the Scope node and the bottom-panel scope. */
export const SCOPE_RANGES = [0.25, 0.5, 1, 2, 4, 8] as const;

export const formatRange = (range: number) => `±${range}`;
