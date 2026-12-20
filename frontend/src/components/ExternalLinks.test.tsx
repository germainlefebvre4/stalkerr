import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import i18n from '../i18n';
import { ExternalLinks } from './ExternalLinks';

// Same lightweight Tooltip stand-in as RatingsBadges.test.tsx (Radix positioning is slow in jsdom).
vi.mock('@radix-ui/react-tooltip', async () => {
  const React = await import('react');
  const passthrough = ({ children }: { children?: React.ReactNode }) => React.createElement(React.Fragment, null, children);
  return { Provider: passthrough, Root: passthrough, Trigger: passthrough, Portal: () => null, Content: () => null, Arrow: () => null };
});

const URLS = {
  imdbUrl: 'https://www.imdb.com/title/tt0816692',
  tvdbUrl: 'https://thetvdb.com/?tab=series&id=1',
};

function renderLinks(props: React.ComponentProps<typeof ExternalLinks>) {
  return render(
    <I18nextProvider i18n={i18n}>
      <ExternalLinks {...props} />
    </I18nextProvider>,
  );
}

afterEach(cleanup);

describe('ExternalLinks', () => {
  it('renders one icon-only link per known target, named by aria-label, opening safely in a new tab', async () => {
    await i18n.changeLanguage('en');
    renderLinks(URLS);
    const links = screen.getAllByRole('link');
    expect(links.map(l => l.getAttribute('aria-label'))).toEqual(['View on IMDb', 'View on TheTVDB']);
    expect(links.map(l => l.getAttribute('href'))).toEqual([URLS.imdbUrl, URLS.tvdbUrl]);
    for (const link of links) {
      expect(link.textContent).toBe('');
      expect(link.getAttribute('target')).toBe('_blank');
      expect(link.getAttribute('rel')).toBe('noopener noreferrer');
      expect(link.querySelector('img')!.getAttribute('alt')).toBe('');
    }
  });

  it('skips unknown targets', async () => {
    await i18n.changeLanguage('en');
    renderLinks({ imdbUrl: null, tvdbUrl: URLS.tvdbUrl });
    expect(screen.getAllByRole('link')).toHaveLength(1);
  });

  it('renders nothing when no target is known', () => {
    const { container } = renderLinks({});
    expect(container.firstChild).toBeNull();
  });

  it('localises the link names', async () => {
    await i18n.changeLanguage('fr');
    renderLinks(URLS);
    expect(screen.getByRole('link', { name: 'Voir sur IMDb' })).toBeTruthy();
    await i18n.changeLanguage('en');
  });
});
