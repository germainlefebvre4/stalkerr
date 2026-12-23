import { describe, expect, it } from 'vitest';
import { seerrTitleUrl } from './seerr';

describe('seerrTitleUrl', () => {
  it('leads to the movie or TV show page', () => {
    expect(seerrTitleUrl('https://seerr.example.com', 'movie', 603)).toBe('https://seerr.example.com/movie/603');
    expect(seerrTitleUrl('http://seerr.lan:5055', 'tv', 1399)).toBe('http://seerr.lan:5055/tv/1399');
  });

  it('drops trailing slashes and keeps a sub-path', () => {
    expect(seerrTitleUrl('https://seerr.example.com/', 'movie', 603)).toBe('https://seerr.example.com/movie/603');
    expect(seerrTitleUrl('https://home.example.com/seerr//', 'movie', 603)).toBe('https://home.example.com/seerr/movie/603');
  });

  it('drops the query and the fragment', () => {
    expect(seerrTitleUrl('https://seerr.example.com/?a=1#top', 'movie', 603)).toBe('https://seerr.example.com/movie/603');
  });

  it.each(['', '   ', 'seerr.example.com', 'seerr.lan:5055', 'javascript:alert(1)', 'ftp://seerr.example.com'])(
    'builds nothing from %j',
    address => {
      expect(seerrTitleUrl(address, 'movie', 603)).toBeNull();
    },
  );

  it('builds nothing without a TMDB id', () => {
    expect(seerrTitleUrl('https://seerr.example.com', 'movie', undefined)).toBeNull();
    expect(seerrTitleUrl('https://seerr.example.com', 'movie', 0)).toBeNull();
  });
});
