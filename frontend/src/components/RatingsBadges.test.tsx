import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import i18n from '../i18n';
import { RatingsBadges } from './RatingsBadges';
import { ItemRatings } from '../types';
import tomatoFresh from '../assets/icons/tomato-fresh.svg';
import tomatoRotten from '../assets/icons/tomato-rotten.svg';
import popcornFull from '../assets/icons/popcorn-full.svg';
import popcornSpilled from '../assets/icons/popcorn-spilled.svg';
import tmdbLogo from '../assets/icons/tmdb.svg';

// Radix's real Tooltip does heavy floating-ui work on open that takes ~15s in
// jsdom (no layout engine). This lightweight stand-in keeps the behaviour the
// component relies on - the trigger's own element opens the content on focus,
// the content is exposed with role="tooltip" - so the tests exercise our
// wiring and text, not Radix's positioning.
vi.mock('@radix-ui/react-tooltip', async () => {
  const React = await import('react');
  const Ctx = React.createContext<{ open: boolean; setOpen: (v: boolean) => void }>({ open: false, setOpen: () => {} });
  const passthrough = ({ children }: { children?: React.ReactNode }) => React.createElement(React.Fragment, null, children);
  return {
    Provider: passthrough,
    Portal: passthrough,
    Arrow: () => null,
    Root: ({ children }: { children?: React.ReactNode }) => {
      const [open, setOpen] = React.useState(false);
      return React.createElement(Ctx.Provider, { value: { open, setOpen } }, children);
    },
    Trigger: ({ children }: { children: React.ReactElement<Record<string, unknown>> }) => {
      const { setOpen } = React.useContext(Ctx);
      return React.cloneElement(children, { onFocus: () => setOpen(true), onBlur: () => setOpen(false) });
    },
    Content: ({ children, className }: { children?: React.ReactNode; className?: string }) => {
      const { open } = React.useContext(Ctx);
      return open ? React.createElement('div', { role: 'tooltip', className }, children) : null;
    },
  };
});

const RT_URL = 'https://www.rottentomatoes.com/tv/mobland';
const TMDB_URL = 'https://www.themoviedb.org/tv/247718';

const full: ItemRatings = {
  tmdb: { score: 86, votes: 1386 },
  rotten_tomatoes: {
    tomatometer: { score: 84, votes: 68, fresh: true },
    popcornmeter: { score: 76, votes: 1000 },
    url: RT_URL,
  },
  rotten_tomatoes_status: 'ok',
};

function renderBadges(props: Partial<React.ComponentProps<typeof RatingsBadges>> & { ratings: ItemRatings | null }) {
  return render(
    <I18nextProvider i18n={i18n}>
      <RatingsBadges loading={false} tmdbUrl={TMDB_URL} {...props} />
    </I18nextProvider>,
  );
}

const iconSrc = (el: HTMLElement) => el.querySelector('img')?.getAttribute('src') ?? '';

describe('RatingsBadges', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en');
  });
  afterEach(() => cleanup());

  it('shows the three badges with their percentage when all scores are available', () => {
    renderBadges({ ratings: full });

    expect(screen.getByRole('link', { name: 'Tomatometer: 84%' })).toHaveTextContent('84%');
    expect(screen.getByRole('link', { name: 'Popcornmeter: 76%' })).toHaveTextContent('76%');
    expect(screen.getByRole('link', { name: 'TMDB score: 86%' })).toHaveTextContent('86%');
  });

  it('shows the TMDB badge alone, without placeholder, error or attribution', () => {
    const { container } = renderBadges({
      ratings: { tmdb: { score: 86, votes: 10 }, rotten_tomatoes_status: 'not_configured' },
    });

    expect(screen.getByRole('link', { name: 'TMDB score: 86%' })).toBeInTheDocument();
    expect(screen.queryByText(/Tomatometer|Popcornmeter/)).not.toBeInTheDocument();
    expect(screen.queryByText('Data via MDBList')).not.toBeInTheDocument();
    expect(container.querySelectorAll('[data-rating]')).toHaveLength(1);
  });

  it('renders nothing at all when no score is available', () => {
    const { container: a } = renderBadges({ ratings: null });
    expect(a).toBeEmptyDOMElement();
    cleanup();
    const { container: b } = renderBadges({ ratings: { rotten_tomatoes_status: 'unavailable' } });
    expect(b).toBeEmptyDOMElement();
    cleanup();
    const { container: c } = renderBadges({ ratings: { rotten_tomatoes: {} } });
    expect(c).toBeEmptyDOMElement();
  });

  it('reserves its space with a placeholder while loading and shows no badge', () => {
    const { container } = render(
      <I18nextProvider i18n={i18n}>
        <RatingsBadges ratings={null} loading />
      </I18nextProvider>,
    );
    const placeholder = screen.getByTestId('ratings-placeholder');
    expect(placeholder).toHaveClass('ratings-row');
    expect(placeholder).toHaveAttribute('aria-hidden', 'true');
    expect(container.querySelectorAll('[data-rating]')).toHaveLength(0);
  });

  describe('pictograms follow the 60% threshold', () => {
    const rtWith = (tomato: number, popcorn: number): ItemRatings => ({
      rotten_tomatoes: { tomatometer: { score: tomato, fresh: tomato >= 60 }, popcornmeter: { score: popcorn }, url: RT_URL },
    });
    const icons = () => ({
      tomato: iconSrc(screen.getByRole('link', { name: /^Tomatometer/ })),
      popcorn: iconSrc(screen.getByRole('link', { name: /^Popcornmeter/ })),
    });

    it('59 is rotten / spilled, 60 is fresh / full', () => {
      renderBadges({ ratings: rtWith(59, 59) });
      const below = icons();
      cleanup();
      renderBadges({ ratings: rtWith(60, 60) });
      const at = icons();

      expect(below.tomato).toBe(tomatoRotten);
      expect(below.popcorn).toBe(popcornSpilled);
      expect(at.tomato).toBe(tomatoFresh);
      expect(at.popcorn).toBe(popcornFull);
    });

    it('derives the state from the score, not from the server flag', () => {
      renderBadges({ ratings: { rotten_tomatoes: { tomatometer: { score: 45, fresh: true }, url: RT_URL } } });
      expect(iconSrc(screen.getByRole('link', { name: /^Tomatometer/ }))).toBe(tomatoRotten);
    });

    it('uses the TMDB logo for the TMDB badge', () => {
      renderBadges({ ratings: { tmdb: { score: 50 } } });
      expect(iconSrc(screen.getByRole('link', { name: /^TMDB score/ }))).toBe(tmdbLogo);
    });
  });

  it('gives each badge an accessible name with source and percentage (icons are decorative)', () => {
    const { container } = renderBadges({ ratings: full });
    container.querySelectorAll('img').forEach(img => expect(img).toHaveAttribute('alt', ''));
    expect(Array.from(container.querySelectorAll('[data-rating]')).map(l => l.getAttribute('aria-label'))).toEqual([
      'Tomatometer: 84%',
      'Popcornmeter: 76%',
      'TMDB score: 86%',
    ]);
  });

  describe('links', () => {
    it('opens Rotten Tomatoes and TMDB pages in a new tab without opener access', () => {
      renderBadges({ ratings: full });

      for (const [name, href] of [
        ['Tomatometer: 84%', RT_URL],
        ['Popcornmeter: 76%', RT_URL],
        ['TMDB score: 86%', TMDB_URL],
      ] as const) {
        const link = screen.getByRole('link', { name });
        expect(link).toHaveAttribute('href', href);
        expect(link).toHaveAttribute('target', '_blank');
        expect(link.getAttribute('rel')).toContain('noopener');
        expect(link.getAttribute('rel')).toContain('noreferrer');
      }
    });

    it('renders a badge without a known link as non-interactive content', () => {
      renderBadges({
        tmdbUrl: null,
        ratings: { tmdb: { score: 86 }, rotten_tomatoes: { tomatometer: { score: 84, fresh: true } } },
      });

      expect(screen.queryByRole('link', { name: /Tomatometer|TMDB score/ })).not.toBeInTheDocument();
      expect(screen.getByRole('img', { name: 'Tomatometer: 84%' })).toBeInTheDocument();
      expect(screen.getByRole('img', { name: 'TMDB score: 86%' })).toBeInTheDocument();
    });

    it.each([
      'https://evil.example/tv/mobland',
      'http://www.rottentomatoes.com.evil.example/x',
      'javascript:alert(1)',
    ])('refuses a Rotten Tomatoes link that is not on rottentomatoes.com (%s)', url => {
      renderBadges({ ratings: { rotten_tomatoes: { tomatometer: { score: 84, fresh: true }, url } } });
      expect(screen.queryByRole('link', { name: /Tomatometer/ })).not.toBeInTheDocument();
      expect(screen.getByRole('img', { name: 'Tomatometer: 84%' })).toBeInTheDocument();
    });
  });

  describe('MDBList attribution', () => {
    it('is shown, linking to mdblist.com, whenever a Rotten Tomatoes badge is shown', () => {
      renderBadges({ ratings: full });
      const link = screen.getByRole('link', { name: 'Data via MDBList' });
      expect(link).toHaveAttribute('href', 'https://mdblist.com');
      expect(link).toHaveAttribute('target', '_blank');
      expect(link.getAttribute('rel')).toContain('noopener');
    });

    it('is shown with a single Rotten Tomatoes badge', () => {
      renderBadges({ ratings: { rotten_tomatoes: { popcornmeter: { score: 30 } } } });
      expect(screen.getByText('Data via MDBList')).toBeInTheDocument();
    });

    it('is absent when only the TMDB badge is shown', () => {
      renderBadges({ ratings: { tmdb: { score: 86 } } });
      expect(screen.queryByText('Data via MDBList')).not.toBeInTheDocument();
    });
  });

  describe('vote count tooltip', () => {
    it('shows the number of votes on focus', async () => {
      renderBadges({ ratings: full });
      fireEvent.focusIn(screen.getByRole('link', { name: 'Tomatometer: 84%' }));
      const tip = await screen.findByRole('tooltip');
      expect(within(tip).getAllByText('68 critic reviews').length).toBeGreaterThan(0);
      expect(tip).toHaveTextContent('68 critic reviews');
    });

    it('formats large counts and singular forms with the active language', async () => {
      renderBadges({
        ratings: { tmdb: { score: 86, votes: 1 }, rotten_tomatoes: { popcornmeter: { score: 76, votes: 1234567 }, url: RT_URL } },
      });
      fireEvent.focusIn(screen.getByRole('link', { name: 'Popcornmeter: 76%' }));
      expect((await screen.findAllByText('1,234,567+ audience ratings')).length).toBeGreaterThan(0);
    });

    it('has no tooltip, and is not focusable, for a badge whose votes are unknown and has no link', () => {
      renderBadges({ tmdbUrl: null, ratings: { tmdb: { score: 86 } } });
      const badge = screen.getByRole('img', { name: 'TMDB score: 86%' });
      expect(badge).not.toHaveAttribute('tabindex');
    });

    it('makes a link-less badge with votes focusable so the tooltip is reachable by keyboard', async () => {
      renderBadges({ tmdbUrl: null, ratings: { tmdb: { score: 86, votes: 1386 } } });
      const badge = screen.getByRole('img', { name: 'TMDB score: 86%' });
      expect(badge).toHaveAttribute('tabindex', '0');
      fireEvent.focusIn(badge);
      expect((await screen.findAllByText('1,386 votes')).length).toBeGreaterThan(0);
    });
  });

  describe('localization', () => {
    it('renders badge labels, tooltips and attribution in French', async () => {
      await i18n.changeLanguage('fr');
      renderBadges({ ratings: full });

      const tomato = screen.getByRole('link', { name: /^Tomatometer : 84/ });
      expect(screen.getByRole('link', { name: /^Note TMDB : 86/ })).toBeInTheDocument();
      expect(screen.getByText('Données via MDBList')).toBeInTheDocument();

      fireEvent.focusIn(tomato);
      expect((await screen.findAllByText('68 critiques')).length).toBeGreaterThan(0);
    });
  });
});
