import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor, act, cleanup } from '@testing-library/react';
import { api } from '../services/api';
import { useErrorCount } from './useErrorCount';
import { COMBINED_PROBLEM_FILTER } from './useErrorsTab';

vi.mock('../services/api', () => ({ api: { getDownloads: vi.fn() } }));

function setHidden(hidden: boolean) {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
  document.dispatchEvent(new Event('visibilitychange'));
}

describe('useErrorCount', () => {
  beforeEach(() => {
    vi.mocked(api.getDownloads).mockReset().mockResolvedValue({ data: [], total: 4 } as never);
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
  });
  afterEach(() => { cleanup(); vi.useRealTimers(); });

  it('reads only the total of the combined problem filter with limit 1', async () => {
    const { result } = renderHook(() => useErrorCount());
    await waitFor(() => expect(result.current).toBe(4));
    expect(api.getDownloads).toHaveBeenCalledWith(1, undefined, undefined, COMBINED_PROBLEM_FILTER);
  });

  it('is 0 when there is no problem', async () => {
    vi.mocked(api.getDownloads).mockResolvedValue({ data: [], total: 0 } as never);
    const { result } = renderHook(() => useErrorCount());
    await waitFor(() => expect(api.getDownloads).toHaveBeenCalled());
    expect(result.current).toBe(0);
  });

  it('polls every 30 s and pauses while the document is hidden', async () => {
    vi.useFakeTimers();
    renderHook(() => useErrorCount());
    await act(async () => { await Promise.resolve(); });
    expect(api.getDownloads).toHaveBeenCalledTimes(1);

    await act(async () => { vi.advanceTimersByTime(30_000); });
    expect(api.getDownloads).toHaveBeenCalledTimes(2);

    act(() => setHidden(true));
    await act(async () => { vi.advanceTimersByTime(90_000); });
    expect(api.getDownloads).toHaveBeenCalledTimes(2);

    act(() => setHidden(false));
    expect(api.getDownloads).toHaveBeenCalledTimes(3);
  });

  it('does not fetch when disabled', () => {
    renderHook(() => useErrorCount(false));
    expect(api.getDownloads).not.toHaveBeenCalled();
  });
});
