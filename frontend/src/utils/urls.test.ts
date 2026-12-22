import { describe, expect, it } from 'vitest';
import { maskUrl, redactUrls, sourceName } from './urls';

const url = 'http://user:secret@iptv.example.com:8080/movie/account/password/123.mkv?token=abc';

describe('source URLs', () => {
  it('keeps only the file name', () => {
    expect(sourceName(url)).toBe('123.mkv');
    expect(sourceName('not a url')).toBe('');
  });

  it('keeps the host and file name, and nothing that identifies the account', () => {
    expect(maskUrl(url)).toBe('http://iptv.example.com:8080/…/123.mkv');
    expect(maskUrl('http://')).toBe('…');
  });

  it('masks a URL quoted inside an error message', () => {
    expect(redactUrls(`failed to fetch URL: Get "${url}": context deadline exceeded`))
      .toBe('failed to fetch URL: Get "http://iptv.example.com:8080/…/123.mkv": context deadline exceeded');
    expect(redactUrls('HTTP 429: rate limited')).toBe('HTTP 429: rate limited');
  });
});
