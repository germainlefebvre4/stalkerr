import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { PosterSlab } from './PosterSlab';

afterEach(cleanup);

const FALLBACK = '/api/v1/posters/series/555';

describe('PosterSlab fallback URL', () => {
  it('uses the poster path over the fallback', () => {
    const { container } = render(<PosterSlab title="Held" posterPath="/held.jpg" posterFallbackUrl={FALLBACK} />);
    expect(container.querySelector('img')?.getAttribute('src')).toBe('https://image.tmdb.org/t/p/w342/held.jpg');
  });

  it('asks the fallback, lazily, without a poster path', () => {
    const { container } = render(<PosterSlab title="Held" posterFallbackUrl={FALLBACK} />);
    const img = container.querySelector('img');
    expect(img?.getAttribute('src')).toBe(FALLBACK);
    expect(img?.getAttribute('loading')).toBe('lazy');
  });

  it('shows the ink when the fallback fails', () => {
    const { container } = render(<PosterSlab title="Held" posterFallbackUrl={FALLBACK} />);
    fireEvent.error(container.querySelector('img')!);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('.arr-poster')?.getAttribute('data-ink')).not.toBeNull();
  });

  it('shows the ink, not the fallback, when a stored poster fails', () => {
    const { container } = render(<PosterSlab title="Held" posterPath="/gone.jpg" posterFallbackUrl={FALLBACK} />);
    fireEvent.error(container.querySelector('img')!);
    expect(container.querySelector('img')).toBeNull();
  });
});
