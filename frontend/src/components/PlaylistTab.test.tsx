import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import * as Tabs from '@radix-ui/react-tabs';
import { render, screen, cleanup, fireEvent, within, waitFor } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import i18n from '../i18n';
import { PlaylistTab } from './PlaylistTab';
import type { MediaGroupItem, PlaylistItem } from '../types';
import { api } from '../services/api';
import { useIsMobile } from '../hooks/useMediaQuery';

vi.mock('../services/api', () => ({
  api: { getGroupItems: vi.fn(), getItem: vi.fn() },
}));
vi.mock('../hooks/useMediaQuery', () => ({ useIsMobile: vi.fn(() => false) }));

afterEach(cleanup);

const now = new Date().toISOString();

const episode = (id: number, ep: number, state = 'downloaded'): PlaylistItem => ({
  id, tvg_name: `The Show S04E0${ep} 1080p`, group_title: 'VOD Series', content_type: 'tvshows', state,
  tvshow: { id, tmdb_id: 1, tmdb_title: 'The Show', tmdb_year: 2020, season: 4, episode: ep },
  line_content: '', line_hash: `h${id}`, line_number: id, created_at: now, downloaded_at: null,
});

const series: MediaGroupItem = {
  type: 'tvshow', tmdb_id: 1, title: 'The Show', season_start: 4, season_end: 4, latest_activity: now,
  item_count: 2, state_counts: { downloaded: 1, failed: 1 }, latest_processing_log_id: 7,
};

interface Overrides {
  playlistView?: 'items' | 'grouped';
  playlistDisplay?: 'list' | 'album';
  playlistSort?: string;
  playlistOrder?: string;
  groups?: MediaGroupItem[];
}

function Harness({ overrides = {}, spies }: { overrides?: Overrides; spies: { setPlaylistSortOrder: (c: string, o: 'asc' | 'desc') => void; setPlaylistView: (v: 'items' | 'grouped') => void; setPlaylistDisplay: (d: 'list' | 'album') => void } }) {
  const [view, setView] = useState<'items' | 'grouped'>(overrides.playlistView ?? 'items');
  const [display, setDisplay] = useState<'list' | 'album'>(overrides.playlistDisplay ?? 'album');
  return (
    <I18nextProvider i18n={i18n}>
      <Tabs.Root value="playlist">
        <PlaylistTab
          playlist={[episode(1, 1), episode(2, 2)]} playlistSearch="" setPlaylistSearch={vi.fn()}
          playlistSearchName="" setPlaylistSearchName={vi.fn()} playlistTMDBFilter="all" setPlaylistTMDBFilter={vi.fn()}
          playlistFilter="all" setPlaylistFilter={vi.fn()} playlistStateFilter="all" setPlaylistStateFilter={vi.fn()}
          playlistTotal={2} playlistPage={1} setPlaylistPage={vi.fn()} playlistLimit={10} setPlaylistLimit={vi.fn()}
          playlistSort={overrides.playlistSort ?? 'created_at'} playlistOrder={overrides.playlistOrder ?? 'desc'}
          setPlaylistSort={vi.fn()} setPlaylistSortOrder={spies.setPlaylistSortOrder}
          playlistLoading={false} onOpenOverride={vi.fn()} onResetPipeline={vi.fn()}
          playlistView={view} setPlaylistView={v => { spies.setPlaylistView(v); setView(v); }}
          playlistDisplay={display} setPlaylistDisplay={d => { spies.setPlaylistDisplay(d); setDisplay(d); }}
          groups={overrides.groups ?? [series]} groupsLoading={false} groupsTotal={1} groupsPage={1} setGroupsPage={vi.fn()} groupsLimit={10}
        />
      </Tabs.Root>
    </I18nextProvider>
  );
}

function setup(overrides: Overrides = {}) {
  const spies = { setPlaylistSortOrder: vi.fn(), setPlaylistView: vi.fn(), setPlaylistDisplay: vi.fn() };
  render(<Harness overrides={overrides} spies={spies} />);
  return spies;
}

describe('PlaylistTab controls', () => {
  beforeEach(() => {
    vi.mocked(useIsMobile).mockReturnValue(false);
    vi.mocked(api.getGroupItems).mockResolvedValue({ data: [episode(1, 1), episode(2, 2, 'failed')], total: 2, limit: 100, offset: 0, total_pages: 1 });
  });

  it('maps Titres to the existing view values', () => {
    const spies = setup();
    const titles = screen.getByRole('radiogroup', { name: 'Titles' });
    expect(within(titles).getByRole('radio', { name: 'Loose' })).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(within(titles).getByRole('radio', { name: 'By series' }));
    expect(spies.setPlaylistView).toHaveBeenCalledWith('grouped');
    expect(within(titles).getByRole('radio', { name: 'By series' })).toHaveAttribute('aria-checked', 'true');
  });

  it('shows a stored grouped view as By series', () => {
    setup({ playlistView: 'grouped' });
    const titles = screen.getByRole('radiogroup', { name: 'Titles' });
    expect(within(titles).getByRole('radio', { name: 'By series' })).toHaveAttribute('aria-checked', 'true');
  });

  it('switches Affichage without touching the other controls', () => {
    const spies = setup();
    const display = screen.getByRole('radiogroup', { name: 'Display' });
    expect(within(display).getByRole('radio', { name: 'Album' })).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(within(display).getByRole('radio', { name: 'List' }));
    expect(spies.setPlaylistDisplay).toHaveBeenCalledWith('list');
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(spies.setPlaylistView).not.toHaveBeenCalled();
  });

  it('offers the two sort presets and applies them together', () => {
    const spies = setup();
    const sort = screen.getByLabelText('Sort');
    expect(sort).toBeEnabled();
    expect(sort).toHaveValue('recent');
    fireEvent.change(sort, { target: { value: 'az' } });
    expect(spies.setPlaylistSortOrder).toHaveBeenCalledWith('tvg_name', 'asc');
  });

  it('disables the sort control in By series and explains why', () => {
    setup({ playlistView: 'grouped' });
    const sort = screen.getByLabelText('Sort');
    expect(sort).toBeDisabled();
    expect(sort).toHaveAccessibleDescription('Series are always ordered by latest activity.');
  });

  it('shows no day headers for Title A → Z and restores them for Latest processed', () => {
    setup({ playlistSort: 'tvg_name', playlistOrder: 'asc' });
    expect(screen.queryByText('Today')).not.toBeInTheDocument();
    cleanup();
    setup();
    expect(screen.getByText('Today')).toBeInTheDocument();
  });

  it('keeps the M3U group out of the cards but searchable in More filters', () => {
    setup();
    expect(document.body.textContent).not.toContain('VOD Series');
    fireEvent.click(screen.getByRole('button', { name: /More filters/ }));
    expect(screen.getByLabelText('Group / Category')).toBeInTheDocument();
  });

  it('on phones keeps the view switches on the page and every filter in the sheet', () => {
    vi.mocked(useIsMobile).mockReturnValue(true);
    setup();
    expect(screen.getByRole('radiogroup', { name: 'Display' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Sort')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    const sheet = screen.getByRole('dialog', { name: 'Filters' });
    for (const name of ['Type', 'State', 'TMDB Enrichment']) {
      expect(within(sheet).getByRole('group', { name })).toBeInTheDocument();
    }
    expect(within(sheet).getByLabelText('Group / Category')).toBeInTheDocument();
    expect(within(sheet).getByLabelText('Sort')).toBeInTheDocument();
    expect(within(sheet).queryByRole('button', { name: /More filters/ })).not.toBeInTheDocument();
  });
});

describe('PlaylistTab title panel', () => {
  beforeEach(() => {
    vi.mocked(useIsMobile).mockReturnValue(false);
    vi.mocked(api.getGroupItems).mockResolvedValue({ data: [episode(1, 1), episode(2, 2, 'failed')], total: 2, limit: 100, offset: 0, total_pages: 1 });
  });

  async function openPanel() {
    setup({ playlistView: 'grouped' });
    const card = screen.getByRole('button', { name: /The Show, series/ });
    card.focus();
    fireEvent.click(card);
    return { card, dialog: await screen.findByRole('dialog') };
  }

  it('opens a panel listing the latest-run episodes with their states', async () => {
    const { dialog } = await openPanel();
    expect(within(dialog).getByText('1 of 2 downloaded')).toBeInTheDocument();
    await waitFor(() => expect(within(dialog).getAllByRole('button', { name: /S04E0/ })).toHaveLength(2));
    expect(within(dialog).getByText('Failed')).toBeInTheDocument();
    expect(api.getGroupItems).toHaveBeenCalledWith(expect.objectContaining({ latest_processing_log_id: 7 }), 1, 100);
  });

  it('opens an episode inside the panel, one at a time', async () => {
    const { dialog } = await openPanel();
    const first = await within(dialog).findByRole('button', { name: /S04E01/ });
    const second = within(dialog).getByRole('button', { name: /S04E02/ });
    expect(first).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(first);
    expect(first).toHaveAttribute('aria-expanded', 'true');
    expect(within(dialog).getAllByText('Pipeline State')).toHaveLength(1);

    fireEvent.click(second);
    expect(first).toHaveAttribute('aria-expanded', 'false');
    expect(second).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
  });

  it('shows a movie in the same panel, with its lone file already open', async () => {
    vi.mocked(api.getGroupItems).mockResolvedValue({ data: [episode(1, 1)], total: 1, limit: 100, offset: 0, total_pages: 1 });
    setup({ playlistView: 'grouped', groups: [{ type: 'movie', movie_id: 3, title: 'A Movie', latest_activity: '2026-12-20T09:24:00', item_count: 1 }] });
    fireEvent.click(screen.getByRole('button', { name: /A Movie/ }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Movie details')).toBeInTheDocument();
    expect(await within(dialog).findByText('File of the latest run')).toBeInTheDocument();
    expect(within(dialog).getByText('Pipeline State')).toBeInTheDocument();
    expect(within(dialog).queryByRole('list')).not.toBeInTheDocument();
  });

  it('closes on Escape and gives focus back to the card', async () => {
    const { card } = await openPanel();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(card).toHaveFocus());
  });
});
