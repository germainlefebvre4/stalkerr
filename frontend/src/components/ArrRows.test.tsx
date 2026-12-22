import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import i18n from '../i18n';
import type { SonarrSeriesListItem } from '../types';
import { SeriesRow } from './ArrRows';

afterEach(cleanup);

const series: SonarrSeriesListItem = {
  sonarr_id: 1, tvdb_id: 555, title: 'Unheld Series', year: 2010, monitored: true, file_state: 'none',
  episode_file_count: 0, episode_count: 1, matched_count: 0, monitored_count: 1, occurrence_count: 0,
};

const row = (item: SonarrSeriesListItem) => (
  <I18nextProvider i18n={i18n}>
    <ul><SeriesRow item={item} onOpen={() => {}} /></ul>
  </I18nextProvider>
);

describe('SeriesRow failed poster', () => {
  it('stays on its ink until the list is loaded again', () => {
    const { container, rerender } = render(row(series));
    fireEvent.error(container.querySelector('img')!);

    rerender(row(series));
    expect(container.querySelector('img')).toBeNull();

    // A reload gives the same title as a new entry.
    rerender(row({ ...series }));
    expect(container.querySelector('img')?.getAttribute('src')).toBe('/api/v1/posters/series/555');
  });
});
