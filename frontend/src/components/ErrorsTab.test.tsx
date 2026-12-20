import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import * as Tabs from '@radix-ui/react-tabs';
import { I18nextProvider } from 'react-i18next';
import i18n from '../i18n';
import { ErrorsTab } from './ErrorsTab';
import { DownloadEnriched } from '../types';

afterEach(cleanup);

interface Overrides {
  reasonFilter?: string;
  setReasonFilter?: (reason: string) => void;
  errorsTotal?: number;
  errorsPage?: number;
  setErrorsPage?: (page: number | ((prev: number) => number)) => void;
  errorsLimit?: number;
  setErrorsLimit?: (limit: number) => void;
}

function renderErrorsTab(errors: DownloadEnriched[], overrides: Overrides = {}) {
  return render(
    <I18nextProvider i18n={i18n}>
      <Tabs.Root value="errors">
        <ErrorsTab
          errors={errors}
          errorsLoading={false}
          reasonFilter={overrides.reasonFilter ?? ''}
          setReasonFilter={overrides.setReasonFilter ?? (() => {})}
          errorsTotal={overrides.errorsTotal ?? errors.length}
          errorsPage={overrides.errorsPage ?? 1}
          setErrorsPage={overrides.setErrorsPage ?? (() => {})}
          errorsLimit={overrides.errorsLimit ?? 20}
          setErrorsLimit={overrides.setErrorsLimit ?? (() => {})}
          onFetchErrors={() => {}}
        />
      </Tabs.Root>
    </I18nextProvider>
  );
}

describe('ErrorsTab reason filter', () => {
  it('offers the reasons as single-choice chips, marking the current one', () => {
    renderErrorsTab([], { reasonFilter: 'missing_year' });

    const group = within(screen.getByRole('group', { name: 'Problem' }));
    expect(group.getAllByRole('button').map(b => b.textContent)).toEqual(
      ['All', 'Invalid extension', 'Missing year', 'Inconsistent year', 'Duplicate download'],
    );
    expect(group.getByRole('button', { name: 'Missing year' })).toHaveAttribute('aria-pressed', 'true');
    expect(group.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'false');
  });

  it.each([
    ['Invalid extension', 'unknown_format'],
    ['Missing year', 'missing_year'],
    ['Inconsistent year', 'year_mismatch'],
    ['Duplicate download', 'duplicate_download'],
  ])('pressing "%s" calls setReasonFilter with %s', (label, value) => {
    const setReasonFilter = vi.fn();
    renderErrorsTab([], { setReasonFilter });

    fireEvent.click(within(screen.getByRole('group', { name: 'Problem' })).getByRole('button', { name: label }));

    expect(setReasonFilter).toHaveBeenCalledWith(value);
  });

  it('pressing "All" clears the filter with an empty value', () => {
    const setReasonFilter = vi.fn();
    renderErrorsTab([], { setReasonFilter, reasonFilter: 'missing_year' });

    fireEvent.click(screen.getByRole('button', { name: 'All' }));

    expect(setReasonFilter).toHaveBeenCalledWith('');
  });

  it('puts refresh next to the filter', () => {
    renderErrorsTab([]);
    expect(screen.getByRole('button', { name: 'Refresh' })).toBeInTheDocument();
  });
});

describe('ErrorsTab pagination', () => {
  it('renders pagination controls below the table when there are errors', () => {
    renderErrorsTab([], { errorsTotal: 45, errorsPage: 1, errorsLimit: 20 });

    expect(screen.getByTitle('Next page')).toBeInTheDocument();
    expect(screen.getByDisplayValue('20')).toBeInTheDocument();
  });

  it('navigating to another page calls setErrorsPage with the target page and the expected offset semantics', () => {
    const setErrorsPage = vi.fn();
    renderErrorsTab([], { errorsTotal: 45, errorsPage: 1, errorsLimit: 20, setErrorsPage });

    fireEvent.click(screen.getByRole('button', { name: '2' }));

    expect(setErrorsPage).toHaveBeenCalledWith(2);
  });
});
