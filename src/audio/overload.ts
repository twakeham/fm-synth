/*
 * Detects sustained audio overload. Browsers don't expose the audio thread's
 * load, but when it can't keep up the audio clock (`currentTime`) falls
 * behind the wall clock. Below full load the two advance together, so this
 * reports overload, not a load percentage.
 */

/** Length of each measurement window. */
export const OVERLOAD_WINDOW_MS = 1000;
/** Overloaded when audio advances less than this fraction of wall time. */
export const OVERLOAD_RATIO = 0.95;
/** Recovered once a window is back above this. */
export const RECOVERED_RATIO = 0.99;

export class OverloadMonitor {
  private windowStart: { audio: number; wall: number } | null = null;
  overloaded = false;

  /**
   * Feeds the audio clock (s) and wall clock (ms); call regularly. Returns
   * true when `overloaded` changes. Pass `running = false` while the context
   * is suspended (measuring restarts on resume).
   */
  sample(audioSeconds: number, wallMs: number, running: boolean): boolean {
    if (!running) {
      this.windowStart = null;
      return this.set(false);
    }
    if (!this.windowStart) {
      this.windowStart = { audio: audioSeconds, wall: wallMs };
      return false;
    }
    const elapsedMs = wallMs - this.windowStart.wall;
    if (elapsedMs < OVERLOAD_WINDOW_MS) return false;
    const ratio = (audioSeconds - this.windowStart.audio) / (elapsedMs / 1000);
    this.windowStart = { audio: audioSeconds, wall: wallMs };
    return this.set(this.overloaded ? ratio < RECOVERED_RATIO : ratio < OVERLOAD_RATIO);
  }

  private set(overloaded: boolean): boolean {
    if (overloaded === this.overloaded) return false;
    this.overloaded = overloaded;
    return true;
  }
}
