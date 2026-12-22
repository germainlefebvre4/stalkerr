import { useTranslation } from 'react-i18next';
import { MatchStatusFilter, SuiviFilter, FileFilter, FileState } from '../types';
import { FilterBar, type ActiveFilter } from './FilterBar';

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
// refresh, then groups of toggle chips (Suivi, Fichier, Playlist),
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

  const active: ActiveFilter[] = [
    ...suiviOptions.filter(option => suivi.has(option.value)).map(option => ({
      key: option.value, label: option.label, onRemove: () => onSuiviChange(toggled(suivi, option.value)),
    })),
    ...fileOptions.filter(option => file.has(option.value)).map(option => ({
      key: option.value, label: option.label, onRemove: () => onFileChange(toggled(file, option.value)),
    })),
    ...(matchStatus === '' ? [] : [{
      key: matchStatus,
      label: matchStatus === 'matched' ? t('filterStatus.matched') : t('filterStatus.noMatch'),
      onRemove: () => onMatchStatusChange(''),
    }]),
  ];

  return (
    <FilterBar
      search={{ value: searchValue, onChange: onSearchChange, placeholder: searchPlaceholder }}
      refresh={{ label: refreshLabel, onClick: onRefresh }}
      presets={<Chip pressed={missingActive} onClick={onMissing}>{t('filterStatus.missingPreset')}</Chip>}
      actions={
        <button type="button" className="btn-secondary arr-reset" disabled={isDefault} onClick={onReset}>
          {t('filterBar.reset')}
        </button>
      }
      active={active}
      isDefault={isDefault}
      onReset={onReset}
    >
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
    </FilterBar>
  );
}
