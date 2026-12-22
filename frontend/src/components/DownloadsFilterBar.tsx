import { useTranslation } from 'react-i18next';
import { STATUS_ACTIVE, STATUS_ALL } from '../hooks/useDownloads';
import { ChipGroup, type ChipOption } from './ChipGroup';
import { FilterBar, type ActiveFilter } from './FilterBar';

interface DownloadsFilterBarProps {
  searchInput: string;
  setSearchInput: (value: string) => void;
  onRefresh: () => void;
  statusFilter: string;
  setStatusFilter: (status: string) => void;
  typeFilter: string;
  setTypeFilter: (type: string) => void;
  problemFilter: string;
  setProblemFilter: (problem: string) => void;
}

// Search and refresh, then single-choice chip groups for Statut, Type and
// Problème. Purely presentational: state lives in the caller.
export function DownloadsFilterBar({
  searchInput, setSearchInput, onRefresh,
  statusFilter, setStatusFilter, typeFilter, setTypeFilter, problemFilter, setProblemFilter,
}: DownloadsFilterBarProps) {
  const { t } = useTranslation('downloads');

  const statusOptions: ChipOption[] = ['active', 'all', 'completed', 'downloading', 'pending', 'retrying', 'failed', 'cancelled']
    .map(value => ({ value, label: t(`statusFilter.${value}`) }));
  const typeOptions: ChipOption[] = [
    { value: '', label: t('typeFilter.all') },
    { value: 'movies', label: t('typeFilter.movies') },
    { value: 'tvshows', label: t('typeFilter.tvshows') },
  ];
  const problemOptions: ChipOption[] = [
    { value: '', label: t('problemFilter.none') },
    { value: 'missing_year', label: t('problemFilter.missingYear') },
    { value: 'year_mismatch', label: t('problemFilter.yearMismatch') },
    { value: 'unknown_format', label: t('problemFilter.unknownFormat') },
    { value: 'low_quality', label: t('problemFilter.lowQuality') },
  ];

  // A chip for each choice that narrows the list; "Active" does, "All" does not.
  const narrowing = (key: string, options: ChipOption[], value: string, neutral: string, setValue: (v: string) => void): ActiveFilter[] => {
    const option = value === neutral ? undefined : options.find(o => o.value === value);
    return option ? [{ key, label: option.label, onRemove: () => setValue(neutral) }] : [];
  };

  return (
    <FilterBar
      search={{ value: searchInput, onChange: setSearchInput, placeholder: t('search.placeholder') }}
      refresh={{ label: t('refresh'), onClick: onRefresh }}
      active={[
        ...narrowing('status', statusOptions, statusFilter, STATUS_ALL, setStatusFilter),
        ...narrowing('type', typeOptions, typeFilter, '', setTypeFilter),
        ...narrowing('problem', problemOptions, problemFilter, '', setProblemFilter),
      ]}
      isDefault={statusFilter === STATUS_ACTIVE && typeFilter === '' && problemFilter === ''}
      onReset={() => { setStatusFilter(STATUS_ACTIVE); setTypeFilter(''); setProblemFilter(''); }}
    >
      <ChipGroup caption={t('filterGroup.status')} id="dl-filter-status" options={statusOptions} value={statusFilter} onChange={setStatusFilter} />
      <ChipGroup caption={t('filterGroup.type')} id="dl-filter-type" options={typeOptions} value={typeFilter} onChange={setTypeFilter} />
      <ChipGroup caption={t('filterGroup.problem')} id="dl-filter-problem" options={problemOptions} value={problemFilter} onChange={setProblemFilter} />
    </FilterBar>
  );
}
