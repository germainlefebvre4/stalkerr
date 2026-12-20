import { RefreshCw, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { MatchStatusFilter, SuiviFilter, FileFilter, FileState } from '../types';

interface ChipOption<T extends string> {
  value: T;
  label: string;
}

interface ArrFilterBarProps {
  service: 'radarr' | 'sonarr';
  searchPlaceholder: string;
  searchValue: string;
  onSearchChange: (value: string) => void;
  refreshLabel: string;
  onRefresh: () => void;
  matchStatus: MatchStatusFilter;
  onMatchStatusChange: (value: MatchStatusFilter) => void;
  suivi: SuiviFilter;
  onSuiviChange: (value: SuiviFilter) => void;
  suiviOptions: ChipOption<'monitored' | 'unmonitored'>[];
  file: FileFilter;
  onFileChange: (value: FileFilter) => void;
  fileOptions: ChipOption<FileState>[];
  missingActive: boolean;
  onMissing: () => void;
  isDefault: boolean;
  onReset: () => void;
}

function Chip({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" className="filter-chip" aria-pressed={pressed} onClick={onClick}>
      {children}
    </button>
  );
}

function toggled<T extends string>(set: Set<T>, value: T): Set<T> {
  const next = new Set(set);
  if (next.has(value)) next.delete(value);
  else next.add(value);
  return next;
}

// Filter bar shared by the Radarr and Sonarr sections: the search field and
// refresh on one row, then groups of toggle chips (Suivi, Fichier, Playlist),
// the "Manquants" preset and a reset button. Purely presentational - all state
// and URL handling stays in the caller.
export function ArrFilterBar({
  service, searchPlaceholder, searchValue, onSearchChange, refreshLabel, onRefresh,
  matchStatus, onMatchStatusChange,
  suivi, onSuiviChange, suiviOptions, file, onFileChange, fileOptions,
  missingActive, onMissing, isDefault, onReset,
}: ArrFilterBarProps) {
  const { t } = useTranslation('radarrSonarr');
  const id = `arr-filter-${service}`;

  return (
    <div className="arr-filter-bar">
      <div className="arr-filter-top">
        <label className="arr-search">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            value={searchValue}
            onChange={e => onSearchChange(e.target.value)}
          />
        </label>
        <button type="button" className="btn-secondary arr-refresh" onClick={onRefresh}>
          <RefreshCw size={15} aria-hidden="true" />
          {refreshLabel}
        </button>
      </div>
      <div className="arr-filter-groups">
        <div className="filter-group" role="group" aria-labelledby={`${id}-suivi`}>
          <span className="filter-caption" id={`${id}-suivi`}>{t('filterStatus.suivi.label')}</span>
          <div className="filter-chips">
            {suiviOptions.map(option => (
              <Chip key={option.value} pressed={suivi.has(option.value)} onClick={() => onSuiviChange(toggled(suivi, option.value))}>
                {option.label}
              </Chip>
            ))}
          </div>
        </div>
        <div className="filter-group" role="group" aria-labelledby={`${id}-fichier`}>
          <span className="filter-caption" id={`${id}-fichier`}>{t('filterStatus.fichier.label')}</span>
          <div className="filter-chips">
            {fileOptions.map(option => (
              <Chip key={option.value} pressed={file.has(option.value)} onClick={() => onFileChange(toggled(file, option.value))}>
                {option.label}
              </Chip>
            ))}
          </div>
        </div>
        <div className="filter-group" role="group" aria-labelledby={`${id}-playlist`}>
          <span className="filter-caption" id={`${id}-playlist`}>{t('filterBar.group.playlist')}</span>
          <div className="filter-chips">
            <Chip pressed={matchStatus === 'matched'} onClick={() => onMatchStatusChange(matchStatus === 'matched' ? '' : 'matched')}>
              {t('filterStatus.matched')}
            </Chip>
            <Chip pressed={matchStatus === 'no_match'} onClick={() => onMatchStatusChange(matchStatus === 'no_match' ? '' : 'no_match')}>
              {t('filterStatus.noMatch')}
            </Chip>
          </div>
        </div>
        <div className="filter-group filter-group--actions">
          <div className="filter-chips">
            <Chip pressed={missingActive} onClick={onMissing}>{t('filterStatus.missingPreset')}</Chip>
            <button type="button" className="btn-secondary arr-reset" disabled={isDefault} onClick={onReset}>
              {t('filterBar.reset')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
