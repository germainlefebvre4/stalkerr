import { SuggestionEntry, SuggestionsLibrary, SuggestionsPage } from '../types';

export function movieEntry(overrides: Partial<SuggestionEntry> = {}): SuggestionEntry {
  return {
    item: {
      id: 1,
      tvg_name: 'FR - Heat 1995',
      group_title: 'Movies',
      content_type: 'movies',
      state: 'processed',
      movie: { id: 10, tmdb_id: 949, tmdb_title: 'Heat', tmdb_year: 1995, genres: 'Crime, Drama, Action' },
      line_content: '',
      line_hash: 'h1',
      line_number: 1,
      created_at: '2026-06-01T00:00:00Z',
      downloaded_at: null,
    },
    media_type: 'movie',
    tmdb_id: 949,
    score: 79,
    votes: 7543,
    weighted_rating: 7.8,
    ...overrides,
  };
}

export function seriesEntry(): SuggestionEntry {
  return {
    item: {
      id: 2,
      tvg_name: 'FR - Mobland S01E04',
      group_title: 'Series',
      content_type: 'tvshows',
      state: 'processed',
      tvshow: { id: 20, tmdb_id: 247718, tmdb_title: 'MobLand', tmdb_year: 2025, genres: 'Drama, Crime', season: 1, episode: 4 },
      line_content: '',
      line_hash: 'h2',
      line_number: 2,
      created_at: '2026-06-01T00:00:00Z',
      downloaded_at: null,
    },
    media_type: 'tv',
    tmdb_id: 247718,
    score: 86,
    votes: 1,
    weighted_rating: 8.1,
  };
}

export function suggestionsPage(
  data: SuggestionEntry[],
  extra: { total?: number; scored?: number; eligible?: number; library?: SuggestionsLibrary } = {}
): SuggestionsPage {
  const total = extra.total ?? data.length;
  return {
    data,
    total,
    limit: 20,
    offset: 0,
    total_pages: Math.ceil(total / 20),
    coverage: { scored: extra.scored ?? data.length, eligible: extra.eligible ?? data.length },
    library: extra.library ?? { radarr: 'applied', sonarr: 'applied' },
  };
}
