import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import i18n from '../i18n';
import { SuggestionCard } from './SuggestionCard';
import { SuggestionEntry } from '../types';
import { movieEntry, seriesEntry } from '../test/suggestionFixtures';

afterEach(cleanup);

type CardHandler = (entry: SuggestionEntry) => void;

function renderCard(entry: SuggestionEntry, props: { dismissing?: boolean; rank?: number } = {}) {
  const onOpen = vi.fn<CardHandler>();
  const onDismiss = vi.fn<CardHandler>();
  const view = render(
    <I18nextProvider i18n={i18n}>
      <SuggestionCard entry={entry} onOpen={onOpen} onDismiss={onDismiss} dismissing={props.dismissing} rank={props.rank} />
    </I18nextProvider>
  );
  return { onOpen, onDismiss, ...view };
}

/** The activatable area: the only element with an explicit role="button". */
function activateArea(): HTMLElement {
  const el = document.querySelector<HTMLElement>('[role="button"]');
  if (!el) throw new Error('no activatable area');
  return el;
}

describe('SuggestionCard', () => {
  it('shows a movie with its title, year, type, genres, score percentage and votes', () => {
    renderCard(movieEntry());

    const card = activateArea();
    expect(card).toHaveTextContent('Heat');
    expect(card).toHaveTextContent('(1995)');
    expect(card).toHaveTextContent('Movie');
    expect(card).toHaveTextContent('Crime, Drama, Action');
    expect(card).toHaveTextContent('79%');
    expect(card).toHaveTextContent('7,543 votes');
  });

  it('shows a series as a TV show with a singular vote count', () => {
    renderCard(seriesEntry());

    const card = activateArea();
    expect(card).toHaveTextContent('MobLand');
    expect(card).toHaveTextContent('TV show');
    expect(card).toHaveTextContent('86%');
    expect(card).toHaveTextContent('1 vote');
    expect(card).not.toHaveTextContent('1 votes');
  });

  it('omits genres and the year when unknown', () => {
    const entry = movieEntry();
    entry.item.movie = { id: 10, tmdb_id: 949, tmdb_title: 'Heat', tmdb_year: 0 };
    renderCard(entry);

    const card = activateArea();
    expect(card).not.toHaveTextContent('(0)');
    expect(card).not.toHaveTextContent('Crime');
  });

  it('opens on click', () => {
    const entry = movieEntry();
    const { onOpen, onDismiss } = renderCard(entry);

    fireEvent.click(activateArea());

    expect(onOpen).toHaveBeenCalledWith(entry);
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it.each(['Enter', ' '])('opens on the %j key', key => {
    const entry = movieEntry();
    const { onOpen, onDismiss } = renderCard(entry);

    const card = activateArea();
    expect(card).toHaveAttribute('tabindex', '0');
    fireEvent.keyDown(card, { key });

    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onOpen).toHaveBeenCalledWith(entry);
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it('ignores other keys', () => {
    const { onOpen } = renderCard(movieEntry());

    fireEvent.keyDown(activateArea(), { key: 'a' });

    expect(onOpen).not.toHaveBeenCalled();
  });

  it('renders no inline style and no download control', () => {
    const { container } = renderCard(movieEntry());

    expect(container.querySelector('[style]')).toBeNull();
    expect(screen.queryByText(/download/i)).toBeNull();
  });
});

describe('SuggestionCard poster', () => {
  const withPoster = () => {
    const entry = movieEntry();
    entry.item.movie!.poster_path = '/poster.jpg';
    return entry;
  };
  const poster = () => document.querySelector<HTMLImageElement>('.suggestion-card-slab img');

  it('shows the TMDB poster of the title, without sending a referrer', () => {
    renderCard(withPoster());

    expect(poster()).toHaveAttribute('src', 'https://image.tmdb.org/t/p/w342/poster.jpg');
    expect(poster()).toHaveAttribute('referrerpolicy', 'no-referrer');
    expect(poster()).toHaveAttribute('loading', 'lazy');
  });

  it('keeps the rank over the poster', () => {
    renderCard(withPoster(), { rank: 3 });

    expect(poster()).not.toBeNull();
    expect(document.querySelector('.suggestion-card-rank')).toHaveTextContent('3');
  });

  it('falls back to the ink slab without a poster, or when it fails to load', () => {
    renderCard(withPoster());

    fireEvent.error(poster()!);

    expect(poster()).toBeNull();
    expect(document.querySelector('.suggestion-card-slab svg')).not.toBeNull();
  });
});

describe('SuggestionCard rank', () => {
  it('shows the rank in the slab, and a named rank for assistive technology', () => {
    renderCard(movieEntry(), { rank: 3 });

    expect(screen.getByText('Rank 3')).toBeInTheDocument();
    expect(document.querySelector('.suggestion-card-slab')).toHaveTextContent('3');
  });

  it('shows a media type icon instead of a rank when the order is not a ranking', () => {
    renderCard(movieEntry());

    expect(screen.queryByText(/^Rank/)).toBeNull();
    expect(document.querySelector('.suggestion-card-slab svg')).not.toBeNull();
  });
});

describe('SuggestionCard "Not interested"', () => {
  it('offers a button that names the title and dismisses it without opening the details', () => {
    const entry = movieEntry();
    const { onOpen, onDismiss } = renderCard(entry);

    fireEvent.click(screen.getByRole('button', { name: 'Not interested: Heat' }));

    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(onDismiss).toHaveBeenCalledWith(entry);
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('names the icon button "Not interested" for assistive technology', () => {
    renderCard(movieEntry());

    expect(screen.getByRole('button', { name: 'Not interested: Heat' })).toHaveTextContent('Not interested');
  });

  it('is a sibling of the activatable area, never inside it', () => {
    const { container } = renderCard(movieEntry());

    const area = activateArea();
    const dismiss = screen.getByRole('button', { name: /Not interested/ });
    expect(area.querySelector('button')).toBeNull();
    expect(area.contains(dismiss)).toBe(false);
    expect(container.querySelector('.suggestion-card')).toContainElement(dismiss);
    expect(container.querySelector('.suggestion-card')).toContainElement(area);
  });

  it('is a native button, reachable by keyboard', () => {
    renderCard(movieEntry());

    const dismiss = screen.getByRole('button', { name: /Not interested/ });
    expect(dismiss.tagName).toBe('BUTTON');
    expect(dismiss).toHaveAttribute('type', 'button');
    expect(dismiss).not.toHaveAttribute('tabindex', '-1');
  });

  it.each(['Enter', ' '])('does not open the details when %j is pressed on the dismiss button', key => {
    const { onOpen } = renderCard(movieEntry());

    fireEvent.keyDown(screen.getByRole('button', { name: /Not interested/ }), { key });

    expect(onOpen).not.toHaveBeenCalled();
  });

  it('is inert while the dismissal is being sent', () => {
    const { onDismiss } = renderCard(movieEntry(), { dismissing: true });

    const dismiss = screen.getByRole('button', { name: /Not interested/ });
    expect(dismiss).toBeDisabled();
    fireEvent.click(dismiss);

    expect(onDismiss).not.toHaveBeenCalled();
  });

  it('names a series by its title', () => {
    renderCard(seriesEntry());

    expect(screen.getByRole('button', { name: 'Not interested: MobLand' })).toBeInTheDocument();
  });
});
