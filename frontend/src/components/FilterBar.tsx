import { useRef } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { ListFilter, RefreshCw, Search, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useIsMobile } from '../hooks/useMediaQuery';

/** A filter currently narrowing the list, removable without opening the sheet. */
export interface ActiveFilter {
  key: string;
  label: string;
  onRemove: () => void;
}

interface FilterBarProps {
  search?: { value: string; placeholder: string; label?: string; onChange: (value: string) => void };
  refresh?: { label: string; onClick: () => void };
  /** A switch that changes the view rather than filtering it: never tucked away. */
  view?: React.ReactNode;
  /** Controls beside the search, below it on phones: never tucked away. */
  aside?: React.ReactNode;
  /** The filter groups. */
  children: React.ReactNode;
  /** Shortcut chips, shown after the groups. */
  presets?: React.ReactNode;
  /** Buttons after the presets on wide screens; the sheet has its own reset. */
  actions?: React.ReactNode;
  active: ActiveFilter[];
  isDefault: boolean;
  onReset: () => void;
}

// The filter layout shared by every list page. Wide screens: search and refresh,
// then one row per group with the captions in one column. Phones: a single row
// (search, Filters, refresh), the active filters as removable chips, and the
// groups in a bottom sheet so that the list starts near the top of the screen.
export function FilterBar(props: FilterBarProps) {
  const { search, refresh, view, aside, children, presets, actions } = props;
  const isMobile = useIsMobile();

  const searchField = search && (
    <label className="arr-search">
      <Search size={16} aria-hidden="true" />
      <input
        type="search"
        value={search.value}
        onChange={e => search.onChange(e.target.value)}
        placeholder={search.placeholder}
        aria-label={search.label ?? search.placeholder}
      />
    </label>
  );

  const refreshButton = refresh && (
    <button
      type="button"
      className={`btn-secondary arr-refresh${isMobile ? ' arr-refresh--icon' : ''}`}
      onClick={refresh.onClick}
      aria-label={isMobile ? refresh.label : undefined}
    >
      <RefreshCw size={15} aria-hidden="true" />
      {!isMobile && refresh.label}
    </button>
  );

  if (isMobile) {
    return <CompactFilterBar {...props} searchField={searchField} refreshButton={refreshButton} />;
  }

  return (
    <div className="arr-filter-bar">
      {search && (
        <div className={`arr-filter-top${aside ? ' arr-filter-top--wrap' : ''}`}>
          {searchField}
          {aside}
          {refreshButton}
        </div>
      )}
      <div className="arr-filter-main">
        <div className="arr-filter-groups">
          {view}
          {children}
          {(presets || actions) && (
            <div className="filter-actions">
              {presets}
              {actions}
            </div>
          )}
        </div>
        {!search && refreshButton}
      </div>
    </div>
  );
}

// Mounted only on phones, so an open sheet is dropped when the screen widens.
function CompactFilterBar({
  view, aside, children, presets, active, isDefault, onReset, searchField, refreshButton,
}: FilterBarProps & { searchField: React.ReactNode; refreshButton: React.ReactNode }) {
  const { t } = useTranslation('common');
  const triggerRef = useRef<HTMLButtonElement>(null);
  const count = active.length;

  // The removed chip leaves the page: focus moves to the Filters button.
  const remove = (filter: ActiveFilter) => {
    filter.onRemove();
    triggerRef.current?.focus();
  };

  return (
    <div className="arr-filter-bar">
      {view && <div className="arr-filter-groups">{view}</div>}
      <div className="arr-filter-top">
        {searchField}
        <Dialog.Root>
          <Dialog.Trigger
            ref={triggerRef}
            className="btn-secondary arr-filter-trigger"
            aria-label={count > 0 ? t('filterPanel.openCount', { count }) : t('filterPanel.open')}
          >
            <ListFilter size={16} aria-hidden="true" />
            <span>{t('filterPanel.open')}</span>
            {count > 0 && <span className="arr-filter-count tabular" aria-hidden="true">{count}</span>}
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="dialog-overlay" />
            <Dialog.Content className="filter-sheet" aria-describedby={undefined}>
              <div className="filter-sheet-header">
                <Dialog.Title className="filter-sheet-title">{t('filterPanel.open')}</Dialog.Title>
                <Dialog.Close className="filter-sheet-close" aria-label={t('filterPanel.close')}>
                  <X size={18} aria-hidden="true" />
                </Dialog.Close>
              </div>
              <div className="filter-sheet-body">
                {children}
                {presets && <div className="filter-chips">{presets}</div>}
              </div>
              <div className="filter-sheet-footer">
                <button type="button" className="btn-secondary" disabled={isDefault} onClick={onReset}>
                  {t('filterPanel.reset')}
                </button>
                <Dialog.Close className="btn-primary">{t('filterPanel.apply')}</Dialog.Close>
              </div>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
        {refreshButton}
      </div>
      {aside}
      {count > 0 && (
        <ul className="arr-filter-active" aria-label={t('filterPanel.active')}>
          {active.map(filter => (
            <li key={filter.key}>
              <button
                type="button"
                className="filter-chip filter-chip--remove"
                onClick={() => remove(filter)}
                aria-label={t('filterPanel.remove', { label: filter.label })}
              >
                {filter.label}
                <X size={14} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
