import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import i18n from '../i18n';
import { AdvancedSection } from './AdvancedSection';
import { SettingsField } from '../types';
import { ApiError } from '../services/api';

const settings: SettingsField[] = [
  { key: 'downloads.movies_path', value: '/media/movies', sensitive: false, origin: 'config', restart_required: false },
  { key: 'downloads.timeout', value: 300, sensitive: false, origin: 'config', restart_required: true },
  { key: 'logging.app.level', value: 'info', sensitive: false, origin: 'config', restart_required: false },
  { key: 'logging.database.level', value: 'warn', sensitive: false, origin: 'config', restart_required: false },
  { key: 'm3u.update_interval', value: 3600, sensitive: false, origin: 'config', restart_required: false },
  { key: 'suggestions.max_results', value: 100, sensitive: false, origin: 'config', restart_required: false },
];

const bandwidthScheduleProps = () => ({
  scheduleWindows: [],
  scheduleWindowsLoading: false,
  onCreateScheduleWindow: vi.fn(),
  onUpdateScheduleWindow: vi.fn(),
  onDeleteScheduleWindow: vi.fn(),
  effectivePolicy: null,
  onFetchEffectivePolicy: vi.fn(),
});

describe('AdvancedSection', () => {
  afterEach(() => cleanup());

  const renderSection = (onSetSetting = vi.fn(), searchQuery?: string) =>
    render(
      <I18nextProvider i18n={i18n}>
        <AdvancedSection
          isExpanded
          settings={settings}
          loading={false}
          onSetSetting={onSetSetting}
          onClearSetting={vi.fn()}
          searchQuery={searchQuery}
          {...bandwidthScheduleProps()}
        />
      </I18nextProvider>
    );

  it('saves the size of the suggestions ranking as a number', async () => {
    const onSetSetting = vi.fn().mockResolvedValue({});
    renderSection(onSetSetting);

    fireEvent.change(screen.getByLabelText('Titles in the ranking'), { target: { value: '50' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument());
    expect(onSetSetting).toHaveBeenCalledWith('suggestions.max_results', 50);
  });

  it('keeps a refused suggestions size pending and says it is not accepted', async () => {
    const onSetSetting = vi.fn().mockRejectedValue(new ApiError('invalid_settings_value', 'invalid value'));
    renderSection(onSetSetting);

    fireEvent.change(screen.getByLabelText('Titles in the ranking'), { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('This value is not accepted for this setting.');
    expect(screen.getByLabelText('Titles in the ranking')).toHaveValue(0);
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
  });

  it('finds the suggestions card from the settings search', () => {
    renderSection(vi.fn(), 'suggestions');

    expect(screen.getByLabelText('Titles in the ranking')).toBeInTheDocument();
    expect(screen.queryByDisplayValue('/media/movies')).not.toBeInTheDocument();
  });

  it('renders Downloads, logging, and M3U fields as editable', () => {
    render(
      <I18nextProvider i18n={i18n}>
        <AdvancedSection
          isExpanded
          settings={settings}
          loading={false}
          onSetSetting={vi.fn()}
          onClearSetting={vi.fn()}
          {...bandwidthScheduleProps()}
        />
      </I18nextProvider>
    );

    expect(screen.getByDisplayValue('/media/movies')).toBeInTheDocument();
    expect(screen.getByDisplayValue('300')).toBeInTheDocument();
    expect(screen.getByDisplayValue('3600')).toBeInTheDocument();
    expect(screen.getByText('Restart required')).toBeInTheDocument();
  });

  it('renders the app and database log level fields as a select with the four backend-accepted levels', () => {
    render(
      <I18nextProvider i18n={i18n}>
        <AdvancedSection
          isExpanded
          settings={settings}
          loading={false}
          onSetSetting={vi.fn()}
          onClearSetting={vi.fn()}
          {...bandwidthScheduleProps()}
        />
      </I18nextProvider>
    );

    const selects = screen.getAllByRole('combobox', { name: 'App log level' })
      .concat(screen.getAllByRole('combobox', { name: 'Database log level' }));
    expect(selects).toHaveLength(2);
    for (const select of selects) {
      const optionLabels = Array.from(select.querySelectorAll('option')).map(o => o.textContent);
      expect(optionLabels).toEqual(['Debug', 'Info', 'Warning', 'Error']);
    }
  });

  it('no longer renders the bootstrap (read-only database/ports) group', () => {
    render(
      <I18nextProvider i18n={i18n}>
        <AdvancedSection
          isExpanded
          settings={settings}
          loading={false}
          onSetSetting={vi.fn()}
          onClearSetting={vi.fn()}
          {...bandwidthScheduleProps()}
        />
      </I18nextProvider>
    );

    expect(screen.queryByText('Database & ports (read-only)')).not.toBeInTheDocument();
  });

  it('renders nothing when collapsed', () => {
    const { container } = render(
      <I18nextProvider i18n={i18n}>
        <AdvancedSection
          isExpanded={false}
          settings={settings}
          loading={false}
          onSetSetting={vi.fn()}
          onClearSetting={vi.fn()}
          {...bandwidthScheduleProps()}
        />
      </I18nextProvider>
    );

    expect(container).toBeEmptyDOMElement();
  });
});
