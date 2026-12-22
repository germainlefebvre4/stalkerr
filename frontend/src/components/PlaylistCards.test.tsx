import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import i18n from '../i18n';
import { TitleCard } from './TitleCard';
import { SeriesCard } from './SeriesCard';
import { StatusBadge } from './StatusBadge';
import type { MediaGroupItem } from '../types';

afterEach(cleanup);

const wrap = (node: React.ReactNode) => render(<I18nextProvider i18n={i18n}>{node}</I18nextProvider>);

describe('StatusBadge', () => {
  it('always carries its meaning as text and can show a percentage', () => {
    wrap(<StatusBadge kind="active" label="Downloading" percent={41.6} />);
    expect(screen.getByText(/Downloading/)).toHaveTextContent('Downloading 42 %');
  });
});

describe('TitleCard', () => {
  const model = { key: '1', title: 'Stranger Things', meta: 'S04E09', state: 'failed' };

  it('shows title, meta and a failed badge with text, without a time', () => {
    const { container } = wrap(<TitleCard model={model} onOpen={() => {}} />);
    expect(screen.getByText('Stranger Things')).toBeInTheDocument();
    expect(screen.getByText('S04E09')).toBeInTheDocument();
    expect(screen.getByText('Failed')).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/\d{2}:\d{2}/);
    expect(container.querySelector('img')).toBeNull();
  });

  it('shows the poster and falls back to the ink card when it cannot load', () => {
    const { container } = wrap(<TitleCard model={{ ...model, posterPath: '/p.jpg' }} onOpen={() => {}} />);
    const img = container.querySelector('img')!;
    expect(img).toHaveAttribute('src', 'https://image.tmdb.org/t/p/w342/p.jpg');
    expect(screen.getByRole('button')).toHaveClass('has-poster');
    fireEvent.error(img);
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByRole('button')).not.toHaveClass('has-poster');
  });

  it('carries no badge for a title that was only processed', () => {
    const { container } = wrap(<TitleCard model={{ ...model, state: 'processed' }} onOpen={() => {}} />);
    expect(container.querySelector('.status-badge')).toBeNull();
    expect(screen.getByRole('button')).toHaveAccessibleName('Stranger Things S04E09');
  });

  it('gives every card of one title the same ink', () => {
    const { container } = wrap(
      <>
        <TitleCard model={model} onOpen={() => {}} />
        <TitleCard model={{ ...model, key: '2', meta: 'S04E10' }} onOpen={() => {}} />
      </>
    );
    const inks = Array.from(container.querySelectorAll('.title-card')).map(el => el.getAttribute('data-ink'));
    expect(inks[0]).toBe(inks[1]);
  });

  it('keeps a very long title inside the card and opens on click', () => {
    const onOpen = vi.fn();
    const long = 'A Very Long Title That Keeps Going '.repeat(8).trim();
    wrap(<TitleCard model={{ ...model, title: long }} onOpen={onOpen} />);
    const title = screen.getByText(long);
    expect(title).toHaveClass('title-card-title');
    fireEvent.click(screen.getByRole('button'));
    expect(onOpen).toHaveBeenCalled();
  });
});

describe('SeriesCard', () => {
  const group: MediaGroupItem = {
    type: 'tvshow', tmdb_id: 1, title: 'The Show', season_start: 4, season_end: 4,
    latest_activity: '2026-12-20T09:24:00', item_count: 9, state_counts: { downloaded: 8, failed: 1 },
  };

  it('reads the episode count and season, is stacked, and shows partial completion', () => {
    const { container } = wrap(<SeriesCard group={group} title="The Show" onOpen={() => {}} />);
    expect(screen.getByText('9 ep. · S04')).toBeInTheDocument();
    expect(container.querySelector('.title-card')).toHaveClass('is-stacked');
    const bar = screen.getByRole('progressbar');
    expect(bar).toHaveAttribute('aria-valuenow', '8');
    expect(bar).toHaveAttribute('aria-valuemax', '9');
    expect((bar.firstElementChild as HTMLElement).style.width).toBe('89%');
  });

  it('shows the series poster', () => {
    const { container } = wrap(<SeriesCard group={{ ...group, poster_path: '/s.jpg' }} title="The Show" onOpen={() => {}} />);
    expect(container.querySelector('img')).toHaveAttribute('src', 'https://image.tmdb.org/t/p/w342/s.jpg');
  });

  it('surfaces a single failed episode in the aggregated badge', () => {
    wrap(<SeriesCard group={group} title="The Show" onOpen={() => {}} />);
    expect(screen.getByText('1 error')).toBeInTheDocument();
  });

  it('hides the progress bar and reads Complete once everything is downloaded', () => {
    wrap(<SeriesCard group={{ ...group, state_counts: { downloaded: 9 } }} title="The Show" onOpen={() => {}} />);
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(screen.getByText('Complete')).toBeInTheDocument();
  });

  it('counts the downloaded episodes of a partially downloaded series', () => {
    wrap(<SeriesCard group={{ ...group, state_counts: { downloaded: 3, processed: 6 } }} title="The Show" onOpen={() => {}} />);
    expect(screen.getByText('3/9 downloaded')).toBeInTheDocument();
  });

  it('carries no badge when no episode has been acted on', () => {
    const { container } = wrap(<SeriesCard group={{ ...group, state_counts: { processed: 9 } }} title="The Show" onOpen={() => {}} />);
    expect(container.querySelector('.status-badge')).toBeNull();
    expect(screen.getByRole('button')).toHaveAccessibleName('The Show, series, 9 episodes');
  });

  it('shows a season range across several seasons', () => {
    wrap(<SeriesCard group={{ ...group, season_start: 1, season_end: 3 }} title="The Show" onOpen={() => {}} />);
    expect(screen.getByText('9 ep. · S01–S03')).toBeInTheDocument();
  });
});
