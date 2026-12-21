import type { Page } from '@playwright/test';
import { expect } from '../fixtures';

interface Level {
  rmsDb: number;
  peakDb: number;
}

/** Enables audio via the banner and waits until the engine is running. */
export async function enableAudio(page: Page): Promise<void> {
  await page.getByTestId('enable-audio').click();
  await expect(page.getByTestId('status-audio')).toContainText('Audio on');
  await expect(page.getByTestId('audio-banner')).toBeHidden();
}

export async function getLevel(page: Page): Promise<Level | null> {
  return page.evaluate(() => window.__fmTest?.getLevel() ?? null);
}

export async function getPeakFrequency(page: Page): Promise<number | null> {
  return page.evaluate(() => window.__fmTest?.getPeakFrequency() ?? null);
}

/** Polls until the dominant output frequency is within `toleranceHz` of `hz`. */
export async function expectPeakNear(page: Page, hz: number, toleranceHz = 3): Promise<void> {
  await expect
    .poll(async () => Math.abs(((await getPeakFrequency(page)) ?? -1e9) - hz), {
      message: `peak frequency near ${hz} Hz`,
    })
    .toBeLessThanOrEqual(toleranceHz);
}

/** Polls until the output peak level is below `db` (silence). */
export async function expectSilent(page: Page, db = -80): Promise<void> {
  await expect
    .poll(async () => (await getLevel(page))?.peakDb ?? -Infinity, { message: 'output is silent' })
    .toBeLessThan(db);
}

export async function expectAudible(page: Page, db = -30): Promise<void> {
  await expect
    .poll(async () => (await getLevel(page))?.peakDb ?? -Infinity, { message: 'output is audible' })
    .toBeGreaterThan(db);
}
