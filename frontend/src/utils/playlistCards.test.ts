import { describe, it, expect } from 'vitest';
import {
  inkIndex, INK_COUNT, aggregateBadge, stateBadge, severityRank, seasonRangeLabel, downloadedShare,
} from './playlistCards';

describe('inkIndex', () => {
  it('is stable for a given title and stays within the six inks', () => {
    expect(inkIndex('Stranger Things')).toBe(inkIndex('Stranger Things'));
    for (const title of ['Interstellar', 'The Office', 'A', '', 'Ça va ? 🎬']) {
      const i = inkIndex(title);
      expect(Number.isInteger(i)).toBe(true);
      expect(i).toBeGreaterThanOrEqual(0);
      expect(i).toBeLessThan(INK_COUNT);
    }
  });

  it('spreads different titles over several inks', () => {
    const inks = new Set(['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot', 'Golf', 'Hotel'].map(inkIndex));
    expect(inks.size).toBeGreaterThan(2);
  });
});

describe('stateBadge', () => {
  it.each([
    ['downloaded', 'ok'], ['downloading', 'active'], ['organizing', 'active'],
    ['failed', 'error'], ['pending', 'pending'], ['cancelled', 'missing'],
  ])('%s is a %s badge', (state, kind) => {
    expect(stateBadge(state)?.kind).toBe(kind);
  });

  it('gives a processed title no badge', () => {
    expect(stateBadge('processed')).toBeNull();
  });
});

describe('aggregateBadge', () => {
  it('reads Récupérée-style complete when everything is downloaded', () => {
    const badge = aggregateBadge({ downloaded: 9 });
    expect(badge).toMatchObject({ kind: 'ok', state: 'downloaded', count: 9, complete: true });
  });

  it('surfaces a single failed episode among downloaded ones', () => {
    const badge = aggregateBadge({ downloaded: 8, failed: 1 });
    expect(badge).toMatchObject({ kind: 'error', state: 'failed', count: 1, complete: false });
  });

  it('ranks failed > downloading > pending > downloaded', () => {
    expect(aggregateBadge({ downloading: 2, pending: 3, downloaded: 4 })?.state).toBe('downloading');
    expect(aggregateBadge({ pending: 1, processed: 5, downloaded: 4 })?.state).toBe('pending');
    expect(aggregateBadge({ processed: 1, downloaded: 4 })).toMatchObject({ state: 'downloaded', count: 4, complete: false });
    expect(severityRank('failed')).toBeLessThan(severityRank('downloaded'));
  });

  it('ignores zero entries and tolerates missing counts', () => {
    expect(aggregateBadge({ failed: 0, downloaded: 2 })?.state).toBe('downloaded');
    expect(aggregateBadge(undefined)).toBeNull();
    expect(aggregateBadge({ processed: 3 })).toBeNull();
  });
});

describe('seasonRangeLabel', () => {
  it('labels a single season and a range', () => {
    expect(seasonRangeLabel(4, 4)).toBe('S04');
    expect(seasonRangeLabel(1, 3)).toBe('S01–S03');
    expect(seasonRangeLabel(12, 14)).toBe('S12–S14');
  });
  it('is null when there is no season', () => {
    expect(seasonRangeLabel(undefined, undefined)).toBeNull();
    expect(seasonRangeLabel(null, 2)).toBeNull();
  });
});

describe('downloadedShare', () => {
  it('is the downloaded fraction while incomplete', () => {
    expect(downloadedShare({ item_count: 9, state_counts: { downloaded: 8, failed: 1 } })).toBeCloseTo(8 / 9);
  });
  it('is null when complete or empty', () => {
    expect(downloadedShare({ item_count: 3, state_counts: { downloaded: 3 } })).toBeNull();
    expect(downloadedShare({ item_count: 0, state_counts: {} })).toBeNull();
  });
});
