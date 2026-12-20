import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import * as Tabs from '@radix-ui/react-tabs';
import i18n from '../i18n';
import { SuggestionsTab } from './SuggestionsTab';
import { api } from '../services/api';
import { SUGGESTIONS_TYPE_STORAGE_KEY } from '../hooks/useSuggestions';
import { SuggestionEntry } from '../types';
import { movieEntry, seriesEntry, suggestionsPage } from '../test/suggestionFixtures';

vi.mock('../services/api', () => ({
  api: {
    getSuggestions: vi.fn(),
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

beforeEach(() => {
  localStorage.clear();
  vi.mocked(api.getSuggestions).mockReset();
  vi.mocked(api.getItemRatings).mockResolvedValue({});
});
afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('SuggestionsTab zone and list', () => {
  it('shows the Recently processed zone above the ranked list', async () => {
    mockResponses(
      suggestionsPage([entryWithId(1, 'Fresh Movie')]),
      suggestionsPage([entryWithId(2, 'Classic Movie')])
    );
    renderTab();

    const zone = await screen.findByRole('region', { name: 'Recently processed' });
    const list = await screen.findByRole('region', { name: 'Best rated' });
    expect(within(zone).getByText('Fresh Movie')).toBeInTheDocument();
    expect(within(list).getByText('Classic Movie')).toBeInTheDocument();
    expect(zone.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('hides the zone when there is no recent title, the list being the first content', async () => {
    mockResponses(suggestionsPage([]), suggestionsPage([entryWithId(2, 'Classic Movie')]));
    renderTab();

    await screen.findByText('Classic Movie');
    expect(screen.queryByRole('region', { name: 'Recently processed' })).not.toBeInTheDocument();
    expect(screen.queryByText('Recently processed')).not.toBeInTheDocument();
  });

  it('lists a title in both the zone and the list when it qualifies for both', async () => {
    const both = entryWithId(1, 'Both Places');
    mockResponses(suggestionsPage([both]), suggestionsPage([both]));
    renderTab();

    await waitFor(() => expect(screen.getAllByText('Both Places')).toHaveLength(2));
  });

  it('requests no poster image', async () => {
    mockResponses(suggestionsPage([entryWithId(1, 'A')]), suggestionsPage([entryWithId(2, 'B')]));
    const { container } = renderTab();

    await screen.findByText('B');
    expect(container.querySelector('img')).toBeNull();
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
    expect(calls).toContainEqual({ type: 'tv', recent: false, limit: 20, offset: 0 });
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
    expect(screen.getByText('Fresh Movie')).toBeInTheDocument();
    const calls = vi.mocked(api.getSuggestions).mock.calls.map(c => c[0]);
    expect(calls).toEqual([{ type: 'all', recent: false, limit: 20, offset: 20 }]);
  });
});

describe('SuggestionsTab score coverage hint', () => {
  it('states how many titles are scored out of how many are eligible', async () => {
    mockResponses(
      suggestionsPage([]),
      suggestionsPage([entryWithId(2, 'Classic Movie')], { scored: 12000, eligible: 16000 })
    );
    renderTab();

    expect(await screen.findByText(/12,000 of 16,000 titles are scored/)).toBeInTheDocument();
  });

  it('is not shown once every eligible title is scored', async () => {
    mockResponses(suggestionsPage([]), suggestionsPage([entryWithId(2, 'Classic Movie')], { scored: 5, eligible: 5 }));
    renderTab();

    await screen.findByText('Classic Movie');
    expect(screen.queryByText(/titles are scored/)).not.toBeInTheDocument();
  });

  it('disappears when a reload reports full coverage', async () => {
    mockResponses(suggestionsPage([]), suggestionsPage([entryWithId(2, 'Classic Movie')], { scored: 4, eligible: 5 }));
    renderTab();
    await screen.findByText(/4 of 5 titles are scored/);

    mockResponses(suggestionsPage([]), suggestionsPage([entryWithId(2, 'Classic Movie')], { scored: 5, eligible: 5 }));
    fireEvent.click(screen.getByRole('button', { name: /Refresh/ }));

    await waitFor(() => expect(screen.queryByText(/titles are scored/)).not.toBeInTheDocument());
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

    fireEvent.click(await screen.findByRole('button', { name: /Classic Movie/ }));

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toBeInTheDocument();
    expect(vi.mocked(api.getItemRatings)).toHaveBeenCalledWith(2, expect.anything());
  });

  it('reloads both lists when the drawer closes, so an owned title disappears', async () => {
    mockResponses(suggestionsPage([]), suggestionsPage([entryWithId(2, 'Classic Movie'), entryWithId(3, 'Other Movie')]));
    renderTab();
    fireEvent.click(await screen.findByRole('button', { name: /Classic Movie/ }));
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
