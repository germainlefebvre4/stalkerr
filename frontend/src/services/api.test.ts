import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';

describe('api.getGroupItems', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('appends processing_log_id when the group reports a latest_processing_log_id', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ data: [], total: 0, limit: 10, offset: 0, total_pages: 0 }),
    });
    vi.stubGlobal('fetch', fetchMock);

    await api.getGroupItems({ type: 'movie', movie_id: 5, latest_processing_log_id: 42 }, 1);

    const url = fetchMock.mock.calls[0][0] as string;
    expect(url).toContain('&movie_id=5');
    expect(url).toContain('&processing_log_id=42');
  });

  it('omits processing_log_id when the group has no latest_processing_log_id', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ data: [], total: 0, limit: 10, offset: 0, total_pages: 0 }),
    });
    vi.stubGlobal('fetch', fetchMock);

    await api.getGroupItems({ type: 'movie', movie_id: 5 }, 1);

    const url = fetchMock.mock.calls[0][0] as string;
    expect(url).toContain('&movie_id=5');
    expect(url).not.toContain('processing_log_id');
  });
});

describe('api.testIntegration', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('posts the service/url/api_key to the connectivity-test endpoint and returns the result', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ status: 'ok' }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await api.testIntegration('radarr', 'http://radarr.local', 'my-key');

    expect(fetchMock).toHaveBeenCalledWith('/api/v1/settings/integrations/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ service: 'radarr', url: 'http://radarr.local', api_key: 'my-key' }),
    });
    expect(result).toEqual({ status: 'ok' });
  });

  it('returns a KO result with reason', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ status: 'ko', reason: 'unauthorized' }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await api.testIntegration('jellyfin', 'http://jellyfin.local', '');

    expect(result).toEqual({ status: 'ko', reason: 'unauthorized' });
  });
});

describe('api.listRadarrMovies', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sends the selected Suivi and Fichier values as repeated status and file query parameters', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ data: [], total: 0, limit: 20, offset: 0, total_pages: 0 }),
    });
    vi.stubGlobal('fetch', fetchMock);

    await api.listRadarrMovies(1, 20, undefined, undefined, new Set(['monitored', 'unmonitored']), new Set(['none', 'partial']));

    const url = fetchMock.mock.calls[0][0] as string;
    expect(url).toContain('&status=monitored');
    expect(url).toContain('&status=unmonitored');
    expect(url).toContain('&file=none');
    expect(url).toContain('&file=partial');
  });

  it('omits the status parameter entirely when none is supplied', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ data: [], total: 0, limit: 20, offset: 0, total_pages: 0 }),
    });
    vi.stubGlobal('fetch', fetchMock);

    await api.listRadarrMovies(1, 20);

    const url = fetchMock.mock.calls[0][0] as string;
    expect(url).not.toContain('status=');
    expect(url).not.toContain('file=');
  });
});

describe('api.listSonarrSeries', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sends the selected Suivi and Fichier values as repeated status and file query parameters', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ data: [], total: 0, limit: 20, offset: 0, total_pages: 0 }),
    });
    vi.stubGlobal('fetch', fetchMock);

    await api.listSonarrSeries(1, 20, undefined, undefined, undefined, new Set(['unmonitored']), new Set(['downloaded']));

    const url = fetchMock.mock.calls[0][0] as string;
    expect(url).toContain('&status=unmonitored');
    expect(url).toContain('&file=downloaded');
  });
});

describe('api.dryRunFilter', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('posts the source/attribute/patterns to the dry-run endpoint and returns the summary', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ no_archive: false, total_lines: 3, matched_count: 2, excluded_count: 1, top_matched: [], top_excluded: [] }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await api.dryRunFilter({
      source_name: 'main',
      attributes: ['group_title'],
      group_title_include_patterns: 'FRENCH',
      group_title_exclude_patterns: 'XXX',
    });

    expect(fetchMock).toHaveBeenCalledWith('/api/v1/filters/dryrun', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        source_name: 'main',
        attributes: ['group_title'],
        group_title_include_patterns: 'FRENCH',
        group_title_exclude_patterns: 'XXX',
      }),
    });
    expect(result).toEqual({ no_archive: false, total_lines: 3, matched_count: 2, excluded_count: 1, top_matched: [], top_excluded: [] });
  });

  it('returns the search-results shape when search is set', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ no_archive: false, results: [{ group_title: 'Movies', tvg_name: 'A', matched: true }], truncated: false }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await api.dryRunFilter({ source_name: 'main', attributes: ['group_title'], search: 'Movies' });

    expect(result).toEqual({ no_archive: false, results: [{ group_title: 'Movies', tvg_name: 'A', matched: true }], truncated: false });
  });
});

describe('duplicate keep-one API', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('getDuplicateCandidates GETs the candidates endpoint and returns the typed body', async () => {
    const body = { candidates: [{ download_path: '/m/a.mkv', exists: true, size_bytes: 10, download_info_ids: [1], suggested: true }] };
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => body });
    vi.stubGlobal('fetch', fetchMock);

    const res = await api.getDuplicateCandidates(5);

    expect(fetchMock).toHaveBeenCalledWith('/api/v1/downloads/5/duplicate-candidates');
    expect(res.candidates[0].suggested).toBe(true);
  });

  it('keepDuplicateDownload POSTs the keep-duplicate endpoint and returns the typed body', async () => {
    const body = { occurrences: [{ download_info_id: 5, download_path: '/m/a.mkv', outcome: 'kept' }], refresh: 'requested' };
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => body });
    vi.stubGlobal('fetch', fetchMock);

    const res = await api.keepDuplicateDownload(5);

    expect(fetchMock).toHaveBeenCalledWith('/api/v1/downloads/5/keep-duplicate', { method: 'POST' });
    expect(res.refresh).toBe('requested');
    expect(res.occurrences[0].outcome).toBe('kept');
  });
});


describe('api.getItemRatings', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('requests the item ratings endpoint, forwards the abort signal and parses the response', async () => {
    const payload = {
      tmdb: { score: 86, votes: 1386 },
      rotten_tomatoes: {
        tomatometer: { score: 84, votes: 68, fresh: true },
        popcornmeter: { score: 76, votes: 1000 },
        url: 'https://www.rottentomatoes.com/tv/mobland',
      },
      rotten_tomatoes_status: 'ok',
    };
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => payload });
    vi.stubGlobal('fetch', fetchMock);
    const controller = new AbortController();

    const result = await api.getItemRatings(42, controller.signal);

    expect(fetchMock).toHaveBeenCalledWith('/api/v1/items/42/ratings', { signal: controller.signal });
    expect(result).toEqual(payload);
  });

  it('throws an ApiError carrying the server error code on a non-2xx answer', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 404,
      statusText: 'Not Found',
      json: async () => ({ error: 'not_matched', message: 'item 7 is not matched' }),
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(api.getItemRatings(7)).rejects.toMatchObject({ code: 'not_matched' });
  });
});

describe('api.getSuggestions', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const page = {
    data: [],
    total: 0,
    limit: 20,
    offset: 0,
    total_pages: 0,
    coverage: { scored: 0, eligible: 0 },
  };

  function stubFetch() {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => page });
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  }

  it.each([
    [{}, '/api/v1/suggestions?type=all&recent=false&limit=20&offset=0'],
    [{ type: 'movie' as const }, '/api/v1/suggestions?type=movie&recent=false&limit=20&offset=0'],
    [{ type: 'tv' as const }, '/api/v1/suggestions?type=tv&recent=false&limit=20&offset=0'],
    [{ type: 'all' as const, recent: true, limit: 12 }, '/api/v1/suggestions?type=all&recent=true&limit=12&offset=0'],
    [{ type: 'movie' as const, recent: true, limit: 12 }, '/api/v1/suggestions?type=movie&recent=true&limit=12&offset=0'],
    [{ type: 'tv' as const, recent: true, limit: 12 }, '/api/v1/suggestions?type=tv&recent=true&limit=12&offset=0'],
    [{ type: 'tv' as const, limit: 20, offset: 40 }, '/api/v1/suggestions?type=tv&recent=false&limit=20&offset=40'],
    [{ mode: 'best' as const }, '/api/v1/suggestions?type=all&recent=false&limit=20&offset=0&mode=best'],
    [{ mode: 'discoveries' as const }, '/api/v1/suggestions?type=all&recent=false&limit=20&offset=0&mode=discoveries'],
    [{ genres: ['Thriller'] }, '/api/v1/suggestions?type=all&recent=false&limit=20&offset=0&genre=Thriller'],
    [{ genres: ['Action & Adventure'] }, '/api/v1/suggestions?type=all&recent=false&limit=20&offset=0&genre=Action+%26+Adventure'],
    [{ decades: [1980] }, '/api/v1/suggestions?type=all&recent=false&limit=20&offset=0&decade=1980'],
    [
      { type: 'movie' as const, mode: 'discoveries' as const, genres: ['Drama'], decades: [1970], offset: 20 },
      '/api/v1/suggestions?type=movie&recent=false&limit=20&offset=20&mode=discoveries&genre=Drama&decade=1970',
    ],
    [{ genres: [], decades: [] }, '/api/v1/suggestions?type=all&recent=false&limit=20&offset=0'],
    [
      { genres: ['Comédie', 'Drama'], decades: [1990, 2000] },
      '/api/v1/suggestions?type=all&recent=false&limit=20&offset=0&genre=Com%C3%A9die&genre=Drama&decade=1990&decade=2000',
    ],
  ])('builds the query string for %j', async (options, expectedUrl) => {
    const fetchMock = stubFetch();

    await api.getSuggestions(options);

    expect(fetchMock.mock.calls[0][0]).toBe(expectedUrl);
  });

  it('forwards the abort signal and parses the response', async () => {
    const fetchMock = stubFetch();
    const controller = new AbortController();

    const result = await api.getSuggestions({}, controller.signal);

    expect(fetchMock.mock.calls[0][1]).toEqual({ signal: controller.signal });
    expect(result).toEqual(page);
  });

  it('throws an ApiError carrying the server error code', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        statusText: 'Bad Request',
        json: async () => ({ error: 'invalid_type', message: 'invalid type: anime' }),
      })
    );

    await expect(api.getSuggestions({})).rejects.toMatchObject({ code: 'invalid_type' });
  });
});

describe('api suggestion dismissals', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function stubFetch(response: Record<string, unknown> = { ok: true, json: async () => ({}) }) {
    const fetchMock = vi.fn().mockResolvedValue(response);
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  }

  const failure = (status: number, error: string) => ({
    ok: false,
    status,
    statusText: 'Bad Request',
    json: async () => ({ error, message: error }),
  });

  it('dismisses a title with a JSON POST', async () => {
    const dismissed = { media_type: 'movie', tmdb_id: 603, dismissed_at: '2026-12-21T08:00:00Z' };
    const fetchMock = stubFetch({ ok: true, json: async () => dismissed });

    const result = await api.dismissSuggestion('movie', 603);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/v1/suggestions/dismissals');
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({ 'Content-Type': 'application/json' });
    expect(JSON.parse(init.body)).toEqual({ media_type: 'movie', tmdb_id: 603 });
    expect(result).toEqual(dismissed);
  });

  it('throws an ApiError when the dismissal is refused', async () => {
    stubFetch(failure(400, 'invalid_media_type'));
    await expect(api.dismissSuggestion('tv', 1)).rejects.toMatchObject({ code: 'invalid_media_type' });
  });

  it('lists the dismissed titles with the pagination', async () => {
    const page = { data: [], total: 0, limit: 20, offset: 0, total_pages: 0 };
    const fetchMock = stubFetch({ ok: true, json: async () => page });

    expect(await api.getDismissedSuggestions()).toEqual(page);
    await api.getDismissedSuggestions({ limit: 10, offset: 30 });

    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/suggestions/dismissals?limit=20&offset=0');
    expect(fetchMock.mock.calls[1][0]).toBe('/api/v1/suggestions/dismissals?limit=10&offset=30');
    expect(fetchMock.mock.calls[0][1].method).toBeUndefined();
  });

  it('forwards the abort signal when listing', async () => {
    const fetchMock = stubFetch({ ok: true, json: async () => ({ data: [] }) });
    const controller = new AbortController();

    await api.getDismissedSuggestions({}, controller.signal);

    expect(fetchMock.mock.calls[0][1]).toEqual({ signal: controller.signal });
  });

  it('throws an ApiError when the list cannot be read', async () => {
    stubFetch(failure(500, 'database_error'));
    await expect(api.getDismissedSuggestions()).rejects.toMatchObject({ code: 'database_error' });
  });

  it('restores a title with a DELETE and no body to parse', async () => {
    const json = vi.fn();
    const fetchMock = stubFetch({ ok: true, status: 204, json });

    await expect(api.restoreSuggestion('tv', 1399)).resolves.toBeUndefined();

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/v1/suggestions/dismissals/tv/1399');
    expect(init.method).toBe('DELETE');
    expect(json).not.toHaveBeenCalled();
  });

  it('throws an ApiError when the restoration fails', async () => {
    stubFetch(failure(400, 'invalid_tmdb_id'));
    await expect(api.restoreSuggestion('movie', 0)).rejects.toMatchObject({ code: 'invalid_tmdb_id' });
  });
});

describe('api.getHealth', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  // /health outside /api/v1 is not routed to the backend by every deployment.
  it('probes the health endpoint under the API prefix', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ status: 'healthy' }),
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(api.getHealth()).resolves.toEqual({ status: 'healthy' });
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/health');
  });
});
