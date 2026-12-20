import { RefreshCw, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';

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

interface Option {
  value: string;
  label: string;
}

function ChipGroup({ caption, id, options, value, onChange }: { caption: string; id: string; options: Option[]; value: string; onChange: (value: string) => void }) {
  return (
    <div className="filter-group" role="group" aria-labelledby={id}>
      <span className="filter-caption" id={id}>{caption}</span>
      <div className="filter-chips">
        {options.map(option => (
          <button
            key={option.value}
            type="button"
            className="filter-chip"
            aria-pressed={value === option.value}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

// Search and refresh on one row, then single-choice chip groups for Statut,
// Type and Problème. Purely presentational: state lives in the caller.
export function DownloadsFilterBar({
  searchInput, setSearchInput, onRefresh,
  statusFilter, setStatusFilter, typeFilter, setTypeFilter, problemFilter, setProblemFilter,
}: DownloadsFilterBarProps) {
  const { t } = useTranslation('downloads');

  const statusOptions: Option[] = ['active', 'all', 'completed', 'downloading', 'pending', 'retrying', 'failed', 'cancelled']
    .map(value => ({ value, label: t(`statusFilter.${value}`) }));
  const typeOptions: Option[] = [
    { value: '', label: t('typeFilter.all') },
    { value: 'movies', label: t('typeFilter.movies') },
    { value: 'tvshows', label: t('typeFilter.tvshows') },
  ];
  const problemOptions: Option[] = [
    { value: '', label: t('problemFilter.none') },
    { value: 'missing_year', label: t('problemFilter.missingYear') },
    { value: 'year_mismatch', label: t('problemFilter.yearMismatch') },
    { value: 'unknown_format', label: t('problemFilter.unknownFormat') },
    { value: 'low_quality', label: t('problemFilter.lowQuality') },
  ];

  return (
    <div className="arr-filter-bar">
      <div className="arr-filter-top">
        <label className="arr-search">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            value={searchInput}
            onChange={e => setSearchInput(e.target.value)}
            placeholder={t('search.placeholder')}
            aria-label={t('search.placeholder')}
          />
        </label>
        <button type="button" onClick={onRefresh} className="btn-secondary arr-refresh">
          <RefreshCw size={15} aria-hidden="true" />
          {t('refresh')}
        </button>
      </div>
      <div className="arr-filter-groups">
        <ChipGroup caption={t('filterGroup.status')} id="dl-filter-status" options={statusOptions} value={statusFilter} onChange={setStatusFilter} />
        <ChipGroup caption={t('filterGroup.type')} id="dl-filter-type" options={typeOptions} value={typeFilter} onChange={setTypeFilter} />
        <ChipGroup caption={t('filterGroup.problem')} id="dl-filter-problem" options={problemOptions} value={problemFilter} onChange={setProblemFilter} />
      </div>
    </div>
  );
}
