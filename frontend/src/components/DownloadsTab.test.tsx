import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import * as Tabs from '@radix-ui/react-tabs';
import { I18nextProvider } from 'react-i18next';
import i18n from '../i18n';
import { DownloadsTab } from './DownloadsTab';
import { DownloadEnriched } from '../types';

afterEach(cleanup);

const originalMatchMedia = window.matchMedia;

afterEach(() => {
  window.matchMedia = originalMatchMedia;
});

function setMatchMedia(matches: boolean) {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })) as unknown as typeof window.matchMedia;
}

interface PaginationOverrides {
  downloadsTotal?: number;
  downloadsPage?: number;
  setDownloadsPage?: (page: number | ((prev: number) => number)) => void;
  downloadsLimit?: number;
  setDownloadsLimit?: (limit: number) => void;
  onResyncPath?: (item: DownloadEnriched) => Promise<void>;
  onCancelDownload?: (item: DownloadEnriched) => Promise<void>;
  statusFilter?: string;
  setStatusFilter?: (status: string) => void;
  searchInput?: string;
  setSearchInput?: (value: string) => void;
  cancelledHidden?: number;
}

function renderDownloadsTab(downloads: DownloadEnriched[], overrides: PaginationOverrides = {}) {
  return render(
    <I18nextProvider i18n={i18n}>
      <Tabs.Root value="downloads">
        <DownloadsTab
          downloads={downloads}
          downloadsLoading={false}
          statusFilter={overrides.statusFilter ?? 'active'}
          setStatusFilter={overrides.setStatusFilter ?? (() => {})}
          typeFilter=""
          setTypeFilter={() => {}}
          problemFilter=""
          setProblemFilter={() => {}}
          searchInput={overrides.searchInput ?? ''}
          setSearchInput={overrides.setSearchInput ?? (() => {})}
          cancelledHidden={overrides.cancelledHidden ?? 0}
          downloadsTotal={overrides.downloadsTotal ?? downloads.length}
          downloadsPage={overrides.downloadsPage ?? 1}
          setDownloadsPage={overrides.setDownloadsPage ?? (() => {})}
          downloadsLimit={overrides.downloadsLimit ?? 20}
          setDownloadsLimit={overrides.setDownloadsLimit ?? (() => {})}
          onFetchDownloads={() => {}}
          onOpenMoveDialog={() => {}}
          onOpenRenameDialog={() => {}}
          onResyncPath={overrides.onResyncPath ?? (() => Promise.resolve())}
          onCancelDownload={overrides.onCancelDownload ?? (() => Promise.resolve())}
        />
      </Tabs.Root>
    </I18nextProvider>
  );
}

function openDrawer(download: DownloadEnriched) {
  const title = download.content?.title || download.url.split('/').pop()!;
  fireEvent.click(screen.getByText(new RegExp(title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))));
}

function drawerContent() {
  return within(document.querySelector('.drawer-content') as HTMLElement);
}

const baseDownload: DownloadEnriched = {
  id: 1,
  url: 'http://example.com/movie.mkv',
  status: 'completed',
  retry_count: 1,
  updated_at: '2026-08-27T10:00:00Z',
};

describe('DownloadsTab error banner', () => {
  it('does not show the error banner for a completed download with a leftover error_message', () => {
    const download = {
      ...baseDownload,
      status: 'completed' as const,
      error_message: 'HTTP 429: rate limited',
    };
    renderDownloadsTab([download]);
    openDrawer(download);

    expect(screen.queryByText(/HTTP 429: rate limited/)).not.toBeInTheDocument();
  });

  it('shows the error banner for a failed download with an error_message', () => {
    const download = {
      ...baseDownload,
      status: 'failed' as const,
      error_message: 'HTTP 429: rate limited',
    };
    renderDownloadsTab([download]);
    openDrawer(download);

    expect(screen.getByText(/HTTP 429: rate limited/)).toBeInTheDocument();
  });
});

describe('DownloadsTab sidepanel', () => {
  it('opens the drawer on row click and closes it via the close button', () => {
    const download = { ...baseDownload, content: { type: 'movies' as const, title: 'Test Movie' } };
    renderDownloadsTab([download]);

    expect(screen.queryByText('Download details')).not.toBeInTheDocument();

    openDrawer(download);
    expect(screen.getByText('Download details')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Close'));
    expect(screen.queryByText('Download details')).not.toBeInTheDocument();
  });

  it('does not show Move/Rename/Resync actions for a non-completed download', () => {
    const download = {
      ...baseDownload,
      status: 'downloading' as const,
      content: { type: 'movies' as const, title: 'In Progress Movie' },
      total_bytes: 100,
      bytes_downloaded: 20,
    };
    renderDownloadsTab([download]);
    openDrawer(download);

    expect(screen.queryByText('Move')).not.toBeInTheDocument();
    expect(screen.queryByText('Rename')).not.toBeInTheDocument();
    expect(screen.queryByText('Resync')).not.toBeInTheDocument();
  });

  it('shows Move/Rename/Resync actions in the drawer for a completed download', () => {
    const download = { ...baseDownload, status: 'completed' as const, content: { type: 'movies' as const, title: 'Done Movie' } };
    renderDownloadsTab([download]);
    openDrawer(download);

    expect(screen.getByText('Move')).toBeInTheDocument();
    expect(screen.getByText('Rename')).toBeInTheDocument();
    expect(screen.getByText('Resync')).toBeInTheDocument();
  });

  it('calls onResyncPath with the selected download when Resync is clicked', () => {
    const download = { ...baseDownload, status: 'completed' as const, content: { type: 'movies' as const, title: 'Done Movie' } };
    const onResyncPath = vi.fn(() => Promise.resolve());
    renderDownloadsTab([download], { onResyncPath });
    openDrawer(download);

    fireEvent.click(screen.getByText('Resync'));

    expect(onResyncPath).toHaveBeenCalledWith(download);
  });

  it.each(['pending', 'failed', 'retrying'] as const)(
    'shows the Cancel action in the drawer for a %s download',
    (status) => {
      const download = { ...baseDownload, status, content: { type: 'movies' as const, title: 'Cancellable Movie' } };
      renderDownloadsTab([download]);
      openDrawer(download);

      expect(screen.getByText('Cancel download')).toBeInTheDocument();
    }
  );

  it.each(['completed', 'downloading', 'cancelled'] as const)(
    'does not show the Cancel action in the drawer for a %s download',
    (status) => {
      const download = { ...baseDownload, status, content: { type: 'movies' as const, title: 'Not Cancellable Movie' } };
      renderDownloadsTab([download]);
      openDrawer(download);

      expect(screen.queryByText('Cancel download')).not.toBeInTheDocument();
    }
  );

  it('calls onCancelDownload with the selected download when Cancel is clicked', () => {
    const download = { ...baseDownload, status: 'failed' as const, content: { type: 'movies' as const, title: 'Failed Movie' } };
    const onCancelDownload = vi.fn(() => Promise.resolve());
    renderDownloadsTab([download], { onCancelDownload });
    openDrawer(download);

    fireEvent.click(screen.getByText('Cancel download'));

    expect(onCancelDownload).toHaveBeenCalledWith(download);
  });

  it('closes the drawer automatically when the selected item leaves the downloads list', () => {
    const download = { ...baseDownload, content: { type: 'movies' as const, title: 'Vanishing Movie' } };
    const { rerender } = renderDownloadsTab([download]);
    openDrawer(download);

    expect(screen.getByText('Download details')).toBeInTheDocument();

    rerender(
      <I18nextProvider i18n={i18n}>
        <Tabs.Root value="downloads">
          <DownloadsTab
            downloads={[]}
            downloadsLoading={false}
            statusFilter="active"
            setStatusFilter={() => {}}
            typeFilter=""
            setTypeFilter={() => {}}
            problemFilter=""
            setProblemFilter={() => {}}
            searchInput=""
            setSearchInput={() => {}}
            cancelledHidden={0}
            downloadsTotal={0}
            downloadsPage={1}
            setDownloadsPage={() => {}}
            downloadsLimit={20}
            setDownloadsLimit={() => {}}
            onFetchDownloads={() => {}}
            onOpenMoveDialog={() => {}}
            onOpenRenameDialog={() => {}}
            onResyncPath={() => Promise.resolve()}
            onCancelDownload={() => Promise.resolve()}
          />
        </Tabs.Root>
      </I18nextProvider>
    );

    expect(screen.queryByText('Download details')).not.toBeInTheDocument();
  });
});

describe('DownloadsTab status chip', () => {
  it('shows the plain status word in the drawer at any width', () => {
    for (const matches of [false, true]) {
      setMatchMedia(matches);
      const download = { ...baseDownload, status: 'completed' as const, content: { type: 'movies' as const, title: 'Done Movie' } };
      renderDownloadsTab([download]);
      openDrawer(download);

      expect(drawerContent().getByText('Completed')).toBeInTheDocument();
      cleanup();
    }
  });

  it('shows Failed with the retry count for a retried failure', () => {
    const download = { ...baseDownload, status: 'failed' as const, retry_count: 3, content: { type: 'movies' as const, title: 'Errored Movie' } };
    renderDownloadsTab([download]);
    openDrawer(download);

    expect(drawerContent().getByText('Failed · 3×')).toBeInTheDocument();
  });

  it('shows plain Failed for a failure without retries', () => {
    const download = { ...baseDownload, status: 'failed' as const, retry_count: 0, content: { type: 'movies' as const, title: 'Errored Movie' } };
    renderDownloadsTab([download]);
    openDrawer(download);

    expect(drawerContent().getByText('Failed')).toBeInTheDocument();
  });

  it('leads the drawer with a coloured hero carrying the title', () => {
    const download = { ...baseDownload, content: { type: 'movies' as const, title: 'Hero Movie', year: 2021 } };
    renderDownloadsTab([download]);
    openDrawer(download);

    const hero = document.querySelector('.drawer-content .title-panel-hero')!;
    expect(hero).toHaveAttribute('data-ink');
    expect(hero.querySelector('h2')?.textContent).toBe('Hero Movie');
  });

  it('presents the matched work in the hero, titled without the episode code', () => {
    const download = {
      ...baseDownload,
      content: {
        type: 'tvshows' as const, title: 'Show S02E03', year: 2021, season: 2, episode: 3,
        tvshow: { id: 1, tmdb_id: 42, tmdb_title: 'Show', tmdb_year: 2021, poster_path: '/p.jpg', overview: 'What happens.' },
      },
    };
    renderDownloadsTab([download]);
    openDrawer(download);

    const hero = document.querySelector('.drawer-content .title-panel-hero')!;
    expect(hero.querySelector('h2')?.textContent).toBe('Show');
    expect(hero.querySelector('.title-panel-poster')).toHaveAttribute('src', 'https://image.tmdb.org/t/p/w342/p.jpg');
    expect(hero).toHaveTextContent('Season 2, Episode 3');
    expect(hero).toHaveTextContent('What happens.');
  });

  it('shows an in-progress download as a labelled progress bar', () => {
    const download = { ...baseDownload, status: 'downloading' as const, bytes_downloaded: 500, total_bytes: 1000, file_size: 1000, content: { type: 'movies' as const, title: 'Busy Movie' } };
    renderDownloadsTab([download]);
    openDrawer(download);

    expect(drawerContent().getByRole('progressbar')).toHaveAttribute('aria-valuenow', '50');
  });

  it('contains no emoji in the drawer', () => {
    const download = { ...baseDownload, status: 'failed' as const, retry_count: 2, error_message: 'boom', file_info: { extension: 'mkv', folder_name: 'F', file_name: 'f.mkv', has_year_in_path: false, year_mismatch: false, detected_resolution: '480p', is_valid_format: true }, content: { type: 'movies' as const, title: 'Plain Movie' } };
    renderDownloadsTab([download]);
    openDrawer(download);

    expect(document.querySelector('.drawer-content')!.textContent).not.toMatch(/\p{Extended_Pictographic}/u);
  });
});

describe('DownloadsTab file section paths', () => {
  it('shows target and staging path for an in-progress download', () => {
    const download = {
      ...baseDownload,
      status: 'downloading' as const,
      content: { type: 'movies' as const, title: 'In Progress Movie' },
      target_path: '/media/movies/In.Progress.2024/movie.mkv',
      staging_path: '/tmp/stalkeer-download-abc/download.tmp',
    };
    renderDownloadsTab([download]);
    openDrawer(download);

    expect(screen.getByText(/\/media\/movies\/In\.Progress\.2024\/movie\.mkv/)).toBeInTheDocument();
    expect(screen.getByText(/\/tmp\/stalkeer-download-abc\/download\.tmp/)).toBeInTheDocument();
    expect(screen.queryByText(download.url)).not.toBeInTheDocument();
  });

  it('shows target and staging path for a failed download', () => {
    const download = {
      ...baseDownload,
      status: 'failed' as const,
      content: { type: 'movies' as const, title: 'Failed Movie' },
      target_path: '/media/movies/Failed.2024/movie.mkv',
      staging_path: '/tmp/stalkeer-download-def/download.tmp',
    };
    renderDownloadsTab([download]);
    openDrawer(download);

    expect(screen.getByText(/\/media\/movies\/Failed\.2024\/movie\.mkv/)).toBeInTheDocument();
    expect(screen.getByText(/\/tmp\/stalkeer-download-def\/download\.tmp/)).toBeInTheDocument();
    expect(screen.queryByText(download.url)).not.toBeInTheDocument();
  });

  it('shows only download_path for a completed download, even if target/staging are somehow present', () => {
    const download = {
      ...baseDownload,
      status: 'completed' as const,
      content: { type: 'movies' as const, title: 'Done Movie' },
      download_path: '/media/movies/Done.2024/movie.mkv',
      target_path: '/media/movies/Done.2024/movie.mkv',
      staging_path: '/tmp/stalkeer-download-ghi/download.tmp',
    };
    renderDownloadsTab([download]);
    openDrawer(download);

    expect(screen.getByText('/media/movies/Done.2024/movie.mkv')).toBeInTheDocument();
    expect(screen.queryByText(/\/tmp\/stalkeer-download-ghi\/download\.tmp/)).not.toBeInTheDocument();
  });

  it('prefers target/staging path over a pre-filled download_path on a non-completed download (force-download resume prefill)', () => {
    // force-download persists an extensionless download_path up front (as a
    // resume-target base path) before the transfer even starts, so its mere
    // presence must not be read as "the file is done".
    const download = {
      ...baseDownload,
      status: 'downloading' as const,
      content: { type: 'movies' as const, title: 'Prefilled Movie' },
      download_path: '/downloads/radarr/Prefilled Movie (2024)/Prefilled Movie (2024) [1080p]',
      target_path: '/downloads/radarr/Prefilled Movie (2024)/Prefilled Movie (2024) [1080p].mkv',
      staging_path: '/tmp/stalkeer-download-xyz/download.tmp',
    };
    renderDownloadsTab([download]);
    openDrawer(download);

    expect(screen.getByText(/Prefilled Movie \(2024\) \[1080p\]\.mkv/)).toBeInTheDocument();
    expect(screen.queryByText('/downloads/radarr/Prefilled Movie (2024)/Prefilled Movie (2024) [1080p]')).not.toBeInTheDocument();
  });

  it('falls back to the url, folded away, when none of download_path, target_path, or staging_path are present', () => {
    const download = {
      ...baseDownload,
      status: 'pending' as const,
      content: { type: 'movies' as const, title: 'Pending Movie' },
    };
    renderDownloadsTab([download]);
    openDrawer(download);

    expect(screen.getByText(download.url)).not.toBeVisible();
    fireEvent.click(screen.getByText(i18n.t('playlist:drawer.rawUrlSection')));
    expect(screen.getByText(download.url)).toBeVisible();
  });
});

describe('DownloadsTab pagination', () => {
  it('renders pagination controls below the list when there are downloads', () => {
    renderDownloadsTab([], { downloadsTotal: 45, downloadsPage: 1, downloadsLimit: 20 });

    expect(screen.getByTitle('Next page')).toBeInTheDocument();
    expect(screen.getByDisplayValue('20')).toBeInTheDocument();
  });

  it('does not render pagination controls when there are no downloads', () => {
    renderDownloadsTab([], { downloadsTotal: 0 });

    expect(screen.queryByTitle('Next page')).not.toBeInTheDocument();
  });

  it('navigating to another page calls setDownloadsPage with the target page', () => {
    const setDownloadsPage = vi.fn();
    renderDownloadsTab([], { downloadsTotal: 45, downloadsPage: 1, downloadsLimit: 20, setDownloadsPage });

    fireEvent.click(screen.getByRole('button', { name: '2' }));

    expect(setDownloadsPage).toHaveBeenCalledWith(2);
  });

  it('changing the items-per-page value calls setDownloadsLimit with the new limit', () => {
    const setDownloadsLimit = vi.fn();
    renderDownloadsTab([], { downloadsTotal: 45, downloadsPage: 1, downloadsLimit: 20, setDownloadsLimit });

    fireEvent.change(screen.getByDisplayValue('20'), { target: { value: '50' } });

    expect(setDownloadsLimit).toHaveBeenCalledWith(50);
  });
});

describe('DownloadsTab status filter, search and hidden cancelled indicator', () => {
  it('offers the status options as single-choice chips and marks the current one', () => {
    renderDownloadsTab([], { statusFilter: 'active' });
    const group = within(screen.getByRole('group', { name: 'Status' }));
    expect(group.getAllByRole('button').map(b => b.textContent)).toEqual(
      ['Active', 'All', 'Completed', 'In progress', 'Pending', 'Retrying', 'Failed', 'Cancelled'],
    );
    expect(group.getByRole('button', { name: 'Active' })).toHaveAttribute('aria-pressed', 'true');
    expect(group.getByRole('button', { name: 'Failed' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('pressing a status chip reports its mapped value', () => {
    const setStatusFilter = vi.fn();
    renderDownloadsTab([], { setStatusFilter });
    fireEvent.click(within(screen.getByRole('group', { name: 'Status' })).getByRole('button', { name: 'In progress' }));
    expect(setStatusFilter).toHaveBeenCalledWith('downloading');
  });

  it('offers Type and Problem chips, the first of each meaning no filter', () => {
    renderDownloadsTab([]);
    const type = within(screen.getByRole('group', { name: 'Type' }));
    expect(type.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true');
    expect(type.getAllByRole('button')).toHaveLength(3);
    const problem = within(screen.getByRole('group', { name: 'Problem' }));
    expect(problem.getByRole('button', { name: 'None' })).toHaveAttribute('aria-pressed', 'true');
    expect(problem.getAllByRole('button')).toHaveLength(5);
  });

  it('refresh is next to the search field', () => {
    renderDownloadsTab([]);
    expect(screen.getByRole('button', { name: 'Refresh' })).toBeInTheDocument();
  });

  it('forwards typing in the search input', () => {
    const setSearchInput = vi.fn();
    renderDownloadsTab([], { setSearchInput });
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'peacemaker' } });
    expect(setSearchInput).toHaveBeenCalledWith('peacemaker');
  });

  it('shows the hidden cancelled indicator when active and count > 0, and switches to cancelled on click', () => {
    const setStatusFilter = vi.fn();
    renderDownloadsTab([], { cancelledHidden: 3, setStatusFilter });
    fireEvent.click(screen.getByText('3 cancelled hidden'));
    expect(setStatusFilter).toHaveBeenCalledWith('cancelled');
  });

  it('hides the indicator at zero count', () => {
    renderDownloadsTab([], { cancelledHidden: 0 });
    expect(screen.queryByText(/cancelled hidden/)).not.toBeInTheDocument();
  });

  it('hides the indicator when the status is not active', () => {
    renderDownloadsTab([], { cancelledHidden: 3, statusFilter: 'all' });
    expect(screen.queryByText(/cancelled hidden/)).not.toBeInTheDocument();
  });
});
