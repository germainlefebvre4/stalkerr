import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import i18n from '../i18n';
import { FilterBar } from './FilterBar';

vi.mock('../hooks/useMediaQuery', () => ({ useIsMobile: () => true }));

afterEach(cleanup);

function renderBar(overrides: Partial<React.ComponentProps<typeof FilterBar>> = {}) {
  const props: React.ComponentProps<typeof FilterBar> = {
    search: { value: '', placeholder: 'Search', onChange: vi.fn() },
    refresh: { label: 'Refresh', onClick: vi.fn() },
    children: <p>Filter groups</p>,
    active: [{ key: 'failed', label: 'Failed', onRemove: vi.fn() }],
    isDefault: false,
    onReset: vi.fn(),
    ...overrides,
  };
  render(<I18nextProvider i18n={i18n}><FilterBar {...props} /></I18nextProvider>);
  return props;
}

describe('FilterBar on phones', () => {
  it('keeps the groups in a sheet until Filters is pressed', () => {
    const props = renderBar();
    expect(screen.queryByText('Filter groups')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Filters, 1 active' }));
    const sheet = screen.getByRole('dialog', { name: 'Filters' });
    expect(within(sheet).getByText('Filter groups')).toBeInTheDocument();
    fireEvent.click(within(sheet).getByRole('button', { name: 'Reset' }));
    expect(props.onReset).toHaveBeenCalledTimes(1);
    fireEvent.click(within(sheet).getByRole('button', { name: 'Show results' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('removes an active filter from its chip and moves focus to Filters', () => {
    const props = renderBar();
    fireEvent.click(screen.getByRole('button', { name: 'Remove filter: Failed' }));
    expect(props.active[0].onRemove).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Filters, 1 active' })).toHaveFocus();
  });

  it('keeps the view switch and an icon-only refresh on the page', () => {
    const props = renderBar({ view: <p>View switch</p>, active: [] });
    expect(screen.getByText('View switch')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Filters' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(props.refresh!.onClick).toHaveBeenCalledTimes(1);
  });
});
