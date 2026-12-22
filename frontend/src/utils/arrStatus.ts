import type { TFunction } from 'i18next';
import type { FileState } from '../types';
import type { BadgeKind } from './playlistCards';

export function seriesBadgeClass(matched: number, monitored: number): string {
  if (monitored === 0 || matched === 0) return 'badge-pending';
  if (matched === monitored) return 'badge-success';
  return 'badge-progress';
}

// Suivi badge: Radarr/Sonarr's own monitored flag. It is a fact about the item,
// not a verdict, so it is indigo (progress) when monitored and grey otherwise.
export function suiviBadgeClass(monitored: boolean): string {
  return monitored ? 'badge-progress' : 'badge-neutral';
}

export function suiviLabel(t: TFunction, monitored: boolean): string {
  return monitored ? t('suivi.monitored') : t('suivi.unmonitored');
}

// Fichier badge: Absent is only alarming (red) when Radarr/Sonarr is waiting
// for the file, i.e. the item is monitored; otherwise it is intentional (grey).
export function fichierBadgeClass(state: FileState, monitored: boolean): string {
  switch (state) {
    case 'downloaded': return 'badge-success';
    case 'partial': return 'badge-pending';
    default: return monitored ? 'badge-failed' : 'badge-neutral';
  }
}

// The same two verdicts as solid badges, for the title hero: the tinted chips
// above are unreadable over a poster.
export function suiviBadgeKind(monitored: boolean): BadgeKind {
  return monitored ? 'active' : 'missing';
}

export function fichierBadgeKind(state: FileState, monitored: boolean): BadgeKind {
  switch (state) {
    case 'downloaded': return 'ok';
    case 'partial': return 'pending';
    default: return monitored ? 'error' : 'missing';
  }
}

export interface FileCounts {
  files: number;
  aired: number;
}

export function fichierLabel(t: TFunction, state: FileState, counts?: FileCounts): string {
  switch (state) {
    case 'downloaded': return t('fichier.downloaded');
    case 'partial': return counts ? t('fichier.partialRatio', { files: counts.files, aired: counts.aired }) : t('fichier.partial');
    default: return t('fichier.none');
  }
}

export function padNumber(n: number): string {
  return String(n).padStart(2, '0');
}

// Share of monitored titles that have a playlist match, as a whole percentage;
// null when the figures are unavailable (service not configured or unreachable).
export function coveragePercent(matched: number | null | undefined, monitored: number | null | undefined): number | null {
  if (matched == null || monitored == null) return null;
  if (monitored === 0) return 0;
  return Math.round((matched / monitored) * 100);
}
