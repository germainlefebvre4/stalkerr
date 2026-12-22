import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import i18n from '../i18n';
import { PlaylistItemsTable } from './PlaylistItemsTable';
import type { PlaylistItem } from '../types';
import { useIsMobile } from '../hooks/useMediaQuery';

vi.mock('../hooks/useMediaQuery', () => ({ useIsMobile: vi.fn(() => false) }));

afterEach(cleanup);
beforeEach(() => vi.mocked(useIsMobile).mockReturnValue(false));

function at(daysAgo: number, hour: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
}

function item(id: number, name: string, createdAt: string, extra: Partial<PlaylistItem> = {}): PlaylistItem {
  return {
    id, tvg_name: name, group_title: 'VOD Movies', content_type: 'movies', state: 'downloaded',
    line_content: '', line_hash: `h${id}`, line_number: id, created_at: createdAt, downloaded_at: null, ...extra,
  };
}

const items = [
  item(1, 'Alpha', at(0, 14)), item(2, 'Bravo', at(0, 9)),
  item(3, 'Charlie', at(1, 20)), item(4, 'Delta', at(6, 11)),
];

function renderTable(props: Partial<React.ComponentProps<typeof PlaylistItemsTable>> = {}) {
  return render(
    <I18nextProvider i18n={i18n}>
      <PlaylistItemsTable items={items} loading={false} onOpenOverride={vi.fn()} onResetPipeline={vi.fn()} {...props} />
    </I18nextProvider>
  );
}

describe.each([['list'], ['album']] as const)('PlaylistItemsTable (%s)', display => {
  it('shows Today / Yesterday / date headers with a count', () => {
    renderTable({ display });
    expect(screen.getByText('Today')).toBeInTheDocument();
    expect(screen.getAllByText('2 titles').length).toBe(1);
    expect(screen.getByText('Yesterday')).toBeInTheDocument();
    expect(screen.getAllByText('1 title').length).toBe(2);
  });

  it('shows no day header when sorted by title', () => {
    renderTable({ display, sort: 'tvg_name', order: 'asc' });
    expect(screen.queryByText('Today')).not.toBeInTheDocument();
    expect(screen.queryByText('Yesterday')).not.toBeInTheDocument();
  });

  it('never prints the M3U group title', () => {
    const { container } = renderTable({ display });
    expect(container.textContent).not.toContain('VOD Movies');
  });
});

describe('PlaylistItemsTable album', () => {
  it('opens the clicked title', () => {
    const onRowClick = vi.fn();
    renderTable({ display: 'album', onRowClick });
    fireEvent.click(screen.getByRole('button', { name: /Bravo/ }));
    expect(onRowClick).toHaveBeenCalledWith(items[1]);
  });

  it('wraps cards in one grid per day', () => {
    const { container } = renderTable({ display: 'album' });
    expect(container.querySelectorAll('.album-grid').length).toBe(3);
    expect(container.querySelectorAll('.title-card').length).toBe(4);
  });
});

describe('PlaylistItemsTable mobile list', () => {
  it('keeps the stacked cards, with day headers and no group title', () => {
    vi.mocked(useIsMobile).mockReturnValue(true);
    const { container } = renderTable({ display: 'list' });
    expect(container.querySelectorAll('.mobile-list-card').length).toBe(4);
    expect(screen.getByText('Today')).toBeInTheDocument();
    expect(container.textContent).not.toContain('VOD Movies');
  });
});

describe('PlaylistItemsTable priority columns', () => {
  const downloaded = [item(1, 'Alpha', at(0, 14), { downloaded_at: at(0, 15) }), item(2, 'Bravo', at(0, 9))];

  it('repeats the TMDB line under the name and the download date under the state', () => {
    const { container } = renderTable({ items: downloaded, priorityColumns: true, showDateGroups: false });
    expect(container.querySelector('.table-frame--priority')).not.toBeNull();
    expect(container.querySelectorAll('.row-sub').length).toBe(2);
    // Only a downloaded item gets a date line.
    expect(container.querySelectorAll('.row-downloaded').length).toBe(1);
    expect(container.querySelector('.row-downloaded')!.textContent).toMatch(/^Downloaded on \S+/);
  });

  it('adds neither line by default', () => {
    const { container } = renderTable({ items: downloaded, showDateGroups: false });
    expect(container.querySelector('.table-frame--priority, .row-sub, .row-downloaded')).toBeNull();
  });
});
