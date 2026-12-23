import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import i18n from '../i18n';
import { TitleHero } from './TitleHero';
import { api } from '../services/api';
import { forgetSeerrUrl } from '../hooks/useSeerrUrl';
import { HeroWork } from '../types';

vi.mock('../services/api', () => ({
  api: { getSettings: vi.fn(), getTitleRatings: vi.fn(() => Promise.resolve(null)) },
}));

afterEach(cleanup);

const FALLBACK = '/api/v1/posters/series/555';

function renderHero(posterPath?: string) {
  return render(
    <I18nextProvider i18n={i18n}>
      <TitleHero title="Held" posterPath={posterPath} posterFallbackUrl={FALLBACK}>2010</TitleHero>
    </I18nextProvider>,
  );
}

describe('TitleHero fallback URL', () => {
  it('uses the poster path over the fallback', () => {
    const { container } = renderHero('/held.jpg');
    expect(container.querySelector('.title-panel-poster')?.getAttribute('src')).toBe('https://image.tmdb.org/t/p/w342/held.jpg');
  });

  it('shows the fallback without a poster path, then the ink when it fails', () => {
    const { container } = renderHero();
    expect(container.querySelector('.title-panel-poster')?.getAttribute('src')).toBe(FALLBACK);
    fireEvent.error(container.querySelector('.title-panel-poster')!);
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Held' })).toBeTruthy();
    expect(container.querySelector('.title-panel-hero')?.classList.contains('has-poster')).toBe(false);
  });
});

const movie = { content_type: 'movies', movie: { tmdb_id: 603 } } as HeroWork;
const show = { content_type: 'tvshows', tvshow: { tmdb_id: 1399 } } as HeroWork;

describe('TitleHero Seerr action', () => {
  const setAddress = (value: string) =>
    vi.mocked(api.getSettings).mockResolvedValue({
      settings: [{ key: 'seerr.external_url', value, sensitive: false, origin: 'config', restart_required: false }],
    });

  beforeEach(async () => {
    forgetSeerrUrl();
    vi.mocked(api.getSettings).mockReset();
    setAddress('https://seerr.example.com');
    await i18n.changeLanguage('en');
  });

  const renderWork = (item?: HeroWork) =>
    render(
      <I18nextProvider i18n={i18n}>
        <TitleHero title="Held" posterPath={undefined} item={item}>2010</TitleHero>
      </I18nextProvider>,
    );

  const action = () => screen.queryByRole('link', { name: /Seerr/ });

  it.each([
    ['a movie', movie, 'https://seerr.example.com/movie/603'],
    ['a TV show', show, 'https://seerr.example.com/tv/1399'],
  ])('leads to the Seerr page of %s, outside the dashboard', async (_, item, href) => {
    renderWork(item);

    const link = await screen.findByRole('link', { name: 'Open in Seerr' });
    expect(link.getAttribute('href')).toBe(href);
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('reads in French', async () => {
    await i18n.changeLanguage('fr');
    renderWork(movie);

    expect(await screen.findByRole('link', { name: 'Ouvrir dans Seerr' })).toBeTruthy();
    await i18n.changeLanguage('en');
  });

  it('offers nothing without an address', async () => {
    setAddress('');
    renderWork(movie);

    await act(async () => {});
    expect(api.getSettings).toHaveBeenCalled();
    expect(action()).toBeNull();
  });

  it('asks nothing and offers nothing for an unmatched title', async () => {
    renderWork({ content_type: 'movies' } as HeroWork);

    await act(async () => {});
    expect(api.getSettings).not.toHaveBeenCalled();
    expect(action()).toBeNull();
  });
});
