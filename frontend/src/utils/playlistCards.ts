import type { PlaylistItem, MediaGroupItem } from '../types';

export const INK_COUNT = 6;

// Stable index (0..5) from a title, so every episode of a series and every
// render of the same title share one card ink.
export function inkIndex(title: string): number {
  let hash = 7;
  for (let i = 0; i < title.length; i++) {
    hash = (Math.imul(hash, 31) + title.charCodeAt(i)) >>> 0;
  }
  return hash % INK_COUNT;
}

export type BadgeKind = 'ok' | 'pending' | 'error' | 'missing' | 'active';

export interface BadgeInfo {
  kind: BadgeKind;
  // Key under `cards.badge` in the playlist namespace.
  labelKey: string;
}

const STATE_BADGES: Record<string, BadgeInfo> = {
  downloaded: { kind: 'ok', labelKey: 'downloaded' },
  downloading: { kind: 'active', labelKey: 'downloading' },
  organizing: { kind: 'active', labelKey: 'organizing' },
  failed: { kind: 'error', labelKey: 'failed' },
  pending: { kind: 'pending', labelKey: 'pending' },
  cancelled: { kind: 'missing', labelKey: 'cancelled' },
};

// Null for a title nothing has happened to yet (`processed`): it carries no badge.
export function stateBadge(state: string): BadgeInfo | null {
  return STATE_BADGES[state] ?? null;
}

// Most severe first. A series reads as the worst state any of its items reached.
const SEVERITY = ['failed', 'downloading', 'organizing', 'pending', 'cancelled', 'downloaded'];

export function severityRank(state: string): number {
  const rank = SEVERITY.indexOf(state);
  return rank === -1 ? SEVERITY.length : rank;
}

export interface AggregateBadge extends BadgeInfo {
  state: string;
  count: number;
  // True when every counted item is downloaded.
  complete: boolean;
}

// Null when no item has a badge of its own. `processed` items never outrank the
// others, but they do keep a group from reading as complete.
export function aggregateBadge(stateCounts: Record<string, number> | undefined): AggregateBadge | null {
  const entries = Object.entries(stateCounts ?? {}).filter(([, n]) => n > 0);
  const notable = entries.filter(([state]) => stateBadge(state) !== null);
  if (notable.length === 0) return null;
  notable.sort(([a], [b]) => severityRank(a) - severityRank(b));
  const [state, count] = notable[0];
  return { ...stateBadge(state)!, state, count, complete: state === 'downloaded' && entries.length === 1 };
}

export function seasonRangeLabel(start?: number | null, end?: number | null): string | null {
  if (start == null || end == null) return null;
  const pad = (n: number) => String(n).padStart(2, '0');
  return start === end ? `S${pad(start)}` : `S${pad(start)}–S${pad(end)}`;
}

// Downloaded share in [0, 1], or null when there is nothing to show (no items,
// or everything is downloaded).
export function downloadedShare(group: Pick<MediaGroupItem, 'item_count' | 'state_counts'>): number | null {
  const total = group.item_count ?? 0;
  if (total <= 0) return null;
  const done = group.state_counts?.downloaded ?? 0;
  return done >= total ? null : done / total;
}

export function episodeLabel(item: PlaylistItem): string | null {
  const season = item.tvshow?.season;
  const episode = item.tvshow?.episode;
  if (season == null || episode == null) return null;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `S${pad(season)}E${pad(episode)}`;
}

// What a card prints as its title: the TMDB title when matched, else the M3U name.
export function itemTitle(item: PlaylistItem): string {
  return item.movie?.tmdb_title || item.tvshow?.tmdb_title || item.tvg_name;
}

export function itemPoster(item: PlaylistItem): string | undefined {
  return item.movie?.poster_path || item.tvshow?.poster_path;
}

export function itemMeta(item: PlaylistItem): string {
  const parts = [
    episodeLabel(item) ?? (item.movie?.tmdb_year ? String(item.movie.tmdb_year) : null),
  ].filter(Boolean);
  return parts.join(' · ');
}

export function groupKey(group: Pick<MediaGroupItem, 'type' | 'movie_id' | 'tmdb_id'>): string {
  if (group.type === 'movie') return `movie:${group.movie_id}`;
  if (group.type === 'tvshow') return `tvshow:${group.tmdb_id}`;
  return group.type;
}

// Badge for a group of items: its worst state, with the count that explains it.
export function seriesBadgeLabel(
  t: (key: string, options?: Record<string, unknown>) => string,
  group: Pick<MediaGroupItem, 'state_counts'>
): { kind: BadgeKind; label: string; state: string } | null {
  const badge = aggregateBadge(group.state_counts);
  if (!badge) return null;
  const total = Object.values(group.state_counts ?? {}).reduce((sum, n) => sum + n, 0);
  const key = badge.state === 'downloaded' && !badge.complete ? 'downloadedPartial' : badge.state;
  return {
    kind: badge.kind,
    state: badge.state,
    label: t(`cards.seriesBadge.${key}`, { count: badge.count, total }),
  };
}
