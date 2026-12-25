import { describe, expect, it } from 'vitest';
import { OverloadMonitor } from './overload';

/** Feeds one-second windows where audio advances `ratios[i]` seconds each. */
function run(monitor: OverloadMonitor, ratios: number[]) {
  let audio = 0;
  let wall = 0;
  monitor.sample(audio, wall, true);
  return ratios.map((ratio) => {
    audio += ratio;
    wall += 1000;
    monitor.sample(audio, wall, true);
    return monitor.overloaded;
  });
}

describe('OverloadMonitor', () => {
  it('flags audio that falls behind the wall clock, with hysteresis', () => {
    expect(run(new OverloadMonitor(), [1, 0.999, 0.9, 0.97, 0.995, 1])).toEqual([
      false,
      false,
      true,
      true, // not yet back above 99%
      false,
      false,
    ]);
  });

  it('waits for a full window, and resets while the context is suspended', () => {
    const monitor = new OverloadMonitor();
    monitor.sample(0, 0, true);
    expect(monitor.sample(0.2, 500, true)).toBe(false);
    expect(monitor.sample(0.5, 1000, true)).toBe(true);
    expect(monitor.sample(0.5, 1500, false)).toBe(true);
    expect(monitor.overloaded).toBe(false);
    // The suspended time doesn't count against the next window.
    monitor.sample(0.5, 5000, true);
    expect(monitor.sample(1.5, 6000, true)).toBe(false);
    expect(monitor.overloaded).toBe(false);
  });
});
