import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor, within, act } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import * as Tabs from '@radix-ui/react-tabs';
import i18n from '../i18n';
import { SuggestionsTab } from './SuggestionsTab';
import { api } from '../services/api';
import { SUGGESTIONS_DISPLAY_STORAGE_KEY, SUGGESTIONS_SECTION_STORAGE_KEY, SUGGESTIONS_TYPE_STORAGE_KEY, SUGGESTIONS_MODE_STORAGE_KEY } from '../hooks/useSuggestions';
import { DismissedSuggestion, SuggestionEntry, SuggestionsFacets } from '../types';
import { movieEntry, seriesEntry, suggestionsPage } from '../test/suggestionFixtures';

vi.mock('../services/api', () => ({
  api: {
    getSuggestions: vi.fn(),
    getDismissedSuggestions: vi.fn(),
    dismissSuggestion: vi.fn(),
    restoreSuggestion: vi.fn(),
    // The details drawer loads these when it opens.
    getItemRatings: vi.fn().mockResolvedValue({}),
    forceDownload: vi.fn(),
  },
  ApiError: class ApiError extends Error {},
}));

function renderTab() {
  return render(
    <I18nextProvider i18n={i18n}>
      <Tabs.Root value="suggestions">
        <SuggestionsTab />
      </Tabs.Root>
    </I18nextProvider>
  );
}

function entryWithId(id: number, title: string): SuggestionEntry {
  const base = movieEntry();
  return {
    ...base,
    tmdb_id: id,
    item: { ...base.item, id, movie: { id, tmdb_id: id, tmdb_title: title, tmdb_year: 2000 } },
  };
}

/** Routes the zone (recent=true) and the list (recent=false) requests to separate responses. */
function mockResponses(zone: ReturnType<typeof suggestionsPage>, list: ReturnType<typeof suggestionsPage>) {
  vi.mocked(api.getSuggestions).mockImplementation(async options => (options?.recent ? zone : list));
}

const RECENT = /^Recently processed/;
const RANKED = /^(Best rated|Discoveries)/;

/** Radix tabs are selected on mouse down, not on click. */
function openSection(name: RegExp) {
  fireEvent.mouseDown(screen.getByRole('tab', { name }));
}

beforeEach(() => {
  localStorage.clear();
  // Most of these tests are about the ranked list, so it is the section on screen
  // unless a test asks for the other one (or clears this to get the first visit).
  localStorage.setItem(SUGGESTIONS_SECTION_STORAGE_KEY, 'ranked');
  vi.mocked(api.getSuggestions).mockReset();
  vi.mocked(api.getDismissedSuggestions).mockReset().mockResolvedValue({ data: [], total: 0, limit: 20, offset: 0, total_pages: 0 });
  vi.mocked(api.dismissSuggestion).mockReset().mockResolvedValue({ media_type: 'movie', tmdb_id: 1, dismissed_at: '2026-12-21T08:00:00Z' });
  vi.mocked(api.restoreSuggestion).mockReset().mockResolvedValue(undefined);
  vi.mocked(api.getItemRatings).mockResolvedValue({});
});
afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('SuggestionsTab sections', () => {
  it('opens on "Recently processed" at the first visit, each tab saying how many titles it holds', async () => {
    localStorage.removeItem(SUGGESTIONS_SECTION_STORAGE_KEY);
    mockResponses(
      suggestionsPage([entryWithId(1, 'Fresh Movie')]),
      suggestionsPage([entryWithId(2, 'Classic Movie')], { total: 45 })
    );
    renderTab();

    const panel = await screen.findByRole('tabpanel', { name: 'Recently processed 1' });
    expect(within(panel).getByText('Fresh Movie')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Best rated 45' })).toHaveAttribute('aria-selected', 'false');
    expect(screen.queryByText('Classic Movie')).not.toBeInTheDocument();
  });

  it('switches section without reloading, and remembers it', async () => {
    localStorage.removeItem(SUGGESTIONS_SECTION_STORAGE_KEY);
    mockResponses(suggestionsPage([entryWithId(1, 'Fresh Movie')]), suggestionsPage([entryWithId(2, 'Classic Movie')]));
    renderTab();
    await screen.findByText('Fresh Movie');
    const calls = vi.mocked(api.getSuggestions).mock.calls.length;

    openSection(RANKED);

    expect(screen.getByText('Classic Movie')).toBeInTheDocument();
    expect(screen.queryByText('Fresh Movie')).not.toBeInTheDocument();
    expect(localStorage.getItem(SUGGESTIONS_SECTION_STORAGE_KEY)).toBe('ranked');
    expect(api.getSuggestions).toHaveBeenCalledTimes(calls);
  });

  it('keeps only the Type filter on "Recently processed"', async () => {
    localStorage.setItem(SUGGESTIONS_MODE_STORAGE_KEY, 'discoveries');
    mockFacetedResponses();
    renderTab();
    await screen.findByRole('button', { name: /^Genre / });

    openSection(RECENT);

    expect(screen.getByRole('button', { name: 'TV shows' })).toBeInTheDocument();
    expect(queryFilterButtons()).toEqual([]);
    expect(screen.queryByRole('button', { name: 'Best' })).not.toBeInTheDocument();
    expect(screen.queryByText(/changes every week/)).not.toBeInTheDocument();
  });

  it('keeps the empty "Recently processed" tab, says why and leads to the other one', async () => {
    localStorage.removeItem(SUGGESTIONS_SECTION_STORAGE_KEY);
    mockResponses(suggestionsPage([]), suggestionsPage([entryWithId(2, 'Classic Movie')]));
    renderTab();

    expect(await screen.findByText('Nothing new in the last 7 days')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Recently processed 0' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Go to Best rated' }));

    expect(screen.getByText('Classic Movie')).toBeInTheDocument();
    expect(screen.queryByText('Nothing new in the last 7 days')).not.toBeInTheDocument();
  });

  it('says there is no suggestion for the type, not that nothing is new, when both are empty', async () => {
    localStorage.removeItem(SUGGESTIONS_SECTION_STORAGE_KEY);
    mockResponses(suggestionsPage([]), suggestionsPage([], { scored: 0, eligible: 0 }));
    renderTab();

    expect(await screen.findByText('No suggestion for this type')).toBeInTheDocument();
    expect(screen.queryByText('Nothing new in the last 7 days')).not.toBeInTheDocument();
  });

  it('lists a title in both sections when it qualifies for both', async () => {
    const both = entryWithId(1, 'Both Places');
    mockResponses(suggestionsPage([both]), suggestionsPage([both]));
    renderTab();

    expect(await screen.findByText('Both Places')).toBeInTheDocument();
    openSection(RECENT);
    expect(screen.getByText('Both Places')).toBeInTheDocument();
  });

  it('shows the poster in both sections', async () => {
    const withPoster = (id: number, title: string) => {
      const entry = entryWithId(id, title);
      entry.item.movie!.poster_path = `/${id}.jpg`;
      return entry;
    };
    mockResponses(suggestionsPage([withPoster(1, 'A')]), suggestionsPage([withPoster(2, 'B')]));
    const { container } = renderTab();

    await screen.findByText('B');
    expect(container.querySelectorAll('.suggestion-card-slab img')).toHaveLength(1);
    openSection(RECENT);
    expect(container.querySelectorAll('.suggestion-card-slab img')).toHaveLength(1);
  });
});

describe('SuggestionsTab media type selector', () => {
  it('reloads both lists on page 1 for the chosen type and remembers it', async () => {
    mockResponses(suggestionsPage([entryWithId(1, 'Fresh Movie')]), suggestionsPage([entryWithId(2, 'Classic Movie')]));
    renderTab();
    await screen.findByText('Classic Movie');
    vi.mocked(api.getSuggestions).mockClear();
    mockResponses(suggestionsPage([]), suggestionsPage([seriesEntry()]));

    fireEvent.click(screen.getByRole('button', { name: 'TV shows' }));

    await screen.findByText('MobLand');
    const calls = vi.mocked(api.getSuggestions).mock.calls.map(c => c[0]);
    expect(calls).toContainEqual({ type: 'tv', recent: true, limit: 12 });
    expect(calls).toContainEqual({ type: 'tv', recent: false, limit: 20, offset: 0, mode: 'best' });
    expect(localStorage.getItem(SUGGESTIONS_TYPE_STORAGE_KEY)).toBe('tv');
    expect(screen.getByRole('button', { name: 'TV shows' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('opens with the remembered type selected', async () => {
    localStorage.setItem(SUGGESTIONS_TYPE_STORAGE_KEY, 'movie');
    mockResponses(suggestionsPage([]), suggestionsPage([entryWithId(2, 'Classic Movie')]));
    renderTab();

    await screen.findByText('Classic Movie');
    expect(screen.getByRole('button', { name: 'Movies' })).toHaveAttribute('aria-pressed', 'true');
    expect(vi.mocked(api.getSuggestions).mock.calls.every(c => c[0]?.type === 'movie')).toBe(true);
  });
});

describe('SuggestionsTab pagination', () => {
  it('pages the list without reloading or changing the zone', async () => {
    const zoneEntry = entryWithId(1, 'Fresh Movie');
    vi.mocked(api.getSuggestions).mockImplementation(async options => {
      if (options?.recent) return suggestionsPage([zoneEntry]);
      const offset = options?.offset ?? 0;
      return { ...suggestionsPage([entryWithId(100 + offset, `Ranked ${offset}`)], { total: 45 }), offset };
    });
    renderTab();
    await screen.findByText('Ranked 0');
    vi.mocked(api.getSuggestions).mockClear();

    fireEvent.click(screen.getByRole('button', { name: '2' }));

    await screen.findByText('Ranked 20');
    const calls = vi.mocked(api.getSuggestions).mock.calls.map(c => c[0]);
    expect(calls).toEqual([{ type: 'all', recent: false, limit: 20, offset: 20, mode: 'best' }]);
    openSection(RECENT);
    expect(screen.getByText('Fresh Movie')).toBeInTheDocument();
  });
});

describe('SuggestionsTab score coverage hint', () => {
  it('states how many titles are scored out of how many are eligible', async () => {
    mockResponses(
      suggestionsPage([]),
      suggestionsPage([entryWithId(2, 'Classic Movie')], { scored: 12000, eligible: 16000 })
    );
    renderTab();

    expect(await screen.findByText(/12,000 of 16,000 titles scored/)).toBeInTheDocument();
  });

  it('is not shown once every eligible title is scored', async () => {
    mockResponses(suggestionsPage([]), suggestionsPage([entryWithId(2, 'Classic Movie')], { scored: 5, eligible: 5 }));
    renderTab();

    await screen.findByText('Classic Movie');
    expect(screen.queryByText(/titles scored/)).not.toBeInTheDocument();
  });

  it('disappears when a reload reports full coverage', async () => {
    mockResponses(suggestionsPage([]), suggestionsPage([entryWithId(2, 'Classic Movie')], { scored: 4, eligible: 5 }));
    renderTab();
    await screen.findByText(/4 of 5 titles scored/);

    mockResponses(suggestionsPage([]), suggestionsPage([entryWithId(2, 'Classic Movie')], { scored: 5, eligible: 5 }));
    fireEvent.click(screen.getByRole('button', { name: /Refresh/ }));

    await waitFor(() => expect(screen.queryByText(/titles scored/)).not.toBeInTheDocument());
  });
});

describe('SuggestionsTab states', () => {
  it('shows a loading state while fetching', async () => {
    vi.mocked(api.getSuggestions).mockReturnValue(new Promise(() => {}));
    renderTab();

    expect(await screen.findByText('Loading suggestions...')).toBeInTheDocument();
  });

  it('explains that scores are computed during processing when nothing is scored yet', async () => {
    mockResponses(suggestionsPage([]), suggestionsPage([], { scored: 0, eligible: 16000 }));
    renderTab();

    expect(await screen.findByText('Scores not computed yet')).toBeInTheDocument();
    expect(screen.getByText(/TMDB scores are computed during processing/)).toBeInTheDocument();
    expect(screen.queryByText('No suggestion for this type')).not.toBeInTheDocument();
  });

  it('shows a distinct empty state when no suggestion exists for the type', async () => {
    mockResponses(suggestionsPage([]), suggestionsPage([], { scored: 0, eligible: 0 }));
    renderTab();

    expect(await screen.findByText('No suggestion for this type')).toBeInTheDocument();
    expect(screen.queryByText('Scores not computed yet')).not.toBeInTheDocument();
  });

  it('shows an error with a retry that recovers, and does not stay loading', async () => {
    vi.mocked(api.getSuggestions).mockRejectedValue(new Error('boom'));
    renderTab();

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Could not load suggestions');
    expect(screen.queryByText('Loading suggestions...')).not.toBeInTheDocument();

    mockResponses(suggestionsPage([]), suggestionsPage([entryWithId(2, 'Classic Movie')]));
    fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }));

    expect(await screen.findByText('Classic Movie')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('SuggestionsTab details drawer', () => {
  it('opens the existing details drawer for the card\'s representative item', async () => {
    mockResponses(suggestionsPage([]), suggestionsPage([entryWithId(2, 'Classic Movie')]));
    renderTab();

    fireEvent.click(await screen.findByRole('button', { name: /^Classic Movie/ }));

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toBeInTheDocument();
    expect(vi.mocked(api.getItemRatings)).toHaveBeenCalledWith(2, expect.anything());
  });

  it('reloads both lists when the drawer closes, so an owned title disappears', async () => {
    mockResponses(suggestionsPage([]), suggestionsPage([entryWithId(2, 'Classic Movie'), entryWithId(3, 'Other Movie')]));
    renderTab();
    fireEvent.click(await screen.findByRole('button', { name: /^Classic Movie/ }));
    await screen.findByRole('dialog');
    vi.mocked(api.getSuggestions).mockClear();
    // After a download from the sidepanel the title is owned: the API no longer returns it.
    mockResponses(suggestionsPage([]), suggestionsPage([entryWithId(3, 'Other Movie')]));

    fireEvent.click(screen.getByRole('button', { name: /Close/ }));

    await waitFor(() => expect(screen.queryByText('Classic Movie')).not.toBeInTheDocument());
    expect(screen.getByText('Other Movie')).toBeInTheDocument();
    const calls = vi.mocked(api.getSuggestions).mock.calls.map(c => c[0]);
    expect(calls).toContainEqual(expect.objectContaining({ recent: true }));
    expect(calls).toContainEqual(expect.objectContaining({ recent: false }));
  });

  it('offers no download control on the cards themselves', async () => {
    mockResponses(suggestionsPage([entryWithId(1, 'A')]), suggestionsPage([entryWithId(2, 'B')]));
    renderTab();

    await screen.findByText('B');
    expect(screen.queryByRole('button', { name: /download/i })).not.toBeInTheDocument();
  });
});

describe('SuggestionsTab library notice', () => {
  const listWith = (library: { radarr: 'applied' | 'not_configured' | 'unavailable'; sonarr: 'applied' | 'not_configured' | 'unavailable' }) =>
    suggestionsPage([entryWithId(2, 'Classic Movie')], { library });

  it('names Radarr when its library is unavailable and still shows the list', async () => {
    mockResponses(suggestionsPage([]), listWith({ radarr: 'unavailable', sonarr: 'applied' }));
    renderTab();

    expect(await screen.findByText(/The Radarr library could not be read/)).toBeInTheDocument();
    expect(screen.getByText('Classic Movie')).toBeInTheDocument();
  });

  it('names both services when both are unavailable', async () => {
    mockResponses(suggestionsPage([]), listWith({ radarr: 'unavailable', sonarr: 'unavailable' }));
    renderTab();

    expect(await screen.findByText(/The Radarr and Sonarr libraries could not be read/)).toBeInTheDocument();
  });

  it('shows no notice for a service that is not configured', async () => {
    mockResponses(suggestionsPage([]), listWith({ radarr: 'not_configured', sonarr: 'not_configured' }));
    renderTab();

    await screen.findByText('Classic Movie');
    expect(screen.queryByText(/could not be read/)).not.toBeInTheDocument();
  });

  it('shows no notice when both libraries were read', async () => {
    mockResponses(suggestionsPage([]), listWith({ radarr: 'applied', sonarr: 'applied' }));
    renderTab();

    await screen.findByText('Classic Movie');
    expect(screen.queryByText(/could not be read/)).not.toBeInTheDocument();
  });

  it('shows no notice when the server does not report a library', async () => {
    const { library: _library, ...legacy } = suggestionsPage([entryWithId(2, 'Classic Movie')]);
    void _library;
    mockResponses(suggestionsPage([]), legacy);
    renderTab();

    await screen.findByText('Classic Movie');
    expect(screen.queryByText(/could not be read/)).not.toBeInTheDocument();
  });
});

describe('SuggestionsTab library notice per media type', () => {
  const withLibrary = (library: { radarr: 'applied' | 'unavailable'; sonarr: 'applied' | 'unavailable' }) =>
    suggestionsPage([entryWithId(2, 'Classic Movie')], { library });

  it('ignores an unavailable Sonarr when movies are selected', async () => {
    localStorage.setItem(SUGGESTIONS_TYPE_STORAGE_KEY, 'movie');
    mockResponses(suggestionsPage([]), withLibrary({ radarr: 'applied', sonarr: 'unavailable' }));
    renderTab();

    await screen.findByText('Classic Movie');
    expect(screen.queryByText(/could not be read/)).not.toBeInTheDocument();
  });

  it('names Radarr alone when movies are selected and Radarr is unavailable', async () => {
    localStorage.setItem(SUGGESTIONS_TYPE_STORAGE_KEY, 'movie');
    mockResponses(suggestionsPage([]), withLibrary({ radarr: 'unavailable', sonarr: 'unavailable' }));
    renderTab();

    expect(await screen.findByText(/The Radarr library could not be read/)).toBeInTheDocument();
  });

  it('names Sonarr alone when TV shows are selected and Sonarr is unavailable', async () => {
    localStorage.setItem(SUGGESTIONS_TYPE_STORAGE_KEY, 'tv');
    mockResponses(suggestionsPage([]), withLibrary({ radarr: 'unavailable', sonarr: 'unavailable' }));
    renderTab();

    expect(await screen.findByText(/The Sonarr library could not be read/)).toBeInTheDocument();
  });
});

describe('SuggestionsTab bounded list', () => {
  it('offers 5 pages and no further page when the API caps the total at 100', async () => {
    mockResponses(suggestionsPage([]), suggestionsPage([entryWithId(2, 'Classic Movie')], { total: 100, scored: 16000, eligible: 16000 }));
    renderTab();
    await screen.findByText('Classic Movie');

    expect(screen.getByRole('button', { name: '5' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '6' })).not.toBeInTheDocument();
  });
});

type FilterName = 'Genre' | 'Decade';

const filterButton = (filter: FilterName) => screen.getByRole('button', { name: new RegExp(`^${filter} `) });
const queryFilterButtons = () => screen.queryAllByRole('button', { name: /^(Genre|Decade) / });

/** Opens the checkbox menu of a filter from the keyboard. */
function openFilter(filter: FilterName) {
  fireEvent.keyDown(filterButton(filter), { key: 'Enter' });
  return screen.getByRole('menu');
}

const option = (menu: HTMLElement, label: string) =>
  within(menu).getByRole('menuitemcheckbox', { name: new RegExp(`^${label}`) });

/** Ticks or unticks values, then closes the menu. */
function toggle(filter: FilterName, ...labels: string[]) {
  const menu = openFilter(filter);
  labels.forEach(label => fireEvent.click(option(menu, label)));
  fireEvent.keyDown(menu, { key: 'Escape' });
}

const facets: SuggestionsFacets = {
  genres: [{ name: 'Drama', count: 40 }, { name: 'Thriller', count: 12 }],
  decades: [{ decade: 2000, count: 8 }, { decade: 1990, count: 5 }],
};

/** A list response that carries the facet values and answers a genre or decade with its own titles. */
function mockFacetedResponses(opts: { filtered?: ReturnType<typeof suggestionsPage> } = {}) {
  vi.mocked(api.getSuggestions).mockImplementation(async options => {
    if (options?.recent) return suggestionsPage([]);
    const filtered = options?.genres || options?.decades;
    const base = filtered && opts.filtered ? opts.filtered : suggestionsPage([entryWithId(2, 'Classic Movie')]);
    return { ...base, facets };
  });
}

function listRequests() {
  return vi.mocked(api.getSuggestions).mock.calls.map(c => c[0]).filter(o => o?.recent === false);
}
function zoneRequests() {
  return vi.mocked(api.getSuggestions).mock.calls.map(c => c[0]).filter(o => o?.recent === true);
}

describe('SuggestionsTab ordering mode', () => {
  it('opens in "Best", without the rotation notice, on the best rated heading', async () => {
    mockResponses(suggestionsPage([]), suggestionsPage([entryWithId(2, 'Classic Movie')]));
    renderTab();

    await screen.findByText('Classic Movie');
    expect(screen.getByRole('button', { name: 'Best' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Discoveries' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByText(/changes every week/)).not.toBeInTheDocument();
    expect(screen.getByRole('tabpanel', { name: /^Best rated/ })).toBeInTheDocument();
    expect(listRequests()).toEqual([{ type: 'all', recent: false, limit: 20, offset: 0, mode: 'best' }]);
  });

  it('numbers the rows of the ranked list in "Best" and not in "Discoveries"', async () => {
    mockResponses(suggestionsPage([]), suggestionsPage([entryWithId(2, 'Classic Movie')]));
    renderTab();
    await screen.findByText('Classic Movie');
    const ranked = screen.getByRole('tabpanel', { name: /^Best rated/ });
    expect(within(ranked).getByText('Rank 1')).toBeInTheDocument();

    mockResponses(suggestionsPage([]), suggestionsPage([entryWithId(5, 'Rotating Movie')]));
    fireEvent.click(screen.getByRole('button', { name: 'Discoveries' }));
    await screen.findByText('Rotating Movie');
    expect(screen.queryByText(/^Rank \d+$/)).not.toBeInTheDocument();
  });

  it('switches to "Discoveries": reloads the list on page 1, leaves the zone alone, says it rotates weekly', async () => {
    mockResponses(suggestionsPage([entryWithId(1, 'Fresh Movie')]), suggestionsPage([entryWithId(2, 'Classic Movie')]));
    renderTab();
    await screen.findByText('Classic Movie');
    vi.mocked(api.getSuggestions).mockClear();
    mockResponses(suggestionsPage([entryWithId(1, 'Fresh Movie')]), suggestionsPage([entryWithId(5, 'Rotating Movie')]));

    fireEvent.click(screen.getByRole('button', { name: 'Discoveries' }));

    await screen.findByText('Rotating Movie');
    expect(listRequests()).toEqual([{ type: 'all', recent: false, limit: 20, offset: 0, mode: 'discoveries' }]);
    expect(zoneRequests()).toEqual([]);
    expect(screen.getByText(/The selection changes every week/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Discoveries' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('tabpanel', { name: /^Discoveries/ })).toBeInTheDocument();
    expect(localStorage.getItem(SUGGESTIONS_MODE_STORAGE_KEY)).toBe('discoveries');
    openSection(RECENT);
    expect(screen.getByText('Fresh Movie')).toBeInTheDocument();
  });

  it('opens in the remembered mode after a reload', async () => {
    localStorage.setItem(SUGGESTIONS_MODE_STORAGE_KEY, 'discoveries');
    mockResponses(suggestionsPage([]), suggestionsPage([entryWithId(2, 'Classic Movie')]));
    renderTab();

    await screen.findByText('Classic Movie');
    expect(screen.getByRole('button', { name: 'Discoveries' })).toHaveAttribute('aria-pressed', 'true');
    expect(listRequests().every(o => o?.mode === 'discoveries')).toBe(true);
  });

  it('always asks for the zone with the type alone, whatever the mode', async () => {
    localStorage.setItem(SUGGESTIONS_MODE_STORAGE_KEY, 'discoveries');
    mockResponses(suggestionsPage([entryWithId(1, 'Fresh Movie')]), suggestionsPage([entryWithId(2, 'Classic Movie')]));
    renderTab();

    await screen.findByText('Classic Movie');
    expect(zoneRequests()).toEqual([{ type: 'all', recent: true, limit: 12 }]);
  });
});

// jsdom has no PointerEvent, so the pointer type is set by hand.
function touchDown(target: Element) {
  const event = new MouseEvent('pointerdown', { bubbles: true, cancelable: true, button: 0 });
  Object.defineProperty(event, 'pointerType', { value: 'touch' });
  fireEvent(target, event);
}

describe('SuggestionsTab genre and decade filters', () => {
  it('offers the genres and decades of the API, each with its count', async () => {
    mockFacetedResponses();
    renderTab();
    await screen.findByRole('button', { name: /^Genre / });
    const entries = (filter: FilterName) => {
      const menu = openFilter(filter);
      const texts = within(menu).getAllByRole('menuitemcheckbox').map(o => o.textContent);
      fireEvent.keyDown(menu, { key: 'Escape' });
      return texts;
    };

    expect(entries('Genre')).toEqual(['All genres', 'Drama40', 'Thriller12']);
    expect(entries('Decade')).toEqual(['All decades', '2000s8', '1990s5']);
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();
  });

  it('offers no filter when the API lists no value', async () => {
    mockResponses(suggestionsPage([]), suggestionsPage([entryWithId(2, 'Classic Movie')]));
    renderTab();

    await screen.findByText('Classic Movie');
    expect(queryFilterButtons()).toEqual([]);
  });

  it('keeps the menu open while several values are ticked, and unticks one', async () => {
    mockFacetedResponses();
    renderTab();
    await screen.findByRole('button', { name: /^Genre / });
    const menu = openFilter('Genre');

    fireEvent.click(option(menu, 'Drama'));
    fireEvent.click(option(menu, 'Thriller'));

    await waitFor(() => expect(listRequests().at(-1)?.genres).toEqual(['Drama', 'Thriller']));
    expect(option(menu, 'Drama')).toHaveAttribute('aria-checked', 'true');
    expect(option(menu, 'Thriller')).toHaveAttribute('aria-checked', 'true');
    expect(option(menu, 'All genres')).toHaveAttribute('aria-checked', 'false');

    fireEvent.click(option(menu, 'Drama'));

    await waitFor(() => expect(listRequests().at(-1)?.genres).toEqual(['Thriller']));
    expect(option(menu, 'Drama')).toHaveAttribute('aria-checked', 'false');
  });

  it('unticks every value of a filter with its "All" entry', async () => {
    mockFacetedResponses();
    renderTab();
    await screen.findByRole('button', { name: /^Decade / });
    toggle('Decade', '2000s', '1990s');
    expect(filterButton('Decade')).toHaveAccessibleName('Decade 2 decades');

    toggle('Decade', 'All decades');

    expect(filterButton('Decade')).toHaveAccessibleName('Decade All decades');
    await waitFor(() => expect(listRequests().at(-1)?.decades).toBeUndefined());
  });

  it('on a phone, leaves the chips of the sheet alone while the menu is open', async () => {
    const matchMedia = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: true, media: query, addEventListener: () => {}, removeEventListener: () => {},
    })) as unknown as typeof window.matchMedia;
    try {
      mockFacetedResponses();
      renderTab();
      fireEvent.click(await screen.findByRole('button', { name: 'Filters' }));
      const sheet = await screen.findByRole('dialog');
      await within(sheet).findByRole('button', { name: /^Genre / });
      const chip = () => within(sheet).queryByRole('button', { name: 'Remove filter: Drama', hidden: true });
      const menu = openFilter('Genre');

      fireEvent.click(option(menu, 'Drama'));
      expect(chip()).not.toBeInTheDocument();
      fireEvent.keyDown(menu, { key: 'Escape' });

      expect(chip()).toBeInTheDocument();
    } finally {
      window.matchMedia = matchMedia;
    }
  });

  it('under a finger, opens the menu on the tap rather than on contact', async () => {
    mockFacetedResponses();
    renderTab();
    const button = await screen.findByRole('button', { name: /^Genre / });

    // A swipe that starts on the button ends without a click.
    touchDown(button);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    fireEvent.click(button);
    expect(screen.getByRole('menu')).toBeInTheDocument();
  });

  it('under a finger, closes the menu only once the tap outside has ended', async () => {
    mockFacetedResponses();
    renderTab();
    await screen.findByRole('button', { name: /^Genre / });
    openFilter('Genre');
    // The menu listens for outside presses from the next tick on.
    await act(() => new Promise(resolve => setTimeout(resolve, 0)));

    touchDown(document.body);
    expect(screen.getByRole('menu')).toBeInTheDocument();

    fireEvent.click(document.body);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('removes one value with its chip and moves focus to the menu button', async () => {
    mockFacetedResponses();
    renderTab();
    await screen.findByRole('button', { name: /^Genre / });
    toggle('Genre', 'Drama', 'Thriller');

    fireEvent.click(screen.getByRole('button', { name: 'Remove filter: Drama' }));

    await waitFor(() => expect(listRequests().at(-1)?.genres).toEqual(['Thriller']));
    expect(screen.queryByRole('button', { name: 'Remove filter: Drama' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove filter: Thriller' })).toBeInTheDocument();
    expect(filterButton('Genre')).toHaveFocus();
  });

  it('filters by genre on page 1 and still offers every genre', async () => {
    mockFacetedResponses({ filtered: suggestionsPage([entryWithId(7, 'A Thriller')]) });
    renderTab();
    await screen.findByRole('button', { name: /^Genre / });
    vi.mocked(api.getSuggestions).mockClear();

    toggle('Genre', 'Thriller');

    await screen.findByText('A Thriller');
    expect(listRequests()).toEqual([{ type: 'all', recent: false, limit: 20, offset: 0, mode: 'best', genres: ['Thriller'] }]);
    expect(zoneRequests()).toEqual([]);
    expect(filterButton('Genre')).toHaveAccessibleName('Genre 1 genre');
    expect(within(openFilter('Genre')).getAllByRole('menuitemcheckbox')).toHaveLength(3);
  });

  it('combines genres and decades', async () => {
    mockFacetedResponses({ filtered: suggestionsPage([entryWithId(7, 'A Thriller')]) });
    renderTab();
    await screen.findByRole('button', { name: /^Genre / });

    toggle('Genre', 'Thriller');
    await screen.findByText('A Thriller');
    vi.mocked(api.getSuggestions).mockClear();
    toggle('Decade', '1990s');

    await waitFor(() => expect(listRequests()).toHaveLength(1));
    expect(listRequests()[0]).toEqual({ type: 'all', recent: false, limit: 20, offset: 0, mode: 'best', genres: ['Thriller'], decades: [1990] });
  });

  it('keeps the filters the other media type also offers', async () => {
    mockFacetedResponses({ filtered: suggestionsPage([entryWithId(7, 'A Thriller')]) });
    renderTab();
    await screen.findByRole('button', { name: /^Genre / });
    toggle('Genre', 'Thriller');
    toggle('Decade', '1990s');
    await screen.findByText('A Thriller');
    vi.mocked(api.getSuggestions).mockClear();

    fireEvent.click(screen.getByRole('button', { name: 'TV shows' }));

    await waitFor(() => expect(listRequests()).toHaveLength(1));
    expect(listRequests()[0]).toEqual({ type: 'tv', recent: false, limit: 20, offset: 0, mode: 'best', genres: ['Thriller'], decades: [1990] });
    expect(filterButton('Genre')).toHaveAccessibleName('Genre 1 genre');
    expect(filterButton('Decade')).toHaveAccessibleName('Decade 1 decade');
  });

  it('does not let a value with no title be ticked, but lets a ticked one be unticked', async () => {
    let count = 3;
    vi.mocked(api.getSuggestions).mockImplementation(async options => ({
      ...suggestionsPage(options?.recent ? [] : [entryWithId(2, 'Classic Movie')]),
      facets: { genres: [{ name: 'Drama', count }, { name: 'Western', count: 0 }], decades: [] },
    }));
    renderTab();
    await screen.findByRole('button', { name: /^Genre / });
    let menu = openFilter('Genre');
    expect(option(menu, 'Western')).toHaveAttribute('aria-disabled', 'true');
    expect(option(menu, 'Drama')).not.toHaveAttribute('aria-disabled');

    count = 0;
    fireEvent.click(option(menu, 'Drama'));
    await waitFor(() => expect(option(menu, 'Drama')).toHaveTextContent('0'));

    expect(option(menu, 'Drama')).not.toHaveAttribute('aria-disabled');
    fireEvent.click(option(menu, 'Drama'));
    menu = screen.getByRole('menu');
    expect(option(menu, 'Drama')).toHaveAttribute('aria-checked', 'false');
  });

  it('clears the filters with a control that only shows while one is active', async () => {
    mockFacetedResponses({ filtered: suggestionsPage([entryWithId(7, 'A Thriller')]) });
    renderTab();
    await screen.findByRole('button', { name: /^Genre / });
    toggle('Genre', 'Thriller');
    await screen.findByText('A Thriller');
    vi.mocked(api.getSuggestions).mockClear();

    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));

    await screen.findByText('Classic Movie');
    expect(listRequests()).toEqual([{ type: 'all', recent: false, limit: 20, offset: 0, mode: 'best' }]);
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();
  });

  it('shows a dedicated empty state that names the filters and offers to clear them', async () => {
    mockFacetedResponses({ filtered: suggestionsPage([]) });
    renderTab();
    await screen.findByRole('button', { name: /^Genre / });
    toggle('Genre', 'Drama', 'Thriller');
    toggle('Decade', '1990s');

    expect(await screen.findByText('No suggestion matches these filters')).toBeInTheDocument();
    expect(screen.getByText(/No title matches the genres Drama or Thriller and the 1990s/)).toBeInTheDocument();
    // Distinct from the "no suggestion for this type" state.
    expect(screen.queryByText('No suggestion for this type')).not.toBeInTheDocument();
    vi.mocked(api.getSuggestions).mockClear();

    const clearButtons = screen.getAllByRole('button', { name: 'Clear filters' });
    fireEvent.click(clearButtons[clearButtons.length - 1]);

    await screen.findByText('Classic Movie');
    expect(screen.queryByText('No suggestion matches these filters')).not.toBeInTheDocument();
  });

  it('does not change the zone when a filter is selected', async () => {
    vi.mocked(api.getSuggestions).mockImplementation(async options => {
      if (options?.recent) return suggestionsPage([entryWithId(1, 'Fresh Movie')]);
      return { ...suggestionsPage([entryWithId(2, 'Classic Movie')]), facets };
    });
    renderTab();
    await screen.findByRole('button', { name: /^Genre / });
    toggle('Genre', 'Drama');
    await waitFor(() => expect(listRequests().some(o => o?.genres?.includes('Drama'))).toBe(true));

    openSection(RECENT);
    expect(screen.getByText('Fresh Movie')).toBeInTheDocument();
    expect(zoneRequests().every(o => o?.genres === undefined && o?.decades === undefined && o?.mode === undefined)).toBe(true);
  });
});

function dismissedEntry(id: number, extra: Partial<DismissedSuggestion> = {}): DismissedSuggestion {
  return { media_type: 'movie', tmdb_id: id, dismissed_at: '2026-12-01T10:00:00Z', title: `Gone ${id}`, year: 1999, ...extra };
}

function dismissedPage(items: DismissedSuggestion[], total = items.length) {
  return { data: items, total, limit: 20, offset: 0, total_pages: Math.ceil(total / 20) };
}

describe('SuggestionsTab dismissing a title', () => {
  it('dismisses from a card without opening the details, then shows the refilled list', async () => {
    mockResponses(suggestionsPage([]), suggestionsPage([entryWithId(2, 'Classic Movie'), entryWithId(3, 'Other Movie')]));
    renderTab();
    await screen.findByText('Classic Movie');
    vi.mocked(api.getSuggestions).mockClear();
    mockResponses(suggestionsPage([]), suggestionsPage([entryWithId(3, 'Other Movie'), entryWithId(4, 'Refill Movie')]));

    fireEvent.click(screen.getByRole('button', { name: 'Not interested: Classic Movie' }));

    await screen.findByText('Refill Movie');
    expect(api.dismissSuggestion).toHaveBeenCalledWith('movie', 2);
    expect(screen.queryByText('Classic Movie')).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(api.getItemRatings).not.toHaveBeenCalled();
  });

  it('removes a dismissed title from the zone too', async () => {
    localStorage.setItem(SUGGESTIONS_SECTION_STORAGE_KEY, 'recent');
    const both = entryWithId(1, 'Both Places');
    mockResponses(suggestionsPage([both]), suggestionsPage([both, entryWithId(2, 'Classic Movie')]));
    renderTab();
    await screen.findByText('Both Places');
    mockResponses(suggestionsPage([]), suggestionsPage([entryWithId(2, 'Classic Movie')]));

    fireEvent.click(screen.getByRole('button', { name: 'Not interested: Both Places' }));

    await waitFor(() => expect(screen.queryByText('Both Places')).not.toBeInTheDocument());
    openSection(RANKED);
    expect(screen.getByText('Classic Movie')).toBeInTheDocument();
    expect(screen.queryByText('Both Places')).not.toBeInTheDocument();
  });

  it('dismisses from the details sidepanel, which closes', async () => {
    mockResponses(suggestionsPage([]), suggestionsPage([entryWithId(2, 'Classic Movie'), entryWithId(3, 'Other Movie')]));
    renderTab();
    fireEvent.click(await screen.findByRole('button', { name: /^Classic Movie/ }));
    const dialog = await screen.findByRole('dialog');
    mockResponses(suggestionsPage([]), suggestionsPage([entryWithId(3, 'Other Movie')]));

    fireEvent.click(within(dialog).getByRole('button', { name: 'Not interested' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.dismissSuggestion).toHaveBeenCalledWith('movie', 2);
    await waitFor(() => expect(screen.queryByText('Classic Movie')).not.toBeInTheDocument());
    expect(screen.getByText('Other Movie')).toBeInTheDocument();
  });

  it('keeps the title and tells the user when the dismissal fails', async () => {
    mockResponses(suggestionsPage([]), suggestionsPage([entryWithId(2, 'Classic Movie')]));
    vi.mocked(api.dismissSuggestion).mockRejectedValue(new Error('boom'));
    renderTab();
    await screen.findByText('Classic Movie');

    fireEvent.click(screen.getByRole('button', { name: 'Not interested: Classic Movie' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not dismiss this title');
    expect(screen.getByText('Classic Movie')).toBeInTheDocument();
    // The failure is not a loading failure: the list is still usable.
    expect(screen.queryByText('Could not load suggestions')).not.toBeInTheDocument();
  });
});

describe('SuggestionsTab dismissed titles view', () => {
  it('shows the number of dismissed titles on the control', async () => {
    mockResponses(suggestionsPage([]), suggestionsPage([entryWithId(2, 'Classic Movie')]));
    vi.mocked(api.getDismissedSuggestions).mockResolvedValue(dismissedPage([], 7));
    renderTab();

    expect(await screen.findByRole('button', { name: 'Dismissed titles (7)' })).toBeInTheDocument();
  });

  it('stays reachable when the suggestions list is empty', async () => {
    mockResponses(suggestionsPage([]), suggestionsPage([]));
    vi.mocked(api.getDismissedSuggestions).mockResolvedValue(dismissedPage([dismissedEntry(1)], 3));
    renderTab();

    expect(await screen.findByText('No suggestion for this type')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Dismissed titles (3)' })).toBeInTheDocument();
  });

  it('lists the dismissed titles with their type, year and date, and goes back', async () => {
    mockResponses(suggestionsPage([]), suggestionsPage([entryWithId(2, 'Classic Movie')]));
    vi.mocked(api.getDismissedSuggestions).mockResolvedValue(
      dismissedPage([dismissedEntry(1), dismissedEntry(9, { media_type: 'tv', title: 'Gone Show', year: 2012 })])
    );
    renderTab();
    fireEvent.click(await screen.findByRole('button', { name: /^Dismissed titles/ }));

    const view = await screen.findByRole('region', { name: 'Dismissed titles' });
    expect(within(view).getByText('Gone 1')).toBeInTheDocument();
    expect(within(view).getByText('(1999)')).toBeInTheDocument();
    expect(within(view).getByText('Movie')).toBeInTheDocument();
    expect(within(view).getByText('TV show')).toBeInTheDocument();
    expect(within(view).getAllByText(/Dismissed on \d{2}\/\d{2}\/2026/)).toHaveLength(2);
    // The ranked list is replaced by the view.
    expect(screen.queryByText('Classic Movie')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Back to suggestions' }));

    expect(await screen.findByText('Classic Movie')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Dismissed titles' })).not.toBeInTheDocument();
  });

  it('restores a title: it leaves the view and the suggestions are reloaded', async () => {
    mockResponses(suggestionsPage([]), suggestionsPage([entryWithId(2, 'Classic Movie')]));
    vi.mocked(api.getDismissedSuggestions).mockResolvedValue(dismissedPage([dismissedEntry(1), dismissedEntry(2)]));
    renderTab();
    fireEvent.click(await screen.findByRole('button', { name: /^Dismissed titles/ }));
    const view = await screen.findByRole('region', { name: 'Dismissed titles' });
    vi.mocked(api.getSuggestions).mockClear();
    vi.mocked(api.getDismissedSuggestions).mockResolvedValue(dismissedPage([dismissedEntry(2)]));

    fireEvent.click(within(view).getByRole('button', { name: 'Restore Gone 1' }));

    await waitFor(() => expect(within(view).queryByText('Gone 1')).not.toBeInTheDocument());
    expect(api.restoreSuggestion).toHaveBeenCalledWith('movie', 1);
    expect(within(view).getByText('Gone 2')).toBeInTheDocument();
    await waitFor(() => expect(vi.mocked(api.getSuggestions)).toHaveBeenCalled());
    // The count on the control follows.
    await screen.findByRole('button', { name: 'Back to suggestions' });
  });

  it('shows the poster of a dismissed title, and the ink slab without one', async () => {
    mockResponses(suggestionsPage([]), suggestionsPage([]));
    vi.mocked(api.getDismissedSuggestions).mockResolvedValue(
      dismissedPage([dismissedEntry(1, { poster_path: '/gone.jpg' }), dismissedEntry(2)])
    );
    renderTab();
    fireEvent.click(await screen.findByRole('button', { name: /^Dismissed titles/ }));

    const view = await screen.findByRole('region', { name: 'Dismissed titles' });
    const slab = (title: string) => within(view).getByText(title).closest('li')!.querySelector('.suggestion-card-slab')!;
    expect(slab('Gone 1').querySelector('img')).toHaveAttribute('src', 'https://image.tmdb.org/t/p/w342/gone.jpg');
    expect(slab('Gone 2').querySelector('img')).toBeNull();
    expect(slab('Gone 2').querySelector('svg')).not.toBeNull();
  });

  it('lists a title that is no longer stored by its id, and still offers to restore it', async () => {
    mockResponses(suggestionsPage([]), suggestionsPage([]));
    vi.mocked(api.getDismissedSuggestions).mockResolvedValue(
      dismissedPage([{ media_type: 'tv', tmdb_id: 777, dismissed_at: '2026-12-01T10:00:00Z' }])
    );
    renderTab();
    fireEvent.click(await screen.findByRole('button', { name: /^Dismissed titles/ }));

    const view = await screen.findByRole('region', { name: 'Dismissed titles' });
    expect(within(view).getByText('Title no longer stored (TMDB id 777)')).toBeInTheDocument();
    fireEvent.click(within(view).getByRole('button', { name: /^Restore/ }));

    await waitFor(() => expect(api.restoreSuggestion).toHaveBeenCalledWith('tv', 777));
  });

  it('says so when nothing is dismissed', async () => {
    mockResponses(suggestionsPage([]), suggestionsPage([entryWithId(2, 'Classic Movie')]));
    renderTab();
    fireEvent.click(await screen.findByRole('button', { name: 'Dismissed titles (0)' }));

    expect(await screen.findByText('You have not dismissed any title.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Restore/ })).not.toBeInTheDocument();
  });

  it('shows the same view in French', async () => {
    await i18n.changeLanguage('fr');
    try {
      mockResponses(suggestionsPage([]), suggestionsPage([entryWithId(2, 'Classic Movie')]));
      vi.mocked(api.getDismissedSuggestions).mockResolvedValue(dismissedPage([dismissedEntry(1)]));
      renderTab();
      fireEvent.click(await screen.findByRole('button', { name: 'Titres écartés (1)' }));

      expect(await screen.findByRole('button', { name: 'Restaurer Gone 1' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Retour aux suggestions' })).toBeInTheDocument();
    } finally {
      await i18n.changeLanguage('en');
    }
  });
});

describe('SuggestionsTab display', () => {
  it('starts as a list, and switches both sections to posters without reloading', async () => {
    localStorage.setItem(SUGGESTIONS_SECTION_STORAGE_KEY, 'recent');
    mockResponses(suggestionsPage([movieEntry()]), suggestionsPage([seriesEntry()]));
    renderTab();
    await screen.findByText('Heat');
    expect(screen.getByRole('radio', { name: 'List' })).toBeChecked();
    const calls = vi.mocked(api.getSuggestions).mock.calls.length;

    fireEvent.click(screen.getByRole('radio', { name: 'Album' }));

    expect(screen.getByRole('button', { name: 'Heat (1995), Movie, TMDB score 79%' })).toBeInTheDocument();
    openSection(RANKED);
    expect(screen.getByRole('button', { name: 'MobLand (2025), TV show, TMDB score 86%, Rank 1' })).toHaveClass('is-stacked');
    expect(localStorage.getItem(SUGGESTIONS_DISPLAY_STORAGE_KEY)).toBe('album');
    expect(api.getSuggestions).toHaveBeenCalledTimes(calls);
  });

  it('remembers the album display, where a poster opens the title and can be dismissed', async () => {
    localStorage.setItem(SUGGESTIONS_DISPLAY_STORAGE_KEY, 'album');
    mockResponses(suggestionsPage([]), suggestionsPage([movieEntry()]));
    renderTab();

    const card = await screen.findByRole('button', { name: 'Heat (1995), Movie, TMDB score 79%, Rank 1' });
    fireEvent.click(screen.getByRole('button', { name: 'Not interested: Heat' }));
    await waitFor(() => expect(api.dismissSuggestion).toHaveBeenCalledWith('movie', 949));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    fireEvent.click(card);
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });
});

describe('SuggestionsTab on a phone', () => {
  const originalMatchMedia = window.matchMedia;
  beforeEach(() => {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: true,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })) as unknown as typeof window.matchMedia;
  });
  afterEach(() => {
    window.matchMedia = originalMatchMedia;
  });

  it('flips the view with a single button naming where it leads', async () => {
    mockResponses(suggestionsPage([]), suggestionsPage([movieEntry()]));
    renderTab();
    await screen.findByText('Heat');
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Show as album' }));

    expect(screen.getByRole('button', { name: /^Heat \(1995\)/ })).toBeInTheDocument();
    expect(localStorage.getItem(SUGGESTIONS_DISPLAY_STORAGE_KEY)).toBe('album');
    expect(screen.getByRole('button', { name: 'Show as list' })).toBeInTheDocument();
  });

  it('keeps the other header actions named once reduced to icons', async () => {
    mockResponses(suggestionsPage([]), suggestionsPage([movieEntry()]));
    vi.mocked(api.getDismissedSuggestions).mockResolvedValue(dismissedPage([], 7));
    renderTab();

    expect(await screen.findByRole('button', { name: 'Dismissed titles (7)' })).toHaveTextContent('7');
    expect(screen.getByRole('button', { name: 'Refresh' })).toBeInTheDocument();
  });
});
