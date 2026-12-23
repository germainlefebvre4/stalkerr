import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, act, waitFor, within } from '@testing-library/react';
import * as Tabs from '@radix-ui/react-tabs';
import { I18nextProvider } from 'react-i18next';
import i18n from '../i18n';
import { RadarrSonarrTab } from './RadarrSonarrTab';
import { RadarrMovieListItem, SonarrSeriesListItem, RadarrSonarrStats, SonarrSeriesEpisodesResponse, MatchStatusFilter, SuiviFilter, FileFilter, PlaylistItem } from '../types';
import { api } from '../services/api';
import { useIsMobile } from '../hooks/useMediaQuery';

vi.mock('../services/api', () => ({
  api: {
    getRadarrMovieMatches: vi.fn(),
    getSonarrSeriesEpisodes: vi.fn(),
    getItem: vi.fn(),
  },
  ApiError: class ApiError extends Error {
    code: string;
    constructor(code: string, message: string) {
      super(message);
      this.code = code;
    }
  },
}));

vi.mock('../hooks/useMediaQuery', () => ({
  useIsMobile: vi.fn(() => false),
}));

afterEach(() => {
  cleanup();
  window.history.replaceState(null, '', '/');
  vi.mocked(useIsMobile).mockReturnValue(false);
  vi.clearAllMocks();
});

interface Overrides {
  filmsItems?: RadarrMovieListItem[];
  filmsSearch?: string;
  setFilmsSearch?: (value: string) => void;
  filmsFilter?: MatchStatusFilter;
  setFilmsFilter?: (value: MatchStatusFilter) => void;
  filmsStatus?: SuiviFilter;
  setFilmsStatus?: (value: SuiviFilter) => void;
  filmsFile?: FileFilter;
  setFilmsFile?: (value: FileFilter) => void;
  setFilmsMissing?: () => void;
  resetFilmsFilters?: () => void;
  seriesItems?: SonarrSeriesListItem[];
  seriesSearch?: string;
  setSeriesSearch?: (value: string) => void;
  seriesFilter?: MatchStatusFilter;
  setSeriesFilter?: (value: MatchStatusFilter) => void;
  seriesStatus?: SuiviFilter;
  setSeriesStatus?: (value: SuiviFilter) => void;
  seriesFile?: FileFilter;
  setSeriesFile?: (value: FileFilter) => void;
  setSeriesMissing?: () => void;
  resetSeriesFilters?: () => void;
  refreshSeries?: () => void;
  stats?: RadarrSonarrStats | null;
  statsLoading?: boolean;
  statsError?: string | null;
  fetchStats?: () => void;
}

function renderTab(overrides: Overrides = {}) {
  return render(
    <I18nextProvider i18n={i18n}>
      <Tabs.Root value="radarr-sonarr">
        <RadarrSonarrTab
          filmsItems={overrides.filmsItems ?? []}
          filmsLoading={false}
          filmsError={null}
          filmsTotal={overrides.filmsItems?.length ?? 0}
          filmsPage={1}
          setFilmsPage={() => {}}
          filmsLimit={20}
          fetchFilms={() => {}}
          filmsSearch={overrides.filmsSearch ?? ''}
          setFilmsSearch={overrides.setFilmsSearch ?? (() => {})}
          filmsFilter={overrides.filmsFilter ?? ''}
          setFilmsFilter={overrides.setFilmsFilter ?? (() => {})}
          filmsStatus={overrides.filmsStatus ?? new Set(['monitored'])}
          setFilmsStatus={overrides.setFilmsStatus ?? (() => {})}
          filmsFile={overrides.filmsFile ?? new Set()}
          setFilmsFile={overrides.setFilmsFile ?? (() => {})}
          setFilmsMissing={overrides.setFilmsMissing ?? (() => {})}
          resetFilmsFilters={overrides.resetFilmsFilters ?? (() => {})}
          seriesItems={overrides.seriesItems ?? []}
          seriesLoading={false}
          seriesError={null}
          seriesTotal={overrides.seriesItems?.length ?? 0}
          seriesPage={1}
          setSeriesPage={() => {}}
          seriesLimit={20}
          fetchSeries={() => {}}
          refreshSeries={overrides.refreshSeries ?? (() => {})}
          seriesSearch={overrides.seriesSearch ?? ''}
          setSeriesSearch={overrides.setSeriesSearch ?? (() => {})}
          seriesFilter={overrides.seriesFilter ?? ''}
          setSeriesFilter={overrides.setSeriesFilter ?? (() => {})}
          seriesStatus={overrides.seriesStatus ?? new Set(['monitored'])}
          setSeriesStatus={overrides.setSeriesStatus ?? (() => {})}
          seriesFile={overrides.seriesFile ?? new Set()}
          setSeriesFile={overrides.setSeriesFile ?? (() => {})}
          setSeriesMissing={overrides.setSeriesMissing ?? (() => {})}
          resetSeriesFilters={overrides.resetSeriesFilters ?? (() => {})}
          stats={overrides.stats ?? null}
          statsLoading={overrides.statsLoading ?? false}
          statsError={overrides.statsError ?? null}
          fetchStats={overrides.fetchStats ?? (() => {})}
        />
      </Tabs.Root>
    </I18nextProvider>
  );
}

describe('RadarrSonarrTab sub-tabs', () => {
  it('defaults to the Summary sub-tab and shows coverage for each service by its software name', () => {
    const stats: RadarrSonarrStats = { radarr_monitored: 10, radarr_matched: 7, sonarr_monitored: 8, sonarr_matched: 6 };
    renderTab({ stats });

    expect(screen.getByRole('region', { name: 'Radarr' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Sonarr' })).toBeInTheDocument();
    expect(screen.queryByText(/Films \(Radarr\)/)).not.toBeInTheDocument();
    expect(screen.getByText('70 %')).toBeInTheDocument();
    expect(screen.getByText('75 %')).toBeInTheDocument();
  });

  it('shows matched, unmatched and monitored counts with a coverage bar', () => {
    const stats: RadarrSonarrStats = { radarr_monitored: 10, radarr_matched: 7, sonarr_monitored: 8, sonarr_matched: 6 };
    renderTab({ stats });

    const radarr = within(screen.getByRole('region', { name: 'Radarr' }));
    expect(radarr.getByText('7')).toBeInTheDocument();
    expect(radarr.getByText('3')).toBeInTheDocument();
    expect(radarr.getByText('10')).toBeInTheDocument();
    expect(radarr.getByRole('img', { name: '7 matched, 3 unmatched' })).toBeInTheDocument();
  });

  it('marks each reachable service as connected', () => {
    const stats: RadarrSonarrStats = { radarr_monitored: 10, radarr_matched: 7, sonarr_monitored: 8, sonarr_matched: 6 };
    renderTab({ stats });

    expect(screen.getAllByText('Connected')).toHaveLength(2);
  });

  it('shows an unavailable state with a retry for the failing service while the other stays connected', () => {
    const fetchStats = vi.fn();
    const stats: RadarrSonarrStats = { radarr_monitored: null, radarr_matched: null, radarr_error: 'radarr_unreachable', sonarr_monitored: 8, sonarr_matched: 6 };
    renderTab({ stats, fetchStats });

    const radarr = within(screen.getByRole('region', { name: 'Radarr' }));
    expect(radarr.getByText('Unavailable')).toBeInTheDocument();
    expect(radarr.getByRole('alert')).toBeInTheDocument();
    expect(radarr.queryByRole('button', { name: /without a match|View the list/ })).not.toBeInTheDocument();
    fireEvent.click(radarr.getByRole('button', { name: 'Retry' }));
    expect(fetchStats).toHaveBeenCalledTimes(1);

    expect(within(screen.getByRole('region', { name: 'Sonarr' })).getByText('Connected')).toBeInTheDocument();
  });

  it('falls back to the monitored total when matched is null, without breaking the other card', () => {
    const stats: RadarrSonarrStats = { radarr_monitored: 10, radarr_matched: 7, sonarr_monitored: 5, sonarr_matched: null };
    renderTab({ stats });

    expect(screen.getByText('70 %')).toBeInTheDocument();
    const sonarr = within(screen.getByRole('region', { name: 'Sonarr' }));
    expect(sonarr.getByText('5')).toBeInTheDocument();
    expect(sonarr.getAllByText('-').length).toBeGreaterThan(0);
  });

  it('shows a request-level error on both cards and no call to action', () => {
    renderTab({ statsError: 'generic', stats: null });

    expect(screen.getAllByRole('alert')).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: 'Retry' })).toHaveLength(2);
  });

  it('switching to the Sonarr sub-tab shows Séries content and hides Films', () => {
    const movie: RadarrMovieListItem = { radarr_id: 1, title: 'Example Movie', year: 2020, monitored: true, file_state: 'downloaded', matched: true, occurrence_count: 0 };
    const series: SonarrSeriesListItem = { sonarr_id: 1, title: 'Example Series', year: 2019, monitored: true, file_state: 'downloaded', episode_file_count: 4, episode_count: 4, matched_count: 2, monitored_count: 4, occurrence_count: 0 };
    renderTab({ filmsItems: [movie], seriesItems: [series] });

    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Sonarr' }), { button: 0 });

    expect(screen.getByText('Example Series')).toBeInTheDocument();
    expect(screen.queryByText('Example Movie')).not.toBeInTheDocument();
  });

  it('switching to the Radarr sub-tab shows Films content', () => {
    const movie: RadarrMovieListItem = { radarr_id: 1, title: 'Example Movie', year: 2020, monitored: true, file_state: 'downloaded', matched: true, occurrence_count: 0 };
    renderTab({ filmsItems: [movie] });

    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Radarr' }), { button: 0 });

    expect(screen.getByText('Example Movie')).toBeInTheDocument();
  });

  it('the Radarr call to action opens the Radarr sub-tab filtered on unmatched titles', () => {
    const movie: RadarrMovieListItem = { radarr_id: 1, title: 'Example Movie', year: 2020, monitored: true, file_state: 'downloaded', matched: false, occurrence_count: 0 };
    const stats: RadarrSonarrStats = { radarr_monitored: 10, radarr_matched: 7, sonarr_monitored: 8, sonarr_matched: 6 };
    const resetFilmsFilters = vi.fn();
    const setFilmsFilter = vi.fn();
    renderTab({ filmsItems: [movie], stats, resetFilmsFilters, setFilmsFilter });

    fireEvent.click(screen.getByRole('button', { name: 'View the 3 without a match' }));

    expect(window.location.search).toContain('subtab=radarr');
    expect(resetFilmsFilters).toHaveBeenCalledTimes(1);
    expect(setFilmsFilter).toHaveBeenCalledWith('no_match');
    expect(screen.getByText('Example Movie')).toBeInTheDocument();
  });

  it('the Sonarr call to action opens the Sonarr sub-tab filtered on unmatched titles', () => {
    const stats: RadarrSonarrStats = { radarr_monitored: 10, radarr_matched: 7, sonarr_monitored: 8, sonarr_matched: 6 };
    const resetSeriesFilters = vi.fn();
    const setSeriesFilter = vi.fn();
    renderTab({ seriesItems: [seriesFixture], stats, resetSeriesFilters, setSeriesFilter });

    fireEvent.click(screen.getByRole('button', { name: 'View the 2 without a match' }));

    expect(window.location.search).toContain('subtab=sonarr');
    expect(resetSeriesFilters).toHaveBeenCalledTimes(1);
    expect(setSeriesFilter).toHaveBeenCalledWith('no_match');
    expect(screen.getByText('Example Series')).toBeInTheDocument();
  });

  it('when everything is matched the call to action just opens the list, leaving filters alone', () => {
    const stats: RadarrSonarrStats = { radarr_monitored: 10, radarr_matched: 10, sonarr_monitored: 8, sonarr_matched: 6 };
    const resetFilmsFilters = vi.fn();
    renderTab({ stats, resetFilmsFilters });

    fireEvent.click(within(screen.getByRole('region', { name: 'Radarr' })).getByRole('button', { name: 'View the list' }));

    expect(window.location.search).toContain('subtab=radarr');
    expect(resetFilmsFilters).not.toHaveBeenCalled();
  });

  it('each summary panel is a link-style panel, with one focusable control', () => {
    const stats: RadarrSonarrStats = { radarr_monitored: 10, radarr_matched: 7, sonarr_monitored: 8, sonarr_matched: 6 };
    renderTab({ stats });

    const radarr = screen.getByRole('region', { name: 'Radarr' });
    expect(radarr).toHaveClass('arr-panel--link');
    expect(within(radarr).getAllByRole('button')).toHaveLength(1);
  });
});

describe('RadarrSonarrTab sub-tab persistence', () => {
  it('persists the selected sub-tab in the URL query string', () => {
    renderTab();

    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Sonarr' }), { button: 0 });

    expect(window.location.search).toContain('subtab=sonarr');
  });

  it('restores the sub-tab from the URL on mount, matching a page reload', () => {
    window.history.replaceState(null, '', '/?subtab=sonarr');
    const series: SonarrSeriesListItem = { sonarr_id: 1, title: 'Example Series', year: 2019, monitored: true, file_state: 'downloaded', episode_file_count: 4, episode_count: 4, matched_count: 2, monitored_count: 4, occurrence_count: 0 };
    renderTab({ seriesItems: [series] });

    expect(screen.getByText('Example Series')).toBeInTheDocument();
  });
});

describe('RadarrSonarrTab sub-tab labels', () => {
  it('names the sub-tabs after the software only, without icons', () => {
    renderTab();

    expect(screen.getAllByRole('tab').map(tab => tab.textContent)).toEqual(['Summary', 'Radarr', 'Sonarr']);
    screen.getAllByRole('tab').forEach(tab => expect(tab.querySelector('img')).toBeNull());
  });

  it('shows the brand icons on the summary panels', () => {
    const stats: RadarrSonarrStats = { radarr_monitored: 10, radarr_matched: 7, sonarr_monitored: 8, sonarr_matched: 6 };
    renderTab({ stats });

    expect(screen.getByRole('region', { name: 'Radarr' }).querySelector('img')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Sonarr' }).querySelector('img')).toBeInTheDocument();
  });
});

describe('RadarrSonarrTab Suivi and Fichier filters', () => {
  it('renders Suivi and Fichier toggle chips and the Manquants preset in both the Radarr and Sonarr filter bars', () => {
    renderTab();

    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Radarr' }), { button: 0 });
    expect(screen.getByRole('button', { name: 'Monitored' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Unmonitored' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: 'Missing' })).toBeInTheDocument();

    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Sonarr' }), { button: 0 });
    expect(screen.getByRole('button', { name: 'Monitored' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Missing' })).toBeInTheDocument();
  });

  it('pressing a Suivi chip reports the updated selection', () => {
    const setFilmsStatus = vi.fn();
    renderTab({ setFilmsStatus });
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Radarr' }), { button: 0 });

    fireEvent.click(screen.getByRole('button', { name: 'Unmonitored' }));

    expect(setFilmsStatus).toHaveBeenCalledWith(new Set(['monitored', 'unmonitored']));
  });

  it('pressing a Fichier chip reports the selection', () => {
    const setFilmsFile = vi.fn();
    renderTab({ setFilmsFile });
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Radarr' }), { button: 0 });

    fireEvent.click(screen.getByRole('button', { name: 'Downloaded' }));

    expect(setFilmsFile).toHaveBeenCalledWith(new Set(['downloaded']));
  });

  it('offers a Partial chip for Séries but not for Films', () => {
    renderTab();
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Radarr' }), { button: 0 });
    expect(screen.queryByRole('button', { name: 'Partial' })).not.toBeInTheDocument();
    cleanup();

    renderTab();
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Sonarr' }), { button: 0 });
    expect(screen.getByRole('button', { name: 'Partial' })).toBeInTheDocument();
  });

  it('the Playlist chips report the match status', () => {
    const setFilmsFilter = vi.fn();
    renderTab({ setFilmsFilter });
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Radarr' }), { button: 0 });

    fireEvent.click(screen.getByRole('button', { name: 'No match' }));

    expect(setFilmsFilter).toHaveBeenCalledWith('no_match');
  });

  it('the Manquants preset calls its setter and is not active by default', () => {
    const setSeriesMissing = vi.fn();
    renderTab({ setSeriesMissing });
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Sonarr' }), { button: 0 });

    const preset = screen.getByRole('button', { name: 'Missing' });
    expect(preset).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(preset);

    expect(setSeriesMissing).toHaveBeenCalledTimes(1);
  });

  it('the Films Manquants preset is active when Suivi is monitored only and Fichier is none', () => {
    renderTab({ filmsStatus: new Set(['monitored']), filmsFile: new Set(['none']) });
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Radarr' }), { button: 0 });

    expect(screen.getByRole('button', { name: 'Missing' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('the Séries Manquants preset is active only for exactly partial + none', () => {
    renderTab({ seriesStatus: new Set(['monitored']), seriesFile: new Set(['partial', 'none']) });
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Sonarr' }), { button: 0 });
    expect(screen.getByRole('button', { name: 'Missing' })).toHaveAttribute('aria-pressed', 'true');
    cleanup();

    renderTab({ seriesStatus: new Set(['monitored']), seriesFile: new Set(['none']) });
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Sonarr' }), { button: 0 });
    expect(screen.getByRole('button', { name: 'Missing' })).toHaveAttribute('aria-pressed', 'false');
    cleanup();

    renderTab({ seriesStatus: new Set(['monitored', 'unmonitored']), seriesFile: new Set(['partial', 'none']) });
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Sonarr' }), { button: 0 });
    expect(screen.getByRole('button', { name: 'Missing' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('a selection with no matching items shows the ordinary empty-results state, not an error', () => {
    renderTab({ filmsItems: [], filmsStatus: new Set(['unmonitored']), filmsFile: new Set(['downloaded']) });
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Radarr' }), { button: 0 });

    expect(screen.getByText('No monitored movies found')).toBeInTheDocument();
  });

  it('renders Suivi and Fichier as distinct chips on each Radarr row, with Absent red only when monitored', () => {
    const movies: RadarrMovieListItem[] = [
      { radarr_id: 1, title: 'Absent Monitored', year: 2020, monitored: true, file_state: 'none', matched: false, occurrence_count: 0 },
      { radarr_id: 2, title: 'Downloaded Monitored', year: 2021, monitored: true, file_state: 'downloaded', matched: false, occurrence_count: 0 },
      { radarr_id: 3, title: 'Absent Unmonitored', year: 2022, monitored: false, file_state: 'none', matched: false, occurrence_count: 0 },
      { radarr_id: 4, title: 'Downloaded Unmonitored', year: 2023, monitored: false, file_state: 'downloaded', matched: false, occurrence_count: 0 },
    ];
    renderTab({ filmsItems: movies, filmsStatus: new Set(['monitored', 'unmonitored']) });
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Radarr' }), { button: 0 });

    const rowBadges = (title: string) => {
      const row = screen.getByText(title).closest('button')!;
      return { suivi: row.querySelector('.arr-cell--suivi .badge')!, fichier: row.querySelector('.arr-cell--fichier .badge')! };
    };

    let b = rowBadges('Absent Monitored');
    expect(b.suivi.textContent).toBe('Monitored');
    expect(b.fichier.textContent).toBe('Absent');
    expect(b.fichier.className).toContain('badge-failed');

    b = rowBadges('Downloaded Monitored');
    expect(b.fichier.textContent).toBe('Downloaded');
    expect(b.fichier.className).toContain('badge-success');

    b = rowBadges('Absent Unmonitored');
    expect(b.suivi.textContent).toBe('Unmonitored');
    expect(b.suivi.className).toContain('badge-neutral');
    expect(b.fichier.className).toContain('badge-neutral');

    b = rowBadges('Downloaded Unmonitored');
    expect(b.fichier.className).toContain('badge-success');
  });

  it('shows the playlist match as a green chip with the occurrence count, or a hollow chip when unmatched', () => {
    const movies: RadarrMovieListItem[] = [
      { radarr_id: 1, title: 'Matched Movie', year: 2020, monitored: true, file_state: 'downloaded', matched: true, occurrence_count: 3 },
      { radarr_id: 2, title: 'Lonely Movie', year: 2021, monitored: true, file_state: 'none', matched: false, occurrence_count: 0 },
    ];
    renderTab({ filmsItems: movies });
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Radarr' }), { button: 0 });

    const matched = screen.getByText('Matched Movie').closest('button')!;
    expect(matched.querySelector('.arr-cell--playlist .badge-success')?.textContent).toBe('Matched');
    expect(matched.querySelector('.arr-occ')?.textContent).toBe('3 occ.');

    const lonely = screen.getByText('Lonely Movie').closest('button')!;
    expect(lonely.querySelector('.arr-cell--playlist .badge--hollow')?.textContent).toBe('No match');
    expect(lonely.querySelector('.arr-occ')).toBeNull();
  });

  it('gives each row a poster slab inked from the title, stable across renders', () => {
    const movie: RadarrMovieListItem = { radarr_id: 1, title: 'Ink Movie', year: 2020, monitored: true, file_state: 'none', matched: false, occurrence_count: 0 };
    renderTab({ filmsItems: [movie] });
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Radarr' }), { button: 0 });

    const poster = screen.getByText('Ink Movie').closest('button')!.querySelector('.arr-poster')!;
    expect(poster).toHaveAttribute('data-ink');
    expect(poster).not.toHaveClass('is-stacked');
  });

  it('shows the poster of a matched movie and series in its row slab, stacked for a series', () => {
    const movie: RadarrMovieListItem = { radarr_id: 1, title: 'Poster Movie', year: 2020, monitored: true, file_state: 'none', matched: true, occurrence_count: 1, poster_path: '/m.jpg' };
    const series: SonarrSeriesListItem = { sonarr_id: 1, title: 'Poster Series', year: 2019, monitored: true, file_state: 'none', episode_file_count: 0, episode_count: 8, matched_count: 1, monitored_count: 8, occurrence_count: 1, poster_path: '/s.jpg' };
    renderTab({ filmsItems: [movie], seriesItems: [series] });
    const slab = (title: string) => screen.getByText(title).closest('button')!.querySelector('.arr-poster')!;

    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Radarr' }), { button: 0 });
    expect(slab('Poster Movie').querySelector('img')).toHaveAttribute('src', 'https://image.tmdb.org/t/p/w342/m.jpg');

    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Sonarr' }), { button: 0 });
    expect(slab('Poster Series').querySelector('img')).toHaveAttribute('src', 'https://image.tmdb.org/t/p/w342/s.jpg');
    expect(slab('Poster Series')).toHaveClass('is-stacked');
  });

  it('renders a partial series as a yellow Fichier chip with the downloaded/aired ratio and an episode coverage bar', () => {
    const series: SonarrSeriesListItem[] = [
      { sonarr_id: 1, title: 'Partial Series', year: 2019, monitored: true, file_state: 'partial', episode_file_count: 18, episode_count: 28, matched_count: 2, monitored_count: 4, occurrence_count: 5 },
      { sonarr_id: 2, title: 'Absent Series', year: 2019, monitored: true, file_state: 'none', episode_file_count: 0, episode_count: 8, matched_count: 0, monitored_count: 8, occurrence_count: 0 },
    ];
    renderTab({ seriesItems: series });
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Sonarr' }), { button: 0 });

    const partialRow = screen.getByText('Partial Series').closest('button')!;
    expect(within(partialRow).getByText('Partial 18/28').className).toContain('badge-pending');
    expect(partialRow.querySelector('.arr-progress-text')?.textContent).toBe('2/4 episodes · 5 occ.');
    expect((partialRow.querySelector('.arr-progress i') as HTMLElement).style.width).toBe('50%');
    expect(partialRow.querySelector('.arr-poster')).toHaveClass('is-stacked');

    const absentRow = screen.getByText('Absent Series').closest('button')!;
    expect(absentRow.querySelector('.arr-cell--fichier .badge')!.className).toContain('badge-failed');
  });

  it('keeps full status chips in the narrow layout too, with no dot-only indicators', () => {
    vi.mocked(useIsMobile).mockReturnValue(true);
    const movies: RadarrMovieListItem[] = [
      { radarr_id: 1, title: 'Mobile Movie', year: 2020, monitored: true, file_state: 'none', matched: false, occurrence_count: 0 },
    ];
    renderTab({ filmsItems: movies });
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Radarr' }), { button: 0 });

    const row = screen.getByText('Mobile Movie').closest('button')!;
    expect(row.querySelectorAll('.status-dot')).toHaveLength(0);
    expect(within(row).getByText('Monitored')).toBeInTheDocument();
    expect(within(row).getByText('Absent').className).toContain('badge-failed');
  });

  it('shows Suivi and Fichier in the sidepanel header and per episode row', async () => {
    vi.mocked(api.getSonarrSeriesEpisodes).mockResolvedValue({
      episodes: [
        { season: 1, episode: 1, monitored: true, file_state: 'downloaded', matched: true, occurrences: [] },
        { season: 1, episode: 2, monitored: true, file_state: 'none', matched: false, occurrences: [] },
      ],
    });
    const partialSeries: SonarrSeriesListItem = { ...seriesFixture, file_state: 'partial', episode_file_count: 1, episode_count: 2 };
    renderTab({ seriesItems: [partialSeries] });
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Sonarr' }), { button: 0 });
    fireEvent.click(screen.getByText('Example Series'));

    await waitFor(() => expect(screen.getByText('Season 1')).toBeInTheDocument());
    // The hero line reads like the title panel's: seasons, count, then verdicts.
    const hero = document.querySelector('.title-panel-summary') as HTMLElement;
    expect(within(hero).getByText('S01')).toBeInTheDocument();
    expect(within(hero).getByText('1 of 2 downloaded')).toBeInTheDocument();
    expect(within(hero).getByText('Monitored').dataset.kind).toBe('active');
    expect(within(hero).getByText('Partial').dataset.kind).toBe('pending');

    fireEvent.click(screen.getByText('Season 1'));
    const downloadedRow = screen.getByText('S01 E01').closest('tr')!;
    expect(downloadedRow.querySelector('.badge-success')?.textContent).toBe('Downloaded');
    const absentRow = screen.getByText('S01 E02').closest('tr')!;
    expect(absentRow.querySelector('.badge-failed')?.textContent).toBe('Absent');
  });
});

describe('RadarrSonarrTab search', () => {
  it('debounces the Films search input before calling setFilmsSearch', () => {
    vi.useFakeTimers();
    const setFilmsSearch = vi.fn();
    renderTab({ setFilmsSearch });
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Radarr' }), { button: 0 });

    const input = screen.getByPlaceholderText('Search movies by title...');
    fireEvent.change(input, { target: { value: 'matrix' } });

    expect(setFilmsSearch).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(300);
    });

    expect(setFilmsSearch).toHaveBeenCalledWith('matrix');
    vi.useRealTimers();
  });

  it('shows a search-specific empty state distinct from the no-items empty state', () => {
    renderTab({ filmsSearch: 'nomatch', filmsItems: [] });
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Radarr' }), { button: 0 });

    expect(screen.getByText('No movies match this search')).toBeInTheDocument();
    expect(screen.queryByText('No monitored movies found')).not.toBeInTheDocument();
  });

  it('shows the default empty state when there is no search term', () => {
    renderTab({ filmsItems: [] });
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Radarr' }), { button: 0 });

    expect(screen.getByText('No monitored movies found')).toBeInTheDocument();
  });
});

const seriesEpisodesFixture: SonarrSeriesEpisodesResponse = {
  episodes: [
    { season: 1, episode: 1, monitored: true, file_state: 'downloaded', matched: true, occurrences: [] },
    { season: 1, episode: 2, monitored: true, file_state: 'downloaded', matched: false, occurrences: [] },
    { season: 2, episode: 1, monitored: true, file_state: 'downloaded', matched: true, occurrences: [{ id: 101, resolution: '1080p', state: 'downloaded' }] },
    { season: 2, episode: 2, monitored: true, file_state: 'downloaded', matched: true, occurrences: [] },
  ],
};

const seriesFixture: SonarrSeriesListItem = { sonarr_id: 1, title: 'Example Series', year: 2019, monitored: true, file_state: 'downloaded', episode_file_count: 4, episode_count: 4, matched_count: 3, monitored_count: 4, occurrence_count: 0 };

function openExampleSeries(overrides: Overrides = {}) {
  renderTab({ seriesItems: [seriesFixture], ...overrides });
  fireEvent.mouseDown(screen.getByRole('tab', { name: 'Sonarr' }), { button: 0 });
  fireEvent.click(screen.getByText('Example Series'));
}

describe('RadarrSonarrTab series season grouping', () => {
  it('offers Force download for a downloaded occurrence whose episode Sonarr has no file for', async () => {
    vi.mocked(api.getSonarrSeriesEpisodes).mockResolvedValue({
      episodes: [{ season: 1, episode: 1, monitored: true, file_state: 'none', matched: true, occurrences: [{ id: 101, resolution: '1080p', state: 'downloaded' }] }],
    });
    vi.mocked(api.getItem).mockResolvedValue({
      id: 101, line_hash: 'h', tvg_name: 'Example Series S01E01', group_title: 'VOD', content_type: 'tvshows', state: 'downloaded',
      line_content: '', line_number: 1, created_at: '2026-01-01T00:00:00Z', processed_at: '2026-01-01T00:00:00Z',
      tvshow: { id: 1, tmdb_id: 1, tmdb_title: 'Example Series', tmdb_year: 2019, season: 1, episode: 1 },
    } as unknown as PlaylistItem);
    openExampleSeries();

    fireEvent.click(await screen.findByText('Season 1'));
    fireEvent.click(screen.getByText('S01 E01'));
    fireEvent.click(screen.getByText('1080p'));

    expect(await screen.findByRole('button', { name: 'Force download' })).toBeEnabled();
    expect(screen.getByText('Sonarr has no file: it was deleted or never imported.')).toBeInTheDocument();
  });

  it('groups episodes by season with correct per-season matched/total counts', async () => {
    vi.mocked(api.getSonarrSeriesEpisodes).mockResolvedValue(seriesEpisodesFixture);
    openExampleSeries();

    await waitFor(() => expect(screen.getByText('Season 1')).toBeInTheDocument());
    expect(screen.getByText('1/2')).toBeInTheDocument();
    expect(screen.getByText('Season 2')).toBeInTheDocument();
    expect(screen.getByText('2/2')).toBeInTheDocument();
  });

  it('allows only one season to be expanded at a time', async () => {
    vi.mocked(api.getSonarrSeriesEpisodes).mockResolvedValue(seriesEpisodesFixture);
    openExampleSeries();
    await waitFor(() => expect(screen.getByText('Season 1')).toBeInTheDocument());

    fireEvent.click(screen.getByText('Season 1'));
    expect(screen.getByText('S01 E01')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Season 2'));
    expect(screen.queryByText('S01 E01')).not.toBeInTheDocument();
    expect(screen.getByText('S02 E01')).toBeInTheDocument();
  });

  it('allows only one episode to be expanded at a time within a season, with a visible active state', async () => {
    vi.mocked(api.getSonarrSeriesEpisodes).mockResolvedValue(seriesEpisodesFixture);
    openExampleSeries();
    await waitFor(() => expect(screen.getByText('Season 2')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Season 2'));
    await waitFor(() => expect(screen.getByText('S02 E01')).toBeInTheDocument());

    fireEvent.click(screen.getByText('S02 E01'));
    expect(screen.getByText('S02 E01').closest('tr')).toHaveClass('clickable-row--active');

    fireEvent.click(screen.getByText('S02 E02'));
    expect(screen.getByText('S02 E01').closest('tr')).not.toHaveClass('clickable-row--active');
    expect(screen.getByText('S02 E02').closest('tr')).toHaveClass('clickable-row--active');
  });
});

describe('RadarrSonarrTab mobile sub-tab switcher', () => {
  it('stays operable when isMobile is true', () => {
    vi.mocked(useIsMobile).mockReturnValue(true);
    renderTab({ seriesItems: [seriesFixture] });

    expect(screen.getByRole('tab', { name: 'Radarr' }).closest('.segmented')).not.toBeNull();

    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Sonarr' }), { button: 0 });
    expect(screen.getByText('Example Series')).toBeInTheDocument();
  });
});

describe('RadarrSonarrTab mobile sidepanel lists', () => {
  it('renders movie occurrences as mobile list cards instead of a table', async () => {
    vi.mocked(useIsMobile).mockReturnValue(true);
    vi.mocked(api.getRadarrMovieMatches).mockResolvedValue({
      matched: true,
      occurrences: [{ id: 201, resolution: '1080p', state: 'downloaded' }],
    });
    const movie: RadarrMovieListItem = { radarr_id: 1, title: 'Example Movie', year: 2020, monitored: true, file_state: 'downloaded', matched: true, occurrence_count: 0 };
    renderTab({ filmsItems: [movie] });
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Radarr' }), { button: 0 });
    fireEvent.click(screen.getByText('Example Movie'));

    await waitFor(() => expect(screen.getByText('1080p')).toBeInTheDocument());
    expect(screen.getByText('1080p').closest('table')).toBeNull();
    expect(screen.getByText('1080p').closest('.mobile-list-card')).not.toBeNull();
  });

  it('renders the season/episode list as rows instead of a table', async () => {
    vi.mocked(useIsMobile).mockReturnValue(true);
    vi.mocked(api.getSonarrSeriesEpisodes).mockResolvedValue(seriesEpisodesFixture);
    openExampleSeries();
    await waitFor(() => expect(screen.getByText('Season 1')).toBeInTheDocument());

    fireEvent.click(screen.getByText('Season 1'));
    expect(screen.getByText('S01 E01')).toBeInTheDocument();
    expect(screen.getByText('S01 E01').closest('table')).toBeNull();
    const episode = screen.getByRole('button', { name: /S01 E01/ });
    expect(episode).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(episode);
    expect(episode).toHaveAttribute('aria-expanded', 'true');
    expect(episode.closest('.arr-episode.is-open')?.querySelector('.mobile-episodes')).not.toBeNull();
    expect(document.querySelector('.mobile-list-card')).toBeNull();
  });
});

describe('RadarrSonarrTab filter bar reset', () => {
  it('Films reset calls only the Films handler; the search text is kept', () => {
    const resetFilmsFilters = vi.fn();
    const resetSeriesFilters = vi.fn();
    renderTab({ resetFilmsFilters, resetSeriesFilters, filmsFilter: 'matched', filmsSearch: 'matrix' });
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Radarr' }), { button: 0 });

    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));

    expect(resetFilmsFilters).toHaveBeenCalledTimes(1);
    expect(resetSeriesFilters).not.toHaveBeenCalled();
    expect(screen.getByDisplayValue('matrix')).toBeInTheDocument();
  });

  it('Séries reset calls only the Séries handler', () => {
    const resetFilmsFilters = vi.fn();
    const resetSeriesFilters = vi.fn();
    renderTab({ resetFilmsFilters, resetSeriesFilters, seriesFile: new Set(['none']) });
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Sonarr' }), { button: 0 });

    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));

    expect(resetSeriesFilters).toHaveBeenCalledTimes(1);
    expect(resetFilmsFilters).not.toHaveBeenCalled();
  });

  it('reset is disabled at the default filters and enabled once one differs', () => {
    renderTab();
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Radarr' }), { button: 0 });
    expect(screen.getByRole('button', { name: 'Reset' })).toBeDisabled();
    cleanup();

    renderTab({ filmsStatus: new Set(['monitored', 'unmonitored']) });
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Radarr' }), { button: 0 });
    expect(screen.getByRole('button', { name: 'Reset' })).toBeEnabled();
  });
});

describe('RadarrSonarrTab artwork', () => {
  const tmdbUrl = (path: string) => `https://image.tmdb.org/t/p/w342${path}`;
  const movie: RadarrMovieListItem = {
    radarr_id: 1, title: 'Unheld Movie', year: 2001, monitored: true, file_state: 'none',
    matched: false, occurrence_count: 0, poster_path: '/radarr.jpg',
  };
  const series: SonarrSeriesListItem = {
    sonarr_id: 2, title: 'Unheld Series', year: 2010, monitored: true, file_state: 'none',
    episode_file_count: 0, episode_count: 1, matched_count: 0, monitored_count: 1, occurrence_count: 0,
  };

  const rowPoster = (title: string) =>
    screen.getByText(title).closest('button')!.querySelector('img')?.getAttribute('src');

  const openPanel = async (title: string) => {
    fireEvent.click(screen.getByText(title).closest('button')!);
    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByRole('heading', { name: title, level: 2 });
    return dialog;
  };
  const heroPoster = (dialog: HTMLElement) => dialog.querySelector('.title-panel-poster')?.getAttribute('src');

  const show = (subTab: 'radarr' | 'sonarr', overrides: Overrides) => {
    window.history.replaceState(null, '', `/?subtab=${subTab}`);
    vi.mocked(api.getRadarrMovieMatches).mockResolvedValue({ matched: false, occurrences: [] });
    vi.mocked(api.getSonarrSeriesEpisodes).mockResolvedValue({ episodes: [] });
    renderTab(overrides);
  };

  it('shows a series row its stored poster', () => {
    show('sonarr', { seriesItems: [{ ...series, tvdb_id: 555, poster_path: '/stored.jpg' }] });
    expect(rowPoster(series.title)).toBe(tmdbUrl('/stored.jpg'));
  });

  it('asks the lookup for a series row with only a TVDB ID', () => {
    show('sonarr', { seriesItems: [{ ...series, tvdb_id: 555 }] });
    expect(rowPoster(series.title)).toBe('/api/v1/posters/series/555');
  });

  it('leaves a series row with neither on its ink', () => {
    show('sonarr', { seriesItems: [series] });
    expect(rowPoster(series.title)).toBeUndefined();
  });

  it('shows the panel of an unmatched movie the poster of its row', async () => {
    show('radarr', { filmsItems: [movie] });
    expect(heroPoster(await openPanel(movie.title))).toBe(tmdbUrl('/radarr.jpg'));
  });

  it('shows the panel of a series with no matched episode the poster of its row', async () => {
    show('sonarr', { seriesItems: [{ ...series, tvdb_id: 555 }] });
    expect(heroPoster(await openPanel(series.title))).toBe('/api/v1/posters/series/555');
  });

  it('shows the panel of a title without poster the ink block', async () => {
    show('radarr', { filmsItems: [{ ...movie, poster_path: undefined }] });
    const dialog = await openPanel(movie.title);
    expect(dialog.querySelector('img')).toBeNull();
    expect(dialog.querySelector('.title-panel-hero')?.getAttribute('data-ink')).not.toBeNull();
  });
});
