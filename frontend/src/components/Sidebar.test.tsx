import { afterEach, describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import * as Tabs from '@radix-ui/react-tabs';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import i18n from '../i18n';
import { Sidebar } from './Sidebar';

afterEach(cleanup);

function Harness({ errorCount = 0, onOpenSettings = vi.fn(), settingsActive = false }: {
  errorCount?: number; onOpenSettings?: () => void; settingsActive?: boolean;
}) {
  const [tab, setTab] = useState('home');
  return (
    <I18nextProvider i18n={i18n}>
      <Tabs.Root value={tab} onValueChange={setTab} orientation="vertical">
        <Sidebar
          activeTab={tab}
          settingsActive={settingsActive}
          onOpenSettings={onOpenSettings}
          errorCount={errorCount}
          health="online"
        />
        <output data-testid="active">{tab}</output>
      </Tabs.Root>
    </I18nextProvider>
  );
}

describe('Sidebar', () => {
  it('lists the seven sections with icons and no emoji', () => {
    const { container } = render(<Harness />);
    const labels = screen.getAllByRole('tab').map(el => el.textContent);
    expect(labels).toEqual(['Home', 'Playlist', 'Suggestions', 'Processing', 'Downloads', 'Arr-Suite', 'Errors']);
    expect(container.querySelectorAll('svg.lucide').length).toBeGreaterThanOrEqual(8);
    expect(container.textContent).not.toMatch(/\p{Extended_Pictographic}/u);
  });

  it('marks the active entry with aria-current and changes it on click', () => {
    render(<Harness />);
    expect(screen.getByRole('tab', { name: 'Home' })).toHaveAttribute('aria-current', 'page');

    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Downloads' }));
    expect(screen.getByTestId('active')).toHaveTextContent('downloads');
    expect(screen.getByRole('tab', { name: 'Downloads' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('tab', { name: 'Home' })).not.toHaveAttribute('aria-current');
  });

  it('shows the error badge above zero and hides it at zero', () => {
    const { rerender } = render(<Harness errorCount={3} />);
    expect(screen.getByLabelText('3 downloads with a problem')).toHaveTextContent('3');
    rerender(<Harness errorCount={0} />);
    expect(screen.queryByLabelText(/with a problem/)).not.toBeInTheDocument();
  });

  it('opens settings from the rail and marks it current instead of a tab', () => {
    const onOpenSettings = vi.fn();
    render(<Harness onOpenSettings={onOpenSettings} settingsActive />);
    const settings = screen.getByRole('button', { name: 'Settings' });
    expect(settings).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('tab', { name: 'Home' })).not.toHaveAttribute('aria-current');
    fireEvent.click(settings);
    expect(onOpenSettings).toHaveBeenCalled();
  });
});
