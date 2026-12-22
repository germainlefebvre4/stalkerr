import { useState } from 'react';
import * as Tabs from '@radix-ui/react-tabs';
import { ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ProcessingLog } from '../types';
import { formatDate, formatRunDuration } from '../utils/date';
import { getLogStatusBadgeClass, logStatusLabel } from '../utils/logState';
import { ChipGroup, type ChipOption } from './ChipGroup';
import { FilterBar } from './FilterBar';

interface LogsTabProps {
  logs: ProcessingLog[];
  logsLoading: boolean;
  onFetchLogs: () => void;
  onRowClick: (log: ProcessingLog) => void;
}

type StatusFilter = '' | ProcessingLog['status'];

// History of processing runs, one row each: status first (text + dot, never
// colour alone), then what ran and when, then its outcome (counts, or the error
// for a failed run), then how many items it touched. The status filter works on
// the runs already loaded.
export function LogsTab({ logs, logsLoading, onFetchLogs, onRowClick }: LogsTabProps) {
  const { t, i18n } = useTranslation('logs');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('');

  const options: ChipOption[] = [
    { value: '', label: t('filter.all') },
    { value: 'success', label: t('status.success') },
    { value: 'failed', label: t('status.failed') },
    { value: 'in_progress', label: t('status.inProgress') },
  ];

  const selected = options.find(option => option.value !== '' && option.value === statusFilter);
  const visible = statusFilter ? logs.filter(log => log.status === statusFilter) : logs;

  return (
    <Tabs.Content value="logs" className="logs-page">
      <header className="arr-header">
        <div>
          <h2 className="arr-title">{t('heading')}</h2>
          <p className="arr-subtitle">{t('subtitle')}</p>
        </div>
      </header>

      <FilterBar
        refresh={{ label: t('refresh'), onClick: onFetchLogs }}
        active={selected ? [{ key: selected.value, label: selected.label, onRemove: () => setStatusFilter('') }] : []}
        isDefault={statusFilter === ''}
        onReset={() => setStatusFilter('')}
      >
        <ChipGroup caption={t('filter.status')} id="logs-filter-status" options={options} value={statusFilter} onChange={value => setStatusFilter(value as StatusFilter)} />
      </FilterBar>

      {logsLoading && logs.length === 0 ? (
        <div className="arr-state">{t('loading')}</div>
      ) : logs.length === 0 ? (
        <div className="arr-state">{t('empty')}</div>
      ) : visible.length === 0 ? (
        <div className="arr-state">{t('emptyFiltered')}</div>
      ) : (
        <div className="log-list">
          <div className="log-row log-row--header" aria-hidden="true">
            <span>{t('table.status')}</span>
            <span>{t('table.run')}</span>
            <span>{t('table.outcome')}</span>
            <span className="log-items-head">{t('table.items')}</span>
            <span />
          </div>
          <ul>
            {visible.map(log => {
              const duration = formatRunDuration(log.started_at, log.completed_at);
              const hasCounts = log.movies_count !== undefined && log.movies_count !== null;
              return (
                <li key={log.id}>
                  <button type="button" className="log-row" onClick={() => onRowClick(log)}>
                    <span className="log-status">
                      <span className={`badge badge--dot ${getLogStatusBadgeClass(log.status)}`}>{logStatusLabel(log.status, t)}</span>
                    </span>
                    <span className="log-run">
                      <b className="mono">{log.action}</b>
                      <span className="log-when">
                        {formatDate(log.started_at, i18n.language)}
                        {log.status !== 'in_progress' && duration && <> · <span className="tabular">{duration}</span></>}
                      </span>
                    </span>
                    <span className="log-outcome">
                      {log.error_message ? (
                        <span className="log-error" title={log.error_message}>{log.error_message}</span>
                      ) : hasCounts ? (
                        <span className="log-counts">
                          <span><b className="tabular">{log.movies_count?.toLocaleString()}</b> {t('counts.movies')}</span>
                          <span><b className="tabular">{log.tv_shows_count?.toLocaleString()}</b> {t('counts.tvShows')}</span>
                          <span><b className="tabular">{log.new_items_count?.toLocaleString()}</b> {t('counts.newItems')}</span>
                          <span><b className="tabular">{log.tmdb_unmatched_count?.toLocaleString()}</b> {t('counts.tmdbUnmatched')}</span>
                        </span>
                      ) : (
                        <span className="log-none">{t('noDetail')}</span>
                      )}
                    </span>
                    <span className="log-items">
                      <b className="tabular">{log.status === 'in_progress' ? '…' : log.item_count.toLocaleString()}</b>
                      {t('itemsLabel')}
                    </span>
                    <ChevronRight size={16} className="arr-chevron" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Tabs.Content>
  );
}
