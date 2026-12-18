import { describe, expect, it } from 'vitest';
import en from './en/playlist.json';
import fr from './fr/playlist.json';

const keys = (o: object, prefix = ''): string[] =>
  Object.entries(o)
    .flatMap(([k, v]) => (typeof v === 'object' && v !== null ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`]))
    .sort();

describe('playlist locale parity', () => {
  it('en and fr playlist.json expose the same keys', () => {
    expect(keys(fr)).toEqual(keys(en));
  });

  it('provides every drawer.ratings string in both languages', () => {
    for (const locale of [en, fr]) {
      const ratings = locale.drawer.ratings as Record<string, string>;
      for (const key of [
        'tomatometer', 'popcornmeter', 'tmdb', 'accessibleName', 'attribution',
        'tomatometerVotes_one', 'tomatometerVotes_other',
        'popcornmeterVotes_one', 'popcornmeterVotes_other',
        'tmdbVotes_one', 'tmdbVotes_other',
      ]) {
        expect(ratings[key], key).toBeTruthy();
      }
    }
  });
});
