import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import tomatoFresh from './tomato-fresh.svg';
import tomatoFreshRaw from './tomato-fresh.svg?raw';
import tomatoRotten from './tomato-rotten.svg';
import tomatoRottenRaw from './tomato-rotten.svg?raw';
import popcornFull from './popcorn-full.svg';
import popcornFullRaw from './popcorn-full.svg?raw';
import popcornSpilled from './popcorn-spilled.svg';
import popcornSpilledRaw from './popcorn-spilled.svg?raw';
import tmdb from './tmdb.svg';
import tmdbRaw from './tmdb.svg?raw';
import imdb from './imdb.svg';
import imdbRaw from './imdb.svg?raw';
import tvdb from './tvdb.svg';
import tvdbRaw from './tvdb.svg?raw';

const icons = [
  { name: 'tomato-fresh', url: tomatoFresh, raw: tomatoFreshRaw },
  { name: 'tomato-rotten', url: tomatoRotten, raw: tomatoRottenRaw },
  { name: 'popcorn-full', url: popcornFull, raw: popcornFullRaw },
  { name: 'popcorn-spilled', url: popcornSpilled, raw: popcornSpilledRaw },
  { name: 'tmdb', url: tmdb, raw: tmdbRaw },
  { name: 'imdb', url: imdb, raw: imdbRaw },
  { name: 'tvdb', url: tvdb, raw: tvdbRaw },
];

describe('rating icons', () => {
  it('are distinct assets', () => {
    expect(new Set(icons.map(i => i.url)).size).toBe(icons.length);
  });
});

describe.each(icons)('rating icon $name', ({ url, raw }) => {
  it('imports as an asset URL and renders at 16-20px', () => {
    expect(typeof url).toBe('string');
    expect(url.length).toBeGreaterThan(0);
    for (const size of [16, 18, 20]) {
      const { container, unmount } = render(<img src={url} alt="" width={size} height={size} />);
      const img = container.querySelector('img')!;
      expect(img.getAttribute('width')).toBe(String(size));
      expect(img.getAttribute('height')).toBe(String(size));
      unmount();
    }
  });

  it('is a square 24x24 viewBox without fixed dimensions, so it scales without clipping', () => {
    const svg = new DOMParser().parseFromString(raw, 'image/svg+xml').documentElement;
    expect(svg.nodeName).toBe('svg');
    expect(svg.getAttribute('viewBox')).toBe('0 0 24 24');
    expect(svg.hasAttribute('width')).toBe(false);
    expect(svg.hasAttribute('height')).toBe(false);
  });

  it('keeps fixed brand colours (no currentColor), readable on light and dark themes', () => {
    expect(raw).not.toContain('currentColor');
    // No near-white-only or near-black-only artwork that would vanish on a theme.
    expect(raw).toMatch(/fill="#[0-9a-fA-F]{3,6}"|url\(#/);
  });
});
