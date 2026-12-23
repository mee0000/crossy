import { afterEach, describe, expect, it, vi } from 'vitest';
import { getLocalDateString, startMidnightWatcher } from './dateClock';

describe('getLocalDateString', () => {
  it('formats local 2026-12-16 23:50 as 2026-12-16', () => {
    expect(getLocalDateString(new Date(2026, 11, 16, 23, 50))).toBe('2026-12-16');
  });

  it('formats local 2026-12-17 00:10 as 2026-12-17', () => {
    expect(getLocalDateString(new Date(2026, 11, 17, 0, 10))).toBe('2026-12-17');
  });

  it('never returns a string containing T or Z', () => {
    const samples = [
      getLocalDateString(new Date(2026, 11, 16, 23, 50)),
      getLocalDateString(new Date(2026, 11, 17, 0, 10)),
      getLocalDateString(new Date(2026, 0, 1, 0, 0)),
      getLocalDateString(),
    ];

    for (const value of samples) {
      expect(value).not.toContain('T');
      expect(value).not.toContain('Z');
      expect(value).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });
});

describe('startMidnightWatcher', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('notifies when the local date changes during polling', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 16, 23, 59, 50));

    const onDateChange = vi.fn();
    const stop = startMidnightWatcher(onDateChange);

    vi.setSystemTime(new Date(2026, 11, 17, 0, 0, 5));
    vi.advanceTimersByTime(15_000);

    expect(onDateChange).toHaveBeenCalledTimes(1);
    expect(onDateChange).toHaveBeenCalledWith('2026-12-17');

    stop();
  });

  it('cleans up listeners and the polling timer', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 16, 23, 59, 50));

    const onDateChange = vi.fn();
    const stop = startMidnightWatcher(onDateChange);
    stop();

    vi.setSystemTime(new Date(2026, 11, 17, 0, 0, 5));
    vi.advanceTimersByTime(15_000);
    window.dispatchEvent(new Event('focus'));
    document.dispatchEvent(new Event('visibilitychange'));

    expect(onDateChange).not.toHaveBeenCalled();
  });
});
