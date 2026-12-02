import { afterEach, describe, expect, it, vi } from 'vitest';
import { createBrowserClockPort } from '../../src/state/adapters/clock';

describe('createBrowserClockPort integration', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('reads the current local calendar date with 1-indexed month and day', () => {
    const port = createBrowserClockPort();
    const now = new Date();
    const reading = port.readDate();

    expect(reading).toEqual({
      year: now.getFullYear(),
      month: now.getMonth() + 1,
      day: now.getDate(),
    });
  });

  it('reflects exact calendar boundaries when the browser clock changes', () => {
    vi.useFakeTimers();
    const port = createBrowserClockPort();

    vi.setSystemTime(new Date(2026, 0, 5, 12, 0, 0));
    expect(port.readDate()).toEqual({ year: 2026, month: 1, day: 5 });

    vi.setSystemTime(new Date(2029, 11, 31, 23, 59, 59));
    expect(port.readDate()).toEqual({ year: 2029, month: 12, day: 31 });
  });
});
