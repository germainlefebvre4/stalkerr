import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import i18n from '../i18n';
import { ErrorsTable } from './ErrorsTable';
import { DownloadEnriched } from '../types';

afterEach(cleanup);

function renderTable(downloads: DownloadEnriched[], onRowClick = vi.fn()) {
  render(
    <I18nextProvider i18n={i18n}>
      <ErrorsTable downloads={downloads} loading={false} onRowClick={onRowClick} />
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

describe('ErrorsTable', () => {
  it('renders one badge per applicable reason for an item with multiple problems', () => {
    const download: DownloadEnriched = {
      ...baseDownload,
      content: { type: 'movies', title: 'Multi Problem Movie' },
      file_info: {
        extension: '.xyz',
        folder_name: 'Multi Problem Movie',
        file_name: 'multi.xyz',
        has_year_in_path: false,
        year_mismatch: false,
        is_valid_format: false,
      },
    };
    renderTable([download]);

    expect(screen.getByText(/Missing year/)).toBeInTheDocument();
    expect(screen.getByText(/Invalid extension/)).toBeInTheDocument();
    expect(screen.queryByText(/Inconsistent year/)).not.toBeInTheDocument();
  });

  it('falls back to the file name derived from file_info when content.title is unavailable', () => {
    const download: DownloadEnriched = {
      ...baseDownload,
      file_info: {
        extension: '.mkv',
        folder_name: 'SomeFolder',
        file_name: 'some.file.mkv',
        has_year_in_path: false,
        year_mismatch: false,
        is_valid_format: true,
      },
    };
    renderTable([download]);

    expect(screen.getByText(/some\.file\.mkv/)).toBeInTheDocument();
  });

  it('fires onRowClick with the clicked item', () => {
    const item: DownloadEnriched = {
      ...baseDownload,
      id: 42,
      content: { type: 'movies', title: 'Clickable Movie' },
      file_info: {
        extension: '.mkv',
        folder_name: 'Clickable.Movie.Folder',
        file_name: 'clickable.mkv',
        has_year_in_path: false,
        year_mismatch: false,
        is_valid_format: true,
      },
    };
    const { onRowClick } = renderTable([item]);

    fireEvent.click(screen.getByText(/Clickable Movie/));

    expect(onRowClick).toHaveBeenCalledWith(item);
  });

  it('renders the duplicate download badge for an item with duplicate_siblings', () => {
    const download: DownloadEnriched = {
      ...baseDownload,
      content: { type: 'movies', title: 'Duplicated Movie' },
      duplicate_siblings: [{ download_info_id: 2, download_path: '/media/movies/Duplicated Movie (2)/file.mkv' }],
    };
    renderTable([download]);

    expect(screen.getByText(/Duplicate download/)).toBeInTheDocument();
  });

  it('puts the type, extension and folder under the title, with reasons as chips', () => {
    const download: DownloadEnriched = {
      ...baseDownload,
      content: { type: 'tvshows', title: 'Folder Show', year: 2022 },
      file_info: { extension: 'mkv', folder_name: 'Folder.Show.S01', file_name: 'a.mkv', has_year_in_path: false, year_mismatch: true, detected_year: 2021, is_valid_format: true },
    };
    renderTable([download]);

    const row = screen.getByRole('button', { name: /Folder Show/ });
    expect(row.querySelector('.dl-meta')?.textContent).toContain('TV show · mkv');
    expect(row.querySelector('.err-folder')?.textContent).toBe('Folder.Show.S01');
    expect(Array.from(row.querySelectorAll('.badge-failed')).map(b => b.textContent)).toEqual(['Missing year', 'Inconsistent year']);
    expect(row.querySelector('.err-year')?.textContent).toContain('Detected: 2021');
    expect(row.querySelector('.err-year')?.textContent).toContain('Expected: 2022');
    expect(row.querySelector('.arr-poster')).toHaveAttribute('data-ink');
  });

  it('shows no year evidence when the problem is not about the year', () => {
    const download: DownloadEnriched = {
      ...baseDownload,
      content: { type: 'movies', title: 'Ext Movie', year: 2020 },
      file_info: { extension: 'xyz', folder_name: 'F', file_name: 'a.xyz', has_year_in_path: true, year_mismatch: false, is_valid_format: false },
    };
    renderTable([download]);

    expect(screen.getByRole('button', { name: /Ext Movie/ }).querySelector('.err-year')?.textContent).toBe('');
  });

  it('shows the movie or series poster in the row slab, and the ink without one', () => {
    renderTable([
      {
        ...baseDownload,
        content: { type: 'movies', title: 'With Poster', movie: { id: 1, tmdb_id: 2, tmdb_title: 'With Poster', tmdb_year: 2000, poster_path: '/m.jpg' } },
      },
      {
        ...baseDownload,
        id: 2,
        content: { type: 'tvshows', title: 'Series Poster', tvshow: { id: 3, tmdb_id: 4, tmdb_title: 'Series Poster', tmdb_year: 2001, poster_path: '/s.jpg' } },
      },
      { ...baseDownload, id: 3, content: { type: 'movies', title: 'No Poster' } },
    ]);
    const slab = (name: RegExp) => screen.getByRole('button', { name }).querySelector('.arr-poster')!;

    expect(slab(/With Poster/).querySelector('img')).toHaveAttribute('src', 'https://image.tmdb.org/t/p/w342/m.jpg');
    expect(slab(/Series Poster/).querySelector('img')).toHaveAttribute('src', 'https://image.tmdb.org/t/p/w342/s.jpg');
    expect(slab(/No Poster/).querySelector('img')).toBeNull();
    expect(slab(/No Poster/)).toHaveAttribute('data-ink');
  });

  it('contains no emoji', () => {
    renderTable([{ ...baseDownload, content: { type: 'movies', title: 'Plain' }, duplicate_siblings: [{ download_info_id: 2, download_path: '/x.mkv' }] }]);
    expect(document.body.textContent).not.toMatch(/\p{Extended_Pictographic}/u);
  });
});
