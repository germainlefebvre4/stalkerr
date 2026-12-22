import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import i18n from '../i18n';
import { PlaylistGroupedView } from './PlaylistGroupedView';
import { MediaGroupItem, PlaylistItem } from '../types';
import { api } from '../services/api';
import { useIsMobile } from '../hooks/useMediaQuery';

vi.mock('../services/api', () => ({
  api: {
    getGroupItems: vi.fn(),
  },
}));

vi.mock('../hooks/useMediaQuery', () => ({
  useIsMobile: vi.fn(() => false),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const group: MediaGroupItem = {
  type: 'movie',
  movie_id: 1,
  title: 'Test Movie',
  year: 2020,
  latest_activity: '2026-01-01T00:00:00Z',
};

const item: PlaylistItem = {
  id: 42,
  tvg_name: 'Test Movie Item',
  group_title: 'Movies',
  content_type: 'movies',
  state: 'pending',
  line_content: 'raw-line',
  line_hash: 'hash-1',
  line_number: 1,
  created_at: '2026-01-01T00:00:00Z',
  downloaded_at: null,
};

function renderView() {
  const onOpenOverride = vi.fn();
  const onResetPipeline = vi.fn();
  const onRowClick = vi.fn();
  const setGroupsPage = vi.fn();
  render(
    <I18nextProvider i18n={i18n}>
      <PlaylistGroupedView
        groups={[group]}
        groupsLoading={false}
        groupsTotal={1}
        groupsPage={1}
        setGroupsPage={setGroupsPage}
        groupsLimit={10}
        onOpenOverride={onOpenOverride}
        onResetPipeline={onResetPipeline}
        onRowClick={onRowClick}
      />
    </I18nextProvider>
  );
  return { onOpenOverride, onResetPipeline, onRowClick };
}

async function expandGroup() {
  fireEvent.click(screen.getByText('Test Movie'));
  await screen.findByText('Test Movie Item');
}

describe('PlaylistGroupedView', () => {
  beforeEach(() => {
    vi.mocked(useIsMobile).mockReturnValue(false);
    vi.mocked(api.getGroupItems).mockResolvedValue({ data: [item], total: 1, limit: 10, offset: 0, total_pages: 1 });
  });

  it('expands a group on click and collapses it again on a second click', async () => {
    renderView();

    fireEvent.click(screen.getByText('Test Movie'));
    await screen.findByText('Test Movie Item');

    fireEvent.click(screen.getByText('Test Movie'));

    expect(screen.queryByText('Test Movie Item')).not.toBeInTheDocument();
  });

  it('calls onRowClick with the clicked item and keeps the group expanded', async () => {
    const { onRowClick } = renderView();
    await expandGroup();

    fireEvent.click(screen.getByText('Test Movie Item'));

    expect(onRowClick).toHaveBeenCalledWith(item);
    expect(screen.getByText('Test Movie Item')).toBeInTheDocument();
  });

  it('does not open the sidepanel when the Associate/Correct action button is clicked', async () => {
    const { onOpenOverride, onRowClick } = renderView();
    await expandGroup();

    fireEvent.click(screen.getByText('Associate'));

    expect(onOpenOverride).toHaveBeenCalledWith(item);
    expect(onRowClick).not.toHaveBeenCalled();
  });

  it('does not open the sidepanel when the Reset action button is clicked', async () => {
    const { onResetPipeline, onRowClick } = renderView();
    await expandGroup();

    fireEvent.click(screen.getByText('Reset'));

    expect(onResetPipeline).toHaveBeenCalledWith(item.id, item.content_type);
    expect(onRowClick).not.toHaveBeenCalled();
  });
});

describe('PlaylistGroupedView rows on a phone', () => {
  beforeEach(() => {
    vi.mocked(useIsMobile).mockReturnValue(true);
    vi.mocked(api.getGroupItems).mockResolvedValue({ data: [item], total: 1, limit: 25, offset: 0, total_pages: 1 });
  });

  it('lists episodes as buttons inside the open title block, not as sibling cards', async () => {
    const { onRowClick } = renderView();
    await expandGroup();

    const episode = screen.getByRole('button', { name: /Test Movie Item/ });
    expect(episode.closest('.mobile-list-group.is-open')).toHaveTextContent('Test Movie');
    expect(document.querySelectorAll('.mobile-list-card')).toHaveLength(1);

    fireEvent.click(episode);
    expect(onRowClick).toHaveBeenCalledWith(item);
  });
});

describe('PlaylistGroupedView rows (Liste)', () => {
  beforeEach(() => {
    vi.mocked(useIsMobile).mockReturnValue(false);
    vi.mocked(api.getGroupItems).mockResolvedValue({ data: [item], total: 1, limit: 25, offset: 0, total_pages: 1 });
  });

  it('exposes the expanded state and toggles with Enter, keeping focus on the row', async () => {
    renderView();
    const row = screen.getByRole('row', { name: /Show episodes of Test Movie/ });
    expect(row).toHaveAttribute('aria-expanded', 'false');

    row.focus();
    fireEvent.keyDown(row, { key: 'Enter' });
    await screen.findByText('Test Movie Item');
    expect(row).toHaveAttribute('aria-expanded', 'true');
    expect(row).toHaveFocus();

    fireEvent.keyDown(row, { key: 'Enter' });
    expect(row).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Test Movie Item')).not.toBeInTheDocument();
  });

  it('shows the day header with its count above the entries', () => {
    renderView();
    expect(screen.getByText('1 title')).toBeInTheDocument();
  });
});

describe('PlaylistGroupedView album', () => {
  const show: MediaGroupItem = {
    type: 'tvshow', tmdb_id: 9, title: 'The Show', season_start: 4, season_end: 4,
    latest_activity: new Date().toISOString(), item_count: 9, state_counts: { downloaded: 8, failed: 1 },
  };
  const movie: MediaGroupItem = {
    type: 'movie', movie_id: 3, title: 'A Movie', year: 1999, latest_activity: new Date().toISOString(),
    item_count: 1, state_counts: { downloaded: 1 },
  };

  function renderAlbum(onOpenTitle = vi.fn()) {
    render(
      <I18nextProvider i18n={i18n}>
        <PlaylistGroupedView
          groups={[show, movie]} groupsLoading={false} groupsTotal={2} groupsPage={1} setGroupsPage={vi.fn()} groupsLimit={10}
          display="album" onOpenOverride={vi.fn()} onResetPipeline={vi.fn()} onRowClick={vi.fn()} onOpenTitle={onOpenTitle}
        />
      </I18nextProvider>
    );
    return { onOpenTitle };
  }

  it('draws a series as one stacked card and a movie as a plain card under one day header', () => {
    renderAlbum();
    expect(screen.getByText('Today')).toBeInTheDocument();
    expect(screen.getByText('2 titles')).toBeInTheDocument();
    expect(screen.getByText('9 ep. · S04')).toBeInTheDocument();
    expect(screen.getByText('1 error')).toBeInTheDocument();
    expect(document.querySelectorAll('.title-card.is-stacked')).toHaveLength(1);
    expect(document.querySelectorAll('.title-card')).toHaveLength(2);
  });

  it('opens the title panel from a series card and from a movie card', async () => {
    const { onOpenTitle } = renderAlbum();

    fireEvent.click(screen.getByRole('button', { name: /The Show, series/ }));
    expect(onOpenTitle).toHaveBeenCalledWith(show, 'The Show', expect.anything());

    fireEvent.click(screen.getByRole('button', { name: /A Movie/ }));
    expect(onOpenTitle).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'movie' }), 'A Movie', expect.anything());
  });
});
