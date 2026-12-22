import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import i18n from '../i18n';
import { DownloadsSummaryList } from './DownloadsSummaryList';
import { DownloadEnriched } from '../types';

function renderList(downloads: DownloadEnriched[], onRowClick = vi.fn()) {
  render(
    <I18nextProvider i18n={i18n}>
      <DownloadsSummaryList downloads={downloads} loading={false} onRowClick={onRowClick} />
    </I18nextProvider>
  );
  return { onRowClick };
}

const baseDownload: DownloadEnriched = {
  id: 1,
  url: 'http://example.com/movie.mkv',
  status: 'completed',
  retry_count: 0,
  updated_at: '2026-08-27T10:00:00Z',
};

describe('DownloadsSummaryList', () => {
  const originalMatchMedia = window.matchMedia;

  afterEach(() => {
    cleanup();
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

  it('falls back to the file name when content.title is absent', () => {
    setMatchMedia(false);
    renderList([
      { ...baseDownload, download_path: '/data/downloads/Some.Movie.2020.mkv' },
    ]);

    expect(screen.getByText(/Some\.Movie\.2020\.mkv/)).toBeInTheDocument();
  });

  it('only shows a progress indicator for downloading/retrying items', () => {
    setMatchMedia(false);
    renderList([
      { ...baseDownload, id: 1, status: 'completed' },
      { ...baseDownload, id: 2, status: 'downloading', total_bytes: 100, bytes_downloaded: 50 },
    ]);

    expect(screen.getAllByText(/50%/)).toHaveLength(1);
  });

  it('fires onRowClick with the clicked item on desktop', () => {
    setMatchMedia(false);
    const item: DownloadEnriched = { ...baseDownload, id: 42, content: { type: 'movies', title: 'Test Movie' } };
    const { onRowClick } = renderList([item]);

    fireEvent.click(screen.getByText(/Test Movie/));

    expect(onRowClick).toHaveBeenCalledWith(item);
    expect(onRowClick.mock.calls[0][0].id).toBe(42);
  });

  it('renders the same rows at a narrow viewport, with no card or dot-only markup', () => {
    setMatchMedia(true);
    renderList([
      { ...baseDownload, content: { type: 'movies', title: 'Mobile Movie' } },
    ]);

    expect(document.querySelector('.mobile-list-card')).toBeNull();
    expect(document.querySelector('.status-dot')).toBeNull();
    expect(screen.getByText(/Mobile Movie/).closest('button')).toHaveClass('dl-row');
  });

  it('fires onRowClick with the clicked item when the row is a button', () => {
    setMatchMedia(true);
    const item: DownloadEnriched = { ...baseDownload, id: 7, content: { type: 'movies', title: 'Mobile Movie' } };
    const { onRowClick } = renderList([item]);

    fireEvent.click(screen.getByRole('button', { name: /Mobile Movie/ }));

    expect(onRowClick).toHaveBeenCalledWith(item);
  });

  it('shows the type and resolution under the title and the year next to it', () => {
    renderList([
      { ...baseDownload, content: { type: 'tvshows', title: 'Some Show', year: 2022 }, file_info: { extension: 'mkv', folder_name: 'f', file_name: 'x.mkv', has_year_in_path: true, year_mismatch: false, detected_resolution: '1080p', is_valid_format: true } },
    ]);

    const row = screen.getByRole('button', { name: /Some Show/ });
    expect(row.querySelector('.dl-title-main small')?.textContent).toBe('2022');
    expect(row.querySelector('.dl-meta')?.textContent).toBe('TV show · 1080p');
  });

  it('gives each row a poster slab inked from its title', () => {
    renderList([{ ...baseDownload, content: { type: 'movies', title: 'Ink Movie' } }]);

    expect(screen.getByRole('button', { name: /Ink Movie/ }).querySelector('.arr-poster')).toHaveAttribute('data-ink');
  });

  it('shows the TMDB poster of the movie or the series in the slab', () => {
    const work = { id: 1, tmdb_id: 1, tmdb_title: 'x', tmdb_year: 2020 };
    renderList([
      { ...baseDownload, id: 1, content: { type: 'movies', title: 'Some Movie', movie: { ...work, poster_path: '/m.jpg' } } },
      { ...baseDownload, id: 2, content: { type: 'tvshows', title: 'Some Show', tvshow: { ...work, poster_path: '/s.jpg' } } },
    ]);

    const img = (name: RegExp) => screen.getByRole('button', { name }).querySelector('.arr-poster img');
    expect(img(/Some Movie/)).toHaveAttribute('src', 'https://image.tmdb.org/t/p/w342/m.jpg');
    expect(img(/Some Show/)).toHaveAttribute('src', 'https://image.tmdb.org/t/p/w342/s.jpg');
    expect(img(/Some Movie/)).toHaveAttribute('alt', '');
  });

  it('keeps the inked slab when the poster fails to load', () => {
    renderList([
      { ...baseDownload, content: { type: 'movies', title: 'Broken', movie: { id: 1, tmdb_id: 1, tmdb_title: 'Broken', tmdb_year: 2020, poster_path: '/b.jpg' } } },
    ]);

    const slab = screen.getByRole('button', { name: /Broken/ }).querySelector('.arr-poster')!;
    fireEvent.error(slab.querySelector('img')!);

    expect(slab.querySelector('img')).toBeNull();
    expect(slab).toHaveAttribute('data-ink');
  });

  it('shows size and a full green bar for a completed download', () => {
    renderList([{ ...baseDownload, status: 'completed', file_size: 2 * 1024 * 1024 * 1024 }]);

    expect(screen.getByText('2048 MB')).toBeInTheDocument();
    expect(document.querySelector('.dl-bar.is-done')).toBeInTheDocument();
  });

  it('shows the attempt count for a failed download and a dash when there is nothing to show', () => {
    renderList([
      { ...baseDownload, id: 1, status: 'failed', retry_count: 3 },
      { ...baseDownload, id: 2, status: 'pending', retry_count: 0, url: 'http://example.com/pending.mkv' },
    ]);

    expect(screen.getByText('3 attempts')).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  describe('status chip text', () => {
    const chips = () => Array.from(document.querySelectorAll('.dl-cell .badge')).map(el => el.textContent);

    it('shows the plain word for each state, with the same text at any width', () => {
      for (const matches of [false, true]) {
        setMatchMedia(matches);
        renderList([{ ...baseDownload, status: 'completed' }]);
        expect(chips()).toEqual(['Completed']);
        cleanup();
      }
    });

    it('shows Failed for a no-retry failure and appends the retry count otherwise', () => {
      renderList([{ ...baseDownload, status: 'failed', retry_count: 0 }]);
      expect(chips()).toEqual(['Failed']);
      cleanup();

      renderList([{ ...baseDownload, status: 'failed', retry_count: 3 }]);
      expect(chips()).toEqual(['Failed · 3×']);
    });

    it('maps each status to its chip colour', () => {
      const cases: [DownloadEnriched['status'], string][] = [
        ['completed', 'badge-success'], ['downloading', 'badge-progress'], ['failed', 'badge-failed'],
        ['pending', 'badge-pending'], ['retrying', 'badge-pending'], ['cancelled', 'badge-neutral'],
      ];
      for (const [status, cls] of cases) {
        renderList([{ ...baseDownload, status }]);
        expect(document.querySelector('.dl-cell .badge')).toHaveClass(cls);
        cleanup();
      }
    });

    it('contains no emoji', () => {
      renderList([{ ...baseDownload, status: 'failed', retry_count: 2 }]);
      expect(document.body.textContent).not.toMatch(/\p{Extended_Pictographic}/u);
    });
  });
});
