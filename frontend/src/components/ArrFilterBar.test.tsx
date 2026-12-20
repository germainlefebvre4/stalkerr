import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import i18n from '../i18n';
import { ArrFilterBar } from './ArrFilterBar';

afterEach(cleanup);

function renderBar(overrides: Partial<React.ComponentProps<typeof ArrFilterBar>> = {}) {
  const props: React.ComponentProps<typeof ArrFilterBar> = {
    service: 'radarr',
    searchPlaceholder: 'Search',
    searchValue: '',
    onSearchChange: vi.fn(),
    refreshLabel: 'Refresh',
    onRefresh: vi.fn(),
    matchStatus: '',
    onMatchStatusChange: vi.fn(),
    suivi: new Set(['monitored']),
    onSuiviChange: vi.fn(),
    suiviOptions: [{ value: 'monitored', label: 'Monitored' }, { value: 'unmonitored', label: 'Unmonitored' }],
    file: new Set(),
    onFileChange: vi.fn(),
    fileOptions: [{ value: 'downloaded', label: 'Downloaded' }, { value: 'none', label: 'Missing file' }],
    missingActive: false,
    onMissing: vi.fn(),
    isDefault: false,
    onReset: vi.fn(),
    ...overrides,
  };
  render(<I18nextProvider i18n={i18n}><ArrFilterBar {...props} /></I18nextProvider>);
  return props;
}

describe('ArrFilterBar', () => {
  it('groups the chips under Suivi, Fichier and Playlist captions', () => {
    renderBar();
    expect(screen.getByRole('group', { name: 'Monitoring' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'File' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Playlist' })).toBeInTheDocument();
  });

  it('shows each Suivi and Fichier option as a toggle chip reflecting the selection', () => {
    renderBar({ file: new Set(['none']) });
    expect(screen.getByRole('button', { name: 'Monitored' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Unmonitored' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: 'Downloaded' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: 'Missing file' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('toggles a Suivi or Fichier chip by reporting the updated set', () => {
    const props = renderBar({ file: new Set(['none']) });
    fireEvent.click(screen.getByRole('button', { name: 'Unmonitored' }));
    expect(props.onSuiviChange).toHaveBeenCalledWith(new Set(['monitored', 'unmonitored']));
    fireEvent.click(screen.getByRole('button', { name: 'Monitored' }));
    expect(props.onSuiviChange).toHaveBeenCalledWith(new Set());
    fireEvent.click(screen.getByRole('button', { name: 'Downloaded' }));
    expect(props.onFileChange).toHaveBeenCalledWith(new Set(['none', 'downloaded']));
  });

  it('the Playlist chips set a match status and clear it when pressed again', () => {
    const props = renderBar();
    fireEvent.click(screen.getByRole('button', { name: 'Matched' }));
    expect(props.onMatchStatusChange).toHaveBeenCalledWith('matched');
    fireEvent.click(screen.getByRole('button', { name: 'No match' }));
    expect(props.onMatchStatusChange).toHaveBeenCalledWith('no_match');
    cleanup();

    const again = renderBar({ matchStatus: 'no_match' });
    expect(screen.getByRole('button', { name: 'No match' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'No match' }));
    expect(again.onMatchStatusChange).toHaveBeenCalledWith('');
  });

  it('forwards search, refresh, Manquants and reset callbacks', () => {
    const props = renderBar();
    fireEvent.change(screen.getByPlaceholderText('Search'), { target: { value: 'abc' } });
    expect(props.onSearchChange).toHaveBeenCalledWith('abc');
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(props.onRefresh).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Missing' }));
    expect(props.onMissing).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(props.onReset).toHaveBeenCalledTimes(1);
  });

  it('reflects the active Manquants state', () => {
    renderBar({ missingActive: true });
    expect(screen.getByRole('button', { name: 'Missing' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('disables reset at defaults', () => {
    renderBar({ isDefault: true });
    expect(screen.getByRole('button', { name: 'Reset' })).toBeDisabled();
  });
});
