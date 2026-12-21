import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import * as Tabs from '@radix-ui/react-tabs';
import { I18nextProvider } from 'react-i18next';
import i18n from '../i18n';
import { LogsTab } from './LogsTab';
import { ProcessingLog } from '../types';

afterEach(cleanup);

const success: ProcessingLog = {
  id: 1, action: 'process_m3u', item_count: 1696, status: 'success',
  started_at: '2026-01-01T10:00:00Z', completed_at: '2026-01-01T10:04:12Z',
  movies_count: 1284, tv_shows_count: 412, new_items_count: 37, tmdb_matched_count: 1602, tmdb_unmatched_count: 94,
};
const failed: ProcessingLog = {
  id: 2, action: 'process_m3u', item_count: 0, status: 'failed',
  started_at: '2025-12-31T10:00:00Z', completed_at: '2025-12-31T10:00:12Z',
  error_message: 'Source unreachable: i/o timeout',
};
const running: ProcessingLog = {
  id: 3, action: 'cleanup_db', item_count: 0, status: 'in_progress', started_at: '2026-01-02T10:00:00Z',
};

function renderLogs(logs: ProcessingLog[], opts: { loading?: boolean } = {}) {
  const onRowClick = vi.fn();
  const onFetchLogs = vi.fn();
  render(
    <I18nextProvider i18n={i18n}>
      <Tabs.Root value="logs">
        <LogsTab logs={logs} logsLoading={opts.loading ?? false} onFetchLogs={onFetchLogs} onRowClick={onRowClick} />
      </Tabs.Root>
    </I18nextProvider>
  );
  return { onRowClick, onFetchLogs };
}

const rows = () => screen.getAllByRole('button').filter(b => b.classList.contains('log-row'));

describe('LogsTab', () => {
  it('renders one row per run with status chip, duration and counts', () => {
    renderLogs([success]);

    const row = rows()[0];
    expect(within(row).getByText('Success')).toHaveClass('badge-success');
    expect(within(row).getByText('4m 12s')).toBeInTheDocument();
    expect(row.querySelector('.log-counts')?.textContent).toContain((1284).toLocaleString());
    expect(row.querySelector('.log-counts')?.textContent).toContain('94 TMDB unmatched');
    expect(within(row).getByText((1696).toLocaleString())).toBeInTheDocument();
  });

  it('shows a failed run with its error message instead of counts', () => {
    renderLogs([failed]);

    const row = rows()[0];
    expect(within(row).getByText('Failed')).toHaveClass('badge-failed');
    expect(within(row).getByText('Source unreachable: i/o timeout')).toHaveAttribute('title', 'Source unreachable: i/o timeout');
    expect(row.querySelector('.log-counts')).toBeNull();
  });

  it('shows an in-progress run without a duration', () => {
    renderLogs([running]);

    const row = rows()[0];
    expect(within(row).getByText('In progress')).toHaveClass('badge-progress');
    expect(within(row).queryByText(/\d+m|\ds$/)).toBeNull();
    expect(row.textContent).toContain('…');
  });

  it('shows a placeholder when a run has neither counts nor an error', () => {
    renderLogs([{ ...running, status: 'success', completed_at: '2026-01-02T10:00:02Z' }]);

    expect(screen.getByText('No detail')).toBeInTheDocument();
  });

  it('opens a run when its row is activated', () => {
    const { onRowClick } = renderLogs([success, failed]);

    fireEvent.click(rows()[1]);

    expect(onRowClick).toHaveBeenCalledWith(failed);
  });

  it('filters the loaded runs by status chip', () => {
    renderLogs([success, failed, running]);
    const group = within(screen.getByRole('group', { name: 'Status' }));

    expect(group.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true');
    expect(rows()).toHaveLength(3);

    fireEvent.click(group.getByRole('button', { name: 'Failed' }));
    expect(group.getByRole('button', { name: 'Failed' })).toHaveAttribute('aria-pressed', 'true');
    expect(rows()).toHaveLength(1);
    expect(within(rows()[0]).getByText('Failed')).toBeInTheDocument();

    fireEvent.click(group.getByRole('button', { name: 'All' }));
    expect(rows()).toHaveLength(3);
  });

  it('says so when no run matches the chosen status', () => {
    renderLogs([success]);

    fireEvent.click(within(screen.getByRole('group', { name: 'Status' })).getByRole('button', { name: 'Failed' }));

    expect(screen.getByText('No run matches this status.')).toBeInTheDocument();
  });

  it('refreshes from the button next to the filter', () => {
    const { onFetchLogs } = renderLogs([success]);

    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));

    expect(onFetchLogs).toHaveBeenCalledTimes(1);
  });

  it('renders loading and empty states', () => {
    renderLogs([], { loading: true });
    expect(screen.getByText('Loading...')).toBeInTheDocument();
    cleanup();

    renderLogs([]);
    expect(screen.getByText('No processing run recorded')).toBeInTheDocument();
  });

  it('contains no emoji or refresh glyph', () => {
    renderLogs([success, failed, running]);
    expect(document.body.textContent).not.toMatch(/\p{Extended_Pictographic}|↻/u);
  });
});
