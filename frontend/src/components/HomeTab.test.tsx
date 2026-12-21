import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import * as Tabs from '@radix-ui/react-tabs';
import { I18nextProvider } from 'react-i18next';
import i18n from '../i18n';
import { HomeTab } from './HomeTab';
import { ProcessingLog, RadarrSonarrStats, StatsResponse } from '../types';

afterEach(cleanup);

interface Overrides {
  latestLog?: ProcessingLog | null;
  latestLogLoading?: boolean;
  stats?: StatsResponse | null;
  radarrSonarrStats?: RadarrSonarrStats | null;
  radarrSonarrStatsLoading?: boolean;
  radarrSonarrStatsError?: string | null;
  downloadsTotal?: number;
  errorsTotal?: number;
  successRatio?: string;
  onNavigate?: (tab: string) => void;
}

function renderHomeTab(overrides: Overrides = {}) {
  const onNavigate = overrides.onNavigate ?? vi.fn();
  render(
    <I18nextProvider i18n={i18n}>
      <Tabs.Root value="home">
        <HomeTab
          latestLog={overrides.latestLog ?? null}
          latestLogLoading={overrides.latestLogLoading ?? false}
          stats={overrides.stats ?? null}
          getDownloadSuccessRatio={() => overrides.successRatio ?? '87%'}
          radarrSonarrStats={overrides.radarrSonarrStats ?? null}
          radarrSonarrStatsLoading={overrides.radarrSonarrStatsLoading ?? false}
          radarrSonarrStatsError={overrides.radarrSonarrStatsError ?? null}
          downloadsTotal={overrides.downloadsTotal ?? 0}
          errorsTotal={overrides.errorsTotal ?? 0}
          onNavigate={onNavigate}
        />
      </Tabs.Root>
    </I18nextProvider>
  );
  return { onNavigate };
}

const panel = (name: string) => within(screen.getByRole('region', { name }));

const completedLog: ProcessingLog = {
  id: 1,
  action: 'process_m3u',
  item_count: 17,
  status: 'success',
  started_at: '2026-01-01T10:00:00Z',
  completed_at: '2026-01-01T10:05:09Z',
  movies_count: 12,
  tv_shows_count: 5,
  new_items_count: 8,
  tmdb_matched_count: 17,
  tmdb_unmatched_count: 3,
  group_titles: ['ACTION-FR', 'ANIMATION'],
};

describe('HomeTab', () => {
  it('renders the page heading and the five summary panels', () => {
    renderHomeTab({ latestLog: completedLog });

    expect(screen.getByRole('heading', { name: 'Home' })).toBeInTheDocument();
    ['Last Processing Run', 'Catalog', 'Arr-Suite', 'Downloads', 'Naming errors'].forEach(name => {
      expect(screen.getByRole('region', { name })).toBeInTheDocument();
    });
  });

  it.each([
    ['Last Processing Run', 'logs'],
    ['Catalog', 'playlist'],
    ['Arr-Suite', 'radarr-sonarr'],
    ['Downloads', 'downloads'],
    ['Naming errors', 'errors'],
  ])('opens the %s tab (%s) when its panel heading is activated', (name, tab) => {
    const { onNavigate } = renderHomeTab();

    fireEvent.click(panel(name).getByRole('button', { name }));

    expect(onNavigate).toHaveBeenCalledWith(tab);
  });

  it('renders the completed run summary with its counts and group titles', () => {
    renderHomeTab({ latestLog: completedLog });

    const run = panel('Last Processing Run');
    expect(run.getByText('Success')).toHaveClass('badge-success');
    ['12', '5', '8', '17', '3'].forEach(n => expect(run.getByText(n)).toBeInTheDocument());
    expect(run.getByText(/ACTION-FR, ANIMATION/)).toBeInTheDocument();
    expect(run.getByText(/Duration: 5m 09s/)).toBeInTheDocument();
  });

  it('renders an empty state when no processing run has ever been recorded', () => {
    renderHomeTab({ latestLog: null, latestLogLoading: false });

    expect(screen.getByText('No processing run has been recorded yet.')).toBeInTheDocument();
  });

  it('renders a statistics-unavailable placeholder for a pre-migration run instead of zeros', () => {
    renderHomeTab({
      latestLog: {
        id: 2, action: 'process_m3u', item_count: 9, status: 'success',
        started_at: '2026-01-01T10:00:00Z', completed_at: '2026-01-01T10:01:00Z',
      },
    });

    expect(screen.getByText('Statistics unavailable for this run.')).toBeInTheDocument();
    expect(screen.queryByText('ACTION-FR')).not.toBeInTheDocument();
  });

  it('renders an in-progress state instead of a fixed duration', () => {
    renderHomeTab({ latestLog: { ...completedLog, status: 'in_progress', completed_at: undefined } });

    const run = panel('Last Processing Run');
    expect(run.getByText('In progress', { selector: '.badge' })).toHaveClass('badge-progress');
    expect(run.getByText((_, node) => node?.textContent === '01/01/2026 Started · In progress...')).toBeInTheDocument();
    expect(run.queryByText(/Duration:/)).not.toBeInTheDocument();
  });

  it('shows a failed run with a failed chip', () => {
    renderHomeTab({ latestLog: { ...completedLog, status: 'failed' } });

    expect(panel('Last Processing Run').getByText('Failed')).toHaveClass('badge-failed');
  });

  it('renders a per-service error independently, without hiding the other service', () => {
    renderHomeTab({
      radarrSonarrStats: {
        radarr_monitored: null, radarr_matched: null, radarr_error: 'radarr_unreachable',
        sonarr_monitored: 42, sonarr_matched: null,
      },
    });

    const arr = panel('Arr-Suite');
    expect(arr.getByText('Failed to reach Radarr. Please try again.', { exact: false })).toBeInTheDocument();
    expect(arr.getByText('Unavailable')).toHaveClass('badge-failed');
    expect(arr.getByText('Connected')).toHaveClass('badge-success');
    expect(arr.getByText('42')).toBeInTheDocument();
  });

  it('shows the Sonarr coverage and a matching progress bar', () => {
    renderHomeTab({
      radarrSonarrStats: { radarr_monitored: 10, radarr_matched: 5, sonarr_monitored: 8, sonarr_matched: 6 },
    });

    const arr = panel('Arr-Suite');
    expect(arr.getByText('75 %')).toBeInTheDocument();
    expect(arr.getByText('50 %')).toBeInTheDocument();
    const widths = Array.from(document.querySelectorAll('.progress-indicator')).map(el => (el as HTMLElement).style.width);
    expect(widths).toEqual(expect.arrayContaining(['50%', '75%']));
  });

  it('falls back to a dash and an empty bar when sonarr_matched is null', () => {
    renderHomeTab({
      radarrSonarrStats: { radarr_monitored: 10, radarr_matched: 5, sonarr_monitored: 8, sonarr_matched: null },
    });

    expect(panel('Arr-Suite').getAllByText('-').length).toBeGreaterThan(0);
    expect(panel('Arr-Suite').getByText('0 %')).toBeInTheDocument();
  });

  it('keeps Radarr usable when only Sonarr reports an error', () => {
    renderHomeTab({
      radarrSonarrStats: {
        radarr_monitored: 10, radarr_matched: 5,
        sonarr_monitored: null, sonarr_matched: null, sonarr_error: 'sonarr_unreachable',
      },
    });

    const arr = panel('Arr-Suite');
    expect(arr.getByText('Failed to reach Sonarr. Please try again.', { exact: false })).toBeInTheDocument();
    expect(arr.getByText('Unavailable')).toBeInTheDocument();
    expect(arr.getByText('Connected')).toBeInTheDocument();
    expect(arr.getByText('10')).toBeInTheDocument();
  });

  it('renders a short group-titles list fully with no disclosure control', () => {
    renderHomeTab({ latestLog: completedLog });

    expect(screen.getByText(/ACTION-FR, ANIMATION/)).toBeInTheDocument();
    expect(screen.queryByText(/\+\d+ more/)).not.toBeInTheDocument();
  });

  it('collapses a long group-titles list behind a disclosure and expands it without navigating', () => {
    const { onNavigate } = renderHomeTab({
      latestLog: { ...completedLog, group_titles: ['ACTION-FR', 'ANIMATION', 'DOCUMENTAIRE', 'HORREUR', 'COMEDIE'] },
    });

    expect(screen.getByText(/ACTION-FR, ANIMATION, DOCUMENTAIRE/)).toBeInTheDocument();
    expect(screen.queryByText(/HORREUR/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('+2 more'));

    expect(screen.getByText(/ACTION-FR, ANIMATION, DOCUMENTAIRE, HORREUR, COMEDIE/)).toBeInTheDocument();
    expect(screen.queryByText('+2 more')).not.toBeInTheDocument();
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it('shows the catalog total with the movies / TV shows split', () => {
    renderHomeTab({ stats: { total_items: 100, by_content_type: { movies: 60, tvshows: 40 }, by_state: {} } });

    const catalog = panel('Catalog');
    expect(catalog.getByText('100')).toBeInTheDocument();
    expect(catalog.getByText('60')).toBeInTheDocument();
    expect(catalog.getByText('40')).toBeInTheDocument();
    expect(catalog.getByRole('img')).toHaveAccessibleName('60 movies, 40 TV shows');
    expect(document.querySelector('.home-split .is-movies')).toHaveStyle({ width: '60%' });
  });

  it('shows the download total and a success bar matching getDownloadSuccessRatio', () => {
    renderHomeTab({
      stats: { total_items: 1, by_content_type: { movies: 1, tvshows: 0 }, by_state: {} },
      downloadsTotal: 1150,
    });

    const downloads = panel('Downloads');
    expect(downloads.getByText((1150).toLocaleString())).toBeInTheDocument();
    expect(downloads.getByText('87%')).toBeInTheDocument();
    expect((downloads.getByRole('progressbar').firstChild as HTMLElement).style.width).toBe('87%');
  });

  it('flags naming errors as failed to fix, and shows a neutral "None" when there are none', () => {
    renderHomeTab({ errorsTotal: 3 });
    expect(panel('Naming errors').getByText('To fix')).toHaveClass('badge-failed');
    cleanup();

    renderHomeTab({ errorsTotal: 0 });
    expect(panel('Naming errors').getByText('None')).toHaveClass('badge-neutral');
  });

  it('contains no emoji', () => {
    renderHomeTab({ latestLog: completedLog, errorsTotal: 2 });
    expect(document.body.textContent).not.toMatch(/\p{Extended_Pictographic}/u);
  });
});
