import { RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ChipGroup, type ChipOption } from './ChipGroup';

interface ErrorsFilterBarProps {
  reasonFilter: string;
  setReasonFilter: (reason: string) => void;
  onRefresh: () => void;
}

// One single-choice chip group for the problem kind, and refresh at the end of
// the row. Purely presentational: state lives in the caller.
export function ErrorsFilterBar({ reasonFilter, setReasonFilter, onRefresh }: ErrorsFilterBarProps) {
  const { t } = useTranslation('errors');

  const options: ChipOption[] = [
    { value: '', label: t('reasonFilter.all') },
    { value: 'unknown_format', label: t('reasonFilter.unknownFormat') },
    { value: 'missing_year', label: t('reasonFilter.missingYear') },
    { value: 'year_mismatch', label: t('reasonFilter.yearMismatch') },
    { value: 'duplicate_download', label: t('reasonFilter.duplicateDownload') },
  ];

  return (
    <div className="arr-filter-bar">
      <div className="arr-filter-groups">
        <ChipGroup caption={t('filterGroup.reason')} id="errors-filter-reason" options={options} value={reasonFilter} onChange={setReasonFilter} />
        <div className="filter-group--actions">
          <button type="button" onClick={onRefresh} className="btn-secondary arr-refresh">
            <RefreshCw size={15} aria-hidden="true" />
            {t('refresh')}
          </button>
        </div>
      </div>
    </div>
  );
}
