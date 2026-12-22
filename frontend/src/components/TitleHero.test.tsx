import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import i18n from '../i18n';
import { TitleHero } from './TitleHero';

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
