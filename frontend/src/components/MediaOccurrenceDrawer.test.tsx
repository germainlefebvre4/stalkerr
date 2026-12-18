import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import i18n from '../i18n';
import { MediaOccurrenceDrawerBody } from './MediaOccurrenceDrawer';
import { api } from '../services/api';
import { ItemRatings, PlaylistItem } from '../types';

vi.mock('../services/api', () => ({
  api: {
    getItemRatings: vi.fn(),
    forceDownload: vi.fn(),
  },
  ApiError: class ApiError extends Error {},
}));

const baseItem: PlaylistItem = {
  id: 7,
  tvg_name: 'MobLand S01E01',
  group_title: 'Series',
  content_type: 'tvshows',
  state: 'pending',
  line_content: '#EXTINF:-1,MobLand',
  line_hash: 'h',
  line_number: 1,
  created_at: '2026-01-01T00:00:00Z',
  downloaded_at: null,
  tvshow: { id: 1, tmdb_id: 247718, tmdb_title: 'MobLand', tmdb_year: 2025, season: 1, episode: 1 },
} as PlaylistItem;

const matchedMovie: PlaylistItem = {
  ...baseItem,
  id: 8,
  content_type: 'movies',
  tvshow: undefined,
  movie: { id: 2, tmdb_id: 603, tmdb_title: 'The Matrix', tmdb_year: 1999 },
} as PlaylistItem;

const unmatched: PlaylistItem = { ...baseItem, id: 9, content_type: 'uncategorized', tvshow: undefined };

const ratings: ItemRatings = {
  tmdb: { score: 86, votes: 1386 },
  rotten_tomatoes: { tomatometer: { score: 84, votes: 68, fresh: true }, url: 'https://www.rottentomatoes.com/tv/mobland' },
  rotten_tomatoes_status: 'ok',
};

function renderDrawer(item: PlaylistItem) {
  return render(
    <I18nextProvider i18n={i18n}>
      <MediaOccurrenceDrawerBody item={item} onOpenOverride={vi.fn()} />
    </I18nextProvider>,
  );
}

describe('MediaOccurrenceDrawerBody ratings', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en');
  });
  afterEach(() => {
    cleanup();
    vi.resetAllMocks();
  });

  it('stays fully usable while the ratings request is pending, with a placeholder reserved', () => {
    vi.mocked(api.getItemRatings).mockReturnValue(new Promise(() => {}));
    renderDrawer(baseItem);

    expect(screen.getByTestId('ratings-placeholder')).toBeInTheDocument();
    // Action bar and card content are rendered and enabled immediately.
    expect(screen.getByRole('button', { name: 'Force download' })).toBeEnabled();
    expect(screen.getByRole('button', { name: /Associate/i })).toBeEnabled();
    expect(screen.getByText('MobLand')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /TMDB/ })).toHaveAttribute('href', 'https://www.themoviedb.org/tv/247718');
  });

  it('shows the badges once loaded, for a TV show', async () => {
    vi.mocked(api.getItemRatings).mockResolvedValue(ratings);
    renderDrawer(baseItem);

    expect(await screen.findByRole('link', { name: 'Tomatometer: 84%' })).toBeInTheDocument();
    // The score is not a second link to TMDB: the "TMDB" button is the only one.
    expect(screen.getByRole('img', { name: 'TMDB score: 86%' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'TMDB score: 86%' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /TMDB/ })).toHaveLength(1);
    expect(screen.queryByTestId('ratings-placeholder')).not.toBeInTheDocument();
    expect(api.getItemRatings).toHaveBeenCalledWith(7, expect.any(AbortSignal));
  });

  it('keeps a single TMDB link, to the movie page, for a movie', async () => {
    vi.mocked(api.getItemRatings).mockResolvedValue({ tmdb: { score: 80 } });
    renderDrawer(matchedMovie);

    expect(await screen.findByRole('img', { name: 'TMDB score: 80%' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /TMDB/ })).toHaveAttribute('href', 'https://www.themoviedb.org/movie/603');
  });

  it('removes the placeholder without any error message when the request fails', async () => {
    vi.mocked(api.getItemRatings).mockRejectedValue(new Error('network down'));
    renderDrawer(baseItem);

    await waitFor(() => expect(screen.queryByTestId('ratings-placeholder')).not.toBeInTheDocument());
    expect(screen.queryByText(/error|failed|network down/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Force download' })).toBeEnabled();
  });

  it('does not request or display ratings for an unmatched item', () => {
    renderDrawer(unmatched);

    expect(api.getItemRatings).not.toHaveBeenCalled();
    expect(screen.queryByTestId('ratings-placeholder')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Force download' })).toBeDisabled();
  });

  it('shows only the new item ratings when the selection changes while loading', async () => {
    let resolveFirst!: (r: ItemRatings) => void;
    vi.mocked(api.getItemRatings).mockImplementation((id: number) =>
      id === 7
        ? new Promise<ItemRatings>(res => { resolveFirst = res; })
        : Promise.resolve({ tmdb: { score: 55 } }),
    );

    const { rerender } = renderDrawer(baseItem);
    await waitFor(() => expect(api.getItemRatings).toHaveBeenCalledWith(7, expect.any(AbortSignal)));
    rerender(
      <I18nextProvider i18n={i18n}>
        <MediaOccurrenceDrawerBody item={matchedMovie} onOpenOverride={vi.fn()} />
      </I18nextProvider>,
    );

    expect(await screen.findByRole('img', { name: 'TMDB score: 55%' })).toBeInTheDocument();
    resolveFirst(ratings); // the earlier item's response arrives late
    await new Promise(r => setTimeout(r, 0));
    expect(screen.queryByRole('link', { name: /Tomatometer/ })).not.toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'TMDB score: 55%' })).toBeInTheDocument();
  });
});
