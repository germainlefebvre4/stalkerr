import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { api } from '../services/api';
import { forgetSeerrUrl, useSeerrUrl } from './useSeerrUrl';
import { useAppSettings } from './useAppSettings';
import { SettingsField } from '../types';

vi.mock('../services/api', () => ({
  api: { getSettings: vi.fn(), setSetting: vi.fn(), clearSetting: vi.fn() },
}));

const field = (value: string): SettingsField => ({
  key: 'seerr.external_url', value, sensitive: false, origin: 'interface', restart_required: false,
});

const answer = (value: string) => ({ settings: [field(value)] });

describe('useSeerrUrl', () => {
  beforeEach(() => {
    forgetSeerrUrl();
    vi.mocked(api.getSettings).mockReset().mockResolvedValue(answer('https://seerr.example.com'));
  });
  afterEach(cleanup);

  it('asks once for two panels', async () => {
    const first = renderHook(() => useSeerrUrl(true));
    const second = renderHook(() => useSeerrUrl(true));

    await waitFor(() => expect(first.result.current).toBe('https://seerr.example.com'));
    await waitFor(() => expect(second.result.current).toBe('https://seerr.example.com'));

    const later = renderHook(() => useSeerrUrl(true));
    await waitFor(() => expect(later.result.current).toBe('https://seerr.example.com'));
    expect(api.getSettings).toHaveBeenCalledTimes(1);
  });

  it('asks nothing when disabled', async () => {
    const { result } = renderHook(() => useSeerrUrl(false));

    await act(async () => {});
    expect(result.current).toBe('');
    expect(api.getSettings).not.toHaveBeenCalled();
  });

  it('gives nothing for a failed read, and reads again at the next panel', async () => {
    vi.mocked(api.getSettings).mockRejectedValueOnce(new Error('down'));
    const failed = renderHook(() => useSeerrUrl(true));

    await act(async () => {});
    expect(failed.result.current).toBe('');

    const next = renderHook(() => useSeerrUrl(true));
    await waitFor(() => expect(next.result.current).toBe('https://seerr.example.com'));
    expect(api.getSettings).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['saved', 'https://new.example.com'],
    ['cleared', ''],
  ])('reads again once the address is %s', async (action, value) => {
    vi.mocked(api.setSetting).mockResolvedValue(field(value));
    vi.mocked(api.clearSetting).mockResolvedValue(field(value));
    const before = renderHook(() => useSeerrUrl(true));
    await waitFor(() => expect(before.result.current).toBe('https://seerr.example.com'));
    before.unmount();

    const settings = renderHook(() => useAppSettings());
    await act(async () => {
      if (action === 'saved') await settings.result.current.setSetting('seerr.external_url', value);
      else await settings.result.current.clearSetting('seerr.external_url');
    });
    vi.mocked(api.getSettings).mockResolvedValue(answer(value));

    const after = renderHook(() => useSeerrUrl(true));
    await waitFor(() => expect(api.getSettings).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(after.result.current).toBe(value));
  });
});
