import React, { useState } from 'react';
import * as Tabs from '@radix-ui/react-tabs';
import { useTranslation } from 'react-i18next';
import { DownloadEnriched } from '../types';
import { ErrorsFilterBar } from './ErrorsFilterBar';
import { ErrorsTable } from './ErrorsTable';
import { ErrorsSidepanel } from './ErrorsSidepanel';
import { Pagination } from './Pagination';

interface ErrorsTabProps {
  errors: DownloadEnriched[];
  errorsLoading: boolean;
  reasonFilter: string;
  setReasonFilter: (reason: string) => void;
  errorsTotal: number;
  errorsPage: number;
  setErrorsPage: React.Dispatch<React.SetStateAction<number>>;
  errorsLimit: number;
  setErrorsLimit: (limit: number) => void;
  onFetchErrors: () => void;
}

export function ErrorsTab({
  errors,
  errorsLoading,
  reasonFilter,
  setReasonFilter,
  errorsTotal,
  errorsPage,
  setErrorsPage,
  errorsLimit,
  setErrorsLimit,
  onFetchErrors,
}: ErrorsTabProps) {
  const { t } = useTranslation('errors');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const selectedItem = errors.find(d => d.id === selectedId) ?? null;

  if (selectedId !== null && !selectedItem) {
    setSelectedId(null);
  }

  return (
    <Tabs.Content value="errors" className="errors-page">
      <header className="arr-header">
        <div>
          <h2 className="arr-title">{t('heading')}</h2>
          <p className="arr-subtitle">{t('subtitle')}</p>
        </div>
      </header>

      <ErrorsFilterBar reasonFilter={reasonFilter} setReasonFilter={setReasonFilter} onRefresh={onFetchErrors} />

      <ErrorsTable
        downloads={errors}
        loading={errorsLoading}
        onRowClick={item => setSelectedId(item.id)}
      />

      <Pagination
        total={errorsTotal}
        page={errorsPage}
        setPage={setErrorsPage}
        limit={errorsLimit}
        setLimit={setErrorsLimit}
        limitOptions={[10, 20, 50, 100]}
      />

      <ErrorsSidepanel item={selectedItem} onOpenChange={(open) => !open && setSelectedId(null)} onChanged={onFetchErrors} />
    </Tabs.Content>
  );
}
