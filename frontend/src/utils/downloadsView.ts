import type { TFunction } from 'i18next';
import type { DownloadEnriched, HeroWork } from '../types';
import { sourceName } from './urls';

export function filepathBase(path: string): string {
  const parts = path.split('/');
  return parts[parts.length - 1];
}

export function downloadTitle(item: DownloadEnriched): string {
  return item.content?.title || (item.download_path ? filepathBase(item.download_path) : sourceName(item.url));
}

/** The work a download was matched to; undefined when it has none. */
export function downloadWork(item: DownloadEnriched): HeroWork | undefined {
  const content = item.content;
  if (!content?.movie && !content?.tvshow) return undefined;
  return { id: content.item_id, content_type: content.type, movie: content.movie, tvshow: content.tvshow };
}

export function downloadResolution(item: DownloadEnriched): string | undefined {
  return item.file_info?.detected_resolution || item.content?.resolution || undefined;
}

export function downloadTypeLabel(item: DownloadEnriched, t: TFunction): string {
  switch (item.content?.type) {
    case 'movies': return t('type.movie');
    case 'tvshows': return t('type.tvshow');
    default: return t('type.other');
  }
}

export function downloadProgress(item: DownloadEnriched): number {
  const total = item.total_bytes || 0;
  const downloaded = item.bytes_downloaded || 0;
  return total > 0 ? Math.round((downloaded / total) * 100) : 0;
}

export function isProgressStatus(item: DownloadEnriched): boolean {
  return item.status === 'downloading' || item.status === 'retrying';
}

export function megabytes(bytes: number, digits = 0): string {
  return (bytes / 1024 / 1024).toFixed(digits);
}

export interface DownloadStatusInfo {
  label: string;
  badgeClass: string;
}

// Status is always carried by text; the chip colour and dot only reinforce it.
export function downloadStatusInfo(item: DownloadEnriched, t: TFunction): DownloadStatusInfo {
  switch (item.status) {
    case 'completed':
      return { label: t('status.completed'), badgeClass: 'badge-success' };
    case 'downloading':
      return { label: t('status.downloading'), badgeClass: 'badge-progress' };
    case 'failed':
      return {
        label: item.retry_count > 0 ? t('status.failedWithRetry', { count: item.retry_count }) : t('status.failed'),
        badgeClass: 'badge-failed',
      };
    case 'retrying':
      return { label: t('status.retrying'), badgeClass: 'badge-pending' };
    case 'cancelled':
      return { label: t('status.cancelled'), badgeClass: 'badge-neutral' };
    default:
      return { label: t('status.pending'), badgeClass: 'badge-pending' };
  }
}
