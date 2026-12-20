import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import i18n from '../i18n';
import { SuggestionCard } from './SuggestionCard';
import { SuggestionEntry } from '../types';
import { movieEntry, seriesEntry } from '../test/suggestionFixtures';

afterEach(cleanup);

function renderCard(entry: SuggestionEntry, onOpen = vi.fn()) {
  render(
    <I18nextProvider i18n={i18n}>
      <SuggestionCard entry={entry} onOpen={onOpen} />
    </I18nextProvider>
  );
  return onOpen;
}

describe('SuggestionCard', () => {
  it('shows a movie with its title, year, type, genres, score percentage and votes', () => {
    renderCard(movieEntry());

    const card = screen.getByRole('button');
    expect(card).toHaveTextContent('Heat');
    expect(card).toHaveTextContent('(1995)');
    expect(card).toHaveTextContent('Movie');
    expect(card).toHaveTextContent('Crime, Drama, Action');
    expect(card).toHaveTextContent('79%');
    expect(card).toHaveTextContent('7,543 votes');
  });

  it('shows a series as a TV show with a singular vote count', () => {
    renderCard(seriesEntry());

    const card = screen.getByRole('button');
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

    const card = screen.getByRole('button');
    expect(card).not.toHaveTextContent('(0)');
    expect(card).not.toHaveTextContent('Crime');
  });

  it('opens on click', () => {
    const entry = movieEntry();
    const onOpen = renderCard(entry);

    fireEvent.click(screen.getByRole('button'));

    expect(onOpen).toHaveBeenCalledWith(entry);
  });

  it.each(['Enter', ' '])('opens on the %j key', key => {
    const entry = movieEntry();
    const onOpen = renderCard(entry);

    const card = screen.getByRole('button');
    expect(card).toHaveAttribute('tabindex', '0');
    fireEvent.keyDown(card, { key });

    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onOpen).toHaveBeenCalledWith(entry);
  });

  it('ignores other keys', () => {
    const onOpen = renderCard(movieEntry());

    fireEvent.keyDown(screen.getByRole('button'), { key: 'a' });

    expect(onOpen).not.toHaveBeenCalled();
  });

  it('renders no image, no inline style and no download control', () => {
    const { container } = render(
      <I18nextProvider i18n={i18n}>
        <SuggestionCard entry={movieEntry()} onOpen={vi.fn()} />
      </I18nextProvider>
    );

    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('[style]')).toBeNull();
    expect(container.querySelectorAll('button')).toHaveLength(0);
    expect(screen.queryByText(/download/i)).toBeNull();
  });
});
