import { TFunction } from 'i18next';
import { DownloadEnriched } from '../types';
import { sourceName } from './urls';

export interface ErrorReasonBadge {
  key: 'missing_year' | 'year_mismatch' | 'unknown_format' | 'duplicate_download';
  label: string;
}

export function getErrorReasons(item: DownloadEnriched, t: TFunction): ErrorReasonBadge[] {
  const badges: ErrorReasonBadge[] = [];
  if (item.duplicate_siblings && item.duplicate_siblings.length > 0) {
    badges.push({ key: 'duplicate_download', label: t('badges.duplicateDownload') });
  }
  if (!item.file_info) return badges;
  if (!item.file_info.has_year_in_path) {
    badges.push({ key: 'missing_year', label: t('badges.missingYear') });
  }
  if (item.file_info.year_mismatch) {
    badges.push({ key: 'year_mismatch', label: t('badges.yearMismatch') });
  }
  if (!item.file_info.is_valid_format) {
    badges.push({ key: 'unknown_format', label: t('badges.unknownFormat') });
  }
  return badges;
}

export function errorTitle(item: DownloadEnriched): string {
  return item.content?.title || item.file_info?.file_name || item.file_info?.folder_name || sourceName(item.url);
}

export function errorTypeLabel(item: DownloadEnriched, t: TFunction): string {
  switch (item.content?.type) {
    case 'movies': return t('type.movie');
    case 'tvshows': return t('type.tvshow');
    default: return t('type.other');
  }
}
