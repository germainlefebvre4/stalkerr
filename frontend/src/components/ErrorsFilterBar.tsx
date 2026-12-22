import { useTranslation } from 'react-i18next';
import { ChipGroup, type ChipOption } from './ChipGroup';
import { FilterBar } from './FilterBar';

interface ErrorsFilterBarProps {
  reasonFilter: string;
  setReasonFilter: (reason: string) => void;
  onRefresh: () => void;
}

// One single-choice chip group for the problem kind, and refresh. Purely presentational: state lives in the caller.
export function ErrorsFilterBar({ reasonFilter, setReasonFilter, onRefresh }: ErrorsFilterBarProps) {
  const { t } = useTranslation('errors');

  const options: ChipOption[] = [
    { value: '', label: t('reasonFilter.all') },
    { value: 'unknown_format', label: t('reasonFilter.unknownFormat') },
    { value: 'missing_year', label: t('reasonFilter.missingYear') },
    { value: 'year_mismatch', label: t('reasonFilter.yearMismatch') },
    { value: 'duplicate_download', label: t('reasonFilter.duplicateDownload') },
  ];

  const selected = options.find(option => option.value !== '' && option.value === reasonFilter);

  return (
    <FilterBar
      refresh={{ label: t('refresh'), onClick: onRefresh }}
      active={selected ? [{ key: selected.value, label: selected.label, onRemove: () => setReasonFilter('') }] : []}
      isDefault={reasonFilter === ''}
      onReset={() => setReasonFilter('')}
    >
      <ChipGroup caption={t('filterGroup.reason')} id="errors-filter-reason" options={options} value={reasonFilter} onChange={setReasonFilter} />
    </FilterBar>
  );
}
