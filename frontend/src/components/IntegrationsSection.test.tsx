import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import i18n from '../i18n';
import { IntegrationsSection } from './IntegrationsSection';
import { SettingsField } from '../types';

const settings: SettingsField[] = [
  { key: 'radarr.url', value: 'http://radarr.example.com', sensitive: false, origin: 'config', restart_required: false },
  { key: 'radarr.enabled', value: true, sensitive: false, origin: 'config', restart_required: false },
  { key: 'sonarr.url', value: 'http://sonarr.example.com', sensitive: false, origin: 'config', restart_required: false },
  { key: 'tmdb.api_key', is_set: true, sensitive: true, origin: 'config', restart_required: true },
  { key: 'jellyfin.url', value: 'http://jellyfin.example.com', sensitive: false, origin: 'config', restart_required: false },
];

describe('IntegrationsSection', () => {
  afterEach(() => cleanup());

  it('renders a group with its fields for each of Radarr, Sonarr, TMDB, and Jellyfin', () => {
    render(
      <I18nextProvider i18n={i18n}>
        <IntegrationsSection
          isExpanded
          settings={settings}
          loading={false}
          onSetSetting={vi.fn()}
          onClearSetting={vi.fn()}
        />
      </I18nextProvider>
    );

    expect(screen.getByText('Radarr')).toBeInTheDocument();
    expect(screen.getByText('Sonarr')).toBeInTheDocument();
    expect(screen.getByText('TMDB')).toBeInTheDocument();
    expect(screen.getByText('Jellyfin')).toBeInTheDocument();

    expect(screen.getByDisplayValue('http://radarr.example.com')).toBeInTheDocument();
    expect(screen.getByDisplayValue('http://sonarr.example.com')).toBeInTheDocument();
    expect(screen.getByDisplayValue('http://jellyfin.example.com')).toBeInTheDocument();
    // The TMDB API key is sensitive: masked, never showing the raw value.
    expect(screen.getByPlaceholderText('Set')).toBeInTheDocument();
    // The boolean Radarr "enabled" field renders as a toggle, not a select.
    expect(screen.getAllByRole('checkbox').length).toBeGreaterThan(0);
  });

  it('renders nothing when collapsed', () => {
    const { container } = render(
      <I18nextProvider i18n={i18n}>
        <IntegrationsSection
          isExpanded={false}
          settings={settings}
          loading={false}
          onSetSetting={vi.fn()}
          onClearSetting={vi.fn()}
        />
      </I18nextProvider>
    );

    expect(container).toBeEmptyDOMElement();
  });

  it('filters visible fields by the search query, hiding non-matching fields and groups with no match', () => {
    render(
      <I18nextProvider i18n={i18n}>
        <IntegrationsSection
          isExpanded
          settings={settings}
          loading={false}
          onSetSetting={vi.fn()}
          onClearSetting={vi.fn()}
          searchQuery="url"
        />
      </I18nextProvider>
    );

    // Radarr, Sonarr, and Jellyfin each have a matching "URL" field.
    expect(screen.getByDisplayValue('http://radarr.example.com')).toBeInTheDocument();
    expect(screen.getByDisplayValue('http://sonarr.example.com')).toBeInTheDocument();
    expect(screen.getByDisplayValue('http://jellyfin.example.com')).toBeInTheDocument();
    // Radarr's non-matching "Enabled" boolean field is hidden.
    expect(screen.queryAllByRole('checkbox').length).toBe(0);
    // TMDB's only present field (API key) doesn't match "url": the whole group hides.
    expect(screen.queryByText('TMDB')).not.toBeInTheDocument();
  });

  it('shows the Test connection action only for the Radarr, Sonarr, and Jellyfin cards once each has an unsaved change', () => {
    render(
      <I18nextProvider i18n={i18n}>
        <IntegrationsSection
          isExpanded
          settings={settings}
          loading={false}
          onSetSetting={vi.fn()}
          onClearSetting={vi.fn()}
        />
      </I18nextProvider>
    );

    fireEvent.change(screen.getByDisplayValue('http://radarr.example.com'), { target: { value: 'http://new-radarr.example.com' } });
    fireEvent.change(screen.getByDisplayValue('http://sonarr.example.com'), { target: { value: 'http://new-sonarr.example.com' } });
    fireEvent.change(screen.getByDisplayValue('http://jellyfin.example.com'), { target: { value: 'http://new-jellyfin.example.com' } });
    fireEvent.change(screen.getByPlaceholderText('Set'), { target: { value: 'new-tmdb-key' } });

    expect(screen.getAllByText('Test connection')).toHaveLength(3);
  });

  describe('MDBList card', () => {
    const withMdblist: SettingsField[] = [
      ...settings,
      { key: 'mdblist.api_key', is_set: true, sensitive: true, origin: 'config', restart_required: false },
    ];

    const renderSection = (fields: SettingsField[] = withMdblist) =>
      render(
        <I18nextProvider i18n={i18n}>
          <IntegrationsSection
            isExpanded
            settings={fields}
            loading={false}
            onSetSetting={vi.fn()}
            onClearSetting={vi.fn()}
          />
        </I18nextProvider>
      );

    const mdblistCard = () => screen.getByText('MDBList').closest('.settings-panel') as HTMLElement;

    it('is displayed alongside the Radarr, Sonarr, TMDB and Jellyfin cards', () => {
      renderSection();

      for (const title of ['Radarr', 'Sonarr', 'TMDB', 'MDBList', 'Jellyfin']) {
        expect(screen.getByText(title)).toBeInTheDocument();
      }
    });

    it('explains that the key is optional and enables the Rotten Tomatoes scores', () => {
      renderSection();

      const card = within(mdblistCard());
      expect(card.getByText(/Optional/)).toBeInTheDocument();
      expect(card.getByText(/Rotten Tomatoes/)).toBeInTheDocument();
    });

    it('masks the key, never showing a raw value', () => {
      renderSection();

      const input = within(mdblistCard()).getByPlaceholderText('Set');
      expect(input).toHaveValue('');
    });

    it('shows no restart-required indicator, unlike the TMDB key', () => {
      renderSection([
        ...withMdblist.filter(f => f.key !== 'tmdb.api_key'),
        { key: 'tmdb.api_key', is_set: true, sensitive: true, origin: 'interface', restart_required: true },
        { key: 'mdblist.api_key', is_set: true, sensitive: true, origin: 'interface', restart_required: false },
      ]);

      const restartLabel = i18n.t('restartRequired.label', { ns: 'settings' });
      expect(within(screen.getByText('TMDB').closest('.settings-panel') as HTMLElement).getByText(restartLabel)).toBeInTheDocument();
      expect(within(mdblistCard()).queryByText(restartLabel)).not.toBeInTheDocument();
    });

    it('does not offer a Test connection action, even with an unsaved change', () => {
      renderSection();

      fireEvent.change(within(mdblistCard()).getByPlaceholderText('Set'), { target: { value: 'new-mdblist-key' } });

      expect(within(mdblistCard()).getByRole('button', { name: /save/i })).toBeInTheDocument();
      expect(within(mdblistCard()).queryByText('Test connection')).not.toBeInTheDocument();
    });

    it('saves the typed key through onSetSetting', async () => {
      const onSetSetting = vi.fn().mockResolvedValue(undefined);
      render(
        <I18nextProvider i18n={i18n}>
          <IntegrationsSection
            isExpanded
            settings={withMdblist}
            loading={false}
            onSetSetting={onSetSetting}
            onClearSetting={vi.fn()}
          />
        </I18nextProvider>
      );

      fireEvent.change(within(mdblistCard()).getByPlaceholderText('Set'), { target: { value: 'new-mdblist-key' } });
      fireEvent.click(within(mdblistCard()).getByRole('button', { name: /save/i }));

      await vi.waitFor(() => expect(onSetSetting).toHaveBeenCalledWith('mdblist.api_key', 'new-mdblist-key'));
    });
  });

  describe('Seerr card', () => {
    const withSeerr = (value: string, origin: 'config' | 'interface' = 'config'): SettingsField[] => [
      ...settings,
      { key: 'seerr.external_url', value, sensitive: false, origin, restart_required: false },
    ];

    const renderSection = (fields: SettingsField[], onSetSetting = vi.fn(), onClearSetting = vi.fn()) =>
      render(
        <I18nextProvider i18n={i18n}>
          <IntegrationsSection
            isExpanded
            settings={fields}
            loading={false}
            onSetSetting={onSetSetting}
            onClearSetting={onClearSetting}
          />
        </I18nextProvider>
      );

    const seerrCard = () => within(screen.getByText('Seerr').closest('.settings-panel') as HTMLElement);

    it('shows the address and what it is expected to be', () => {
      renderSection(withSeerr('https://seerr.example.com'));

      expect(seerrCard().getByDisplayValue('https://seerr.example.com')).toBeInTheDocument();
      expect(seerrCard().getByText(/your browser reaches it.*http:\/\/ or https:\/\//)).toBeInTheDocument();
    });

    it('saves the typed address, with no Test connection action', async () => {
      const onSetSetting = vi.fn().mockResolvedValue(undefined);
      renderSection(withSeerr(''), onSetSetting);
      const card = seerrCard();

      fireEvent.change(card.getByRole('textbox'), { target: { value: 'https://seerr.example.com' } });
      expect(card.queryByText('Test connection')).not.toBeInTheDocument();
      fireEvent.click(card.getByRole('button', { name: /save/i }));

      await vi.waitFor(() => expect(onSetSetting).toHaveBeenCalledWith('seerr.external_url', 'https://seerr.example.com'));
    });

    it('clears a stored address through onClearSetting', () => {
      const onClearSetting = vi.fn().mockResolvedValue(undefined);
      renderSection(withSeerr('https://seerr.example.com', 'interface'), vi.fn(), onClearSetting);

      fireEvent.click(seerrCard().getByRole('button', { name: /clear|reset|revert/i }));

      expect(onClearSetting).toHaveBeenCalledWith('seerr.external_url');
    });
  });
});
