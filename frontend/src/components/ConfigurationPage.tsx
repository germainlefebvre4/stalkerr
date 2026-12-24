import { useEffect, useState } from 'react';
import * as Tabs from '@radix-ui/react-tabs';
import { Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ThemePreference } from '../hooks/useTheme';
import { useIsMobile } from '../hooks/useMediaQuery';
import { useAppSettings } from '../hooks/useAppSettings';
import { useM3uSources } from '../hooks/useM3uSources';
import { useBandwidthSchedule } from '../hooks/useBandwidthSchedule';
import type { PlaylistDisplay } from '../hooks/usePlaylistDisplay';
import { useURLState, URLStateSchema } from '../hooks/useURLState';
import { ToggleSwitch } from './ToggleSwitch';
import { SettingsPanel, SettingsRow } from './SettingsRow';
import { SystemStatusSection } from './SystemStatusSection';
import { FiltersSection } from './FiltersSection';
import { IntegrationsSection } from './IntegrationsSection';
import { NotificationsSection } from './NotificationsSection';
import { AdvancedSection } from './AdvancedSection';
import { M3uSourcesSection } from './M3uSourcesSection';
import { FilterConfig, FilterOriginEntry } from '../types';
import { INTEGRATIONS_SETTINGS_KEYS, NOTIFICATIONS_SETTINGS_KEYS, ADVANCED_SETTINGS_KEYS } from '../settingsFieldGroups';

const LANGUAGES: { code: 'en' | 'fr'; labelKey: string }[] = [
  { code: 'en', labelKey: 'language.en' },
  { code: 'fr', labelKey: 'language.fr' },
];

const PLAYLIST_LIMIT_OPTIONS = [10, 50, 100];

const REPOSITORY_URL = 'https://github.com/germainlefebvre4/Stalkeer';

function GithubIcon({ size = 14 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
    </svg>
  );
}

const SETTINGS_TAB_IDS = ['general', 'integrations', 'content', 'notifications', 'advanced', 'system'] as const;
type SettingsTabId = typeof SETTINGS_TAB_IDS[number];

const SETTINGS_TAB_STORAGE_KEY = 'stalkeer_configuration_tab';

function isSettingsTabId(value: string | null): value is SettingsTabId {
  return !!value && (SETTINGS_TAB_IDS as readonly string[]).includes(value);
}

// Precedence: URL `settingsTab` param > `stalkeer_configuration_tab`
// localStorage > "general". See the Configuration Page Container requirement.
function readInitialSettingsTab(): SettingsTabId {
  const urlTab = new URLSearchParams(window.location.search).get('settingsTab');
  if (isSettingsTabId(urlTab)) return urlTab;

  const storedTab = localStorage.getItem(SETTINGS_TAB_STORAGE_KEY);
  if (isSettingsTabId(storedTab)) return storedTab;

  return 'general';
}

const SETTINGS_TAB_URL_SCHEMA = {
  settingsTab: {
    default: 'general' as SettingsTabId,
    parse: (raw: string) => raw as SettingsTabId,
    serialize: (v: SettingsTabId) => v,
    isValid: isSettingsTabId,
  },
} satisfies URLStateSchema;

const THEME_OPTIONS: { value: ThemePreference; labelKey: string }[] = [
  { value: 'dark', labelKey: 'appearance.themeDark' },
  { value: 'light', labelKey: 'appearance.themeLight' },
  { value: 'system', labelKey: 'appearance.themeSystem' },
];

export interface ConfigurationPageProps {
  onBack: () => void;

  themePreference: ThemePreference;
  onSetThemePreference: (preference: ThemePreference) => void;
  reduceMotion: boolean;
  onSetReduceMotion: (value: boolean) => void;

  startupTab: string;
  onSetStartupTab: (tab: string) => void;
  tabOptions: { value: string; label: string }[];

  playlistLimit: number;
  onSetPlaylistLimit: (limit: number) => void;
  playlistDisplay: PlaylistDisplay;
  onSetPlaylistDisplay: (display: PlaylistDisplay) => void;
  playlistView: 'items' | 'grouped';
  onSetPlaylistView: (view: 'items' | 'grouped') => void;

  filters: FilterConfig[];
  filterOrigin: FilterOriginEntry[];
  filtersLoading: boolean;
  onFetchFilters: () => void;
  onDeleteFilter: (id: number) => void;
  onOpenCreateFilter: () => void;
}

// A dedicated Configuration page, reachable from the header's settings icon,
// distinct from the Home/Downloads/Playlist/Logs tabs, organized into six
// tabs (Général, Intégrations, Contenu, Notifications, Avancé, Système). See
// frontend-configuration-page and frontend-app-settings-management.
export function ConfigurationPage({
  onBack,
  themePreference,
  onSetThemePreference,
  reduceMotion,
  onSetReduceMotion,
  startupTab,
  onSetStartupTab,
  tabOptions,
  playlistLimit,
  onSetPlaylistLimit,
  playlistDisplay,
  onSetPlaylistDisplay,
  playlistView,
  onSetPlaylistView,
  filters,
  filterOrigin,
  filtersLoading,
  onFetchFilters,
  onDeleteFilter,
  onOpenCreateFilter,
}: ConfigurationPageProps) {
  const { t, i18n } = useTranslation('settings');
  const activeLanguage = i18n.language.startsWith('fr') ? 'fr' : 'en';
  const isMobile = useIsMobile();

  const [activeSettingsTab, setActiveSettingsTabState] = useState<SettingsTabId>(readInitialSettingsTab);
  const [, patchSettingsTabURL] = useURLState(SETTINGS_TAB_URL_SCHEMA);
  const [searchQuery, setSearchQuery] = useState('');

  const setActiveSettingsTab = (tabId: SettingsTabId) => {
    setActiveSettingsTabState(tabId);
    localStorage.setItem(SETTINGS_TAB_STORAGE_KEY, tabId);
    patchSettingsTabURL({ settingsTab: tabId });
  };

  const { settings, loading: settingsLoading, fetchSettings, setSetting, clearSetting } = useAppSettings();
  const {
    sources, originNames, loading: sourcesLoading, fetchSources, createSource, updateSource, deleteSource,
  } = useM3uSources();
  const {
    windows: scheduleWindows, loading: scheduleWindowsLoading, fetchWindows: fetchScheduleWindows,
    createWindow: createScheduleWindow, updateWindow: updateScheduleWindow, deleteWindow: deleteScheduleWindow,
    effectivePolicy, fetchEffectivePolicy,
  } = useBandwidthSchedule();

  // Prefetch settings, M3U sources (+ origin), and filters (+ origin) once
  // on mount - independently of which tab is initially active and of
  // useSystemStatus (which stays fetch-on-tab-activation-only) - so the
  // summary banner and per-tab badges below are accurate as soon as the
  // page opens. See the "Prefetch enough to make the summary banner true on
  // open" design decision.
  useEffect(() => {
    fetchSettings();
    fetchSources();
    onFetchFilters();
    fetchScheduleWindows();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isOverridden = (key: string) => settings.some(f => f.key === key && f.origin === 'interface');
  const isRestartRequiredOverride = (key: string) => settings.some(f => f.key === key && f.origin === 'interface' && f.restart_required);

  const integrationsOverrideCount = INTEGRATIONS_SETTINGS_KEYS.filter(isOverridden).length;
  const integrationsRestartRequired = INTEGRATIONS_SETTINGS_KEYS.some(isRestartRequiredOverride);

  const notificationsOverrideCount = NOTIFICATIONS_SETTINGS_KEYS.filter(isOverridden).length;
  const notificationsRestartRequired = NOTIFICATIONS_SETTINGS_KEYS.some(isRestartRequiredOverride);

  const advancedOverrideCount = ADVANCED_SETTINGS_KEYS.filter(isOverridden).length + scheduleWindows.length;
  const advancedRestartRequired = ADVANCED_SETTINGS_KEYS.some(isRestartRequiredOverride);

  const m3uOverrideCount = sources.filter(s => s.is_runtime).length;
  const filtersOverrideCount = filters.length;
  const contentOverrideCount = m3uOverrideCount + filtersOverrideCount;

  const settingsOverrideCount = settings.filter(f => f.origin === 'interface').length;
  const totalOverrideCount = settingsOverrideCount + contentOverrideCount + scheduleWindows.length;
  const restartRequiredCount = settings.filter(f => f.origin === 'interface' && f.restart_required).length;

  const query = searchQuery.trim().toLowerCase();
  const matchesQuery = (label: string) => !query || label.toLowerCase().includes(query);

  const appearanceRows = [
    {
      label: t('appearance.themeLabel'),
      node: (
        <SettingsRow key="theme" label={t('appearance.themeLabel')} labelId="settings-theme-label">
          <div className="segmented" role="radiogroup" aria-labelledby="settings-theme-label">
            {THEME_OPTIONS.map(({ value, labelKey }) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={themePreference === value}
                className="segmented-option"
                data-state={themePreference === value ? 'active' : 'inactive'}
                onClick={() => onSetThemePreference(value)}
              >
                {t(labelKey)}
              </button>
            ))}
          </div>
        </SettingsRow>
      ),
    },
    {
      label: t('appearance.reduceMotionLabel'),
      node: (
        <SettingsRow key="reduceMotion" label={t('appearance.reduceMotionLabel')}>
          <ToggleSwitch checked={reduceMotion} onChange={onSetReduceMotion} ariaLabel={t('appearance.reduceMotionLabel')} />
        </SettingsRow>
      ),
    },
  ].filter(f => matchesQuery(f.label));

  const languageRows = [
    {
      label: t('language.label'),
      node: (
        <SettingsRow key="language" label={t('language.label')} htmlFor="settings-language-select">
          <select
            id="settings-language-select"
            className="custom-select"
            value={activeLanguage}
            onChange={e => i18n.changeLanguage(e.target.value)}
          >
            {LANGUAGES.map(({ code, labelKey }) => (
              <option key={code} value={code}>{t(labelKey)}</option>
            ))}
          </select>
        </SettingsRow>
      ),
    },
  ].filter(f => matchesQuery(f.label));

  const preferencesRows = [
    {
      label: t('preferences.startupTabLabel'),
      node: (
        <SettingsRow key="startupTab" label={t('preferences.startupTabLabel')} htmlFor="settings-startup-tab-select" hint={t('preferences.startupTabHint')}>
          <select
            id="settings-startup-tab-select"
            className="custom-select"
            value={startupTab}
            onChange={e => onSetStartupTab(e.target.value)}
          >
            {tabOptions.map(({ value, label }) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </SettingsRow>
      ),
    },
    {
      label: t('preferences.playlistPageSizeLabel'),
      node: (
        <SettingsRow key="playlistLimit" label={t('preferences.playlistPageSizeLabel')} htmlFor="settings-playlist-limit-select">
          <select
            id="settings-playlist-limit-select"
            className="custom-select"
            value={playlistLimit}
            onChange={e => onSetPlaylistLimit(Number(e.target.value))}
          >
            {PLAYLIST_LIMIT_OPTIONS.map(limit => (
              <option key={limit} value={limit}>{limit}</option>
            ))}
          </select>
        </SettingsRow>
      ),
    },
    {
      label: t('preferences.playlistDisplayLabel'),
      node: (
        <SettingsRow key="playlistDisplay" label={t('preferences.playlistDisplayLabel')} labelId="settings-playlist-display-label">
          <div className="segmented" role="radiogroup" aria-labelledby="settings-playlist-display-label">
            {(['list', 'album'] as const).map(display => (
              <button
                key={display}
                type="button"
                role="radio"
                aria-checked={playlistDisplay === display}
                className="segmented-option"
                data-state={playlistDisplay === display ? 'active' : 'inactive'}
                onClick={() => onSetPlaylistDisplay(display)}
              >
                {t(`playlist:controls.display.${display}`)}
              </button>
            ))}
          </div>
        </SettingsRow>
      ),
    },
    {
      label: t('preferences.playlistTitlesLabel'),
      node: (
        <SettingsRow key="playlistView" label={t('preferences.playlistTitlesLabel')} labelId="settings-playlist-view-label">
          <div className="segmented" role="radiogroup" aria-labelledby="settings-playlist-view-label">
            {(['items', 'grouped'] as const).map(view => (
              <button
                key={view}
                type="button"
                role="radio"
                aria-checked={playlistView === view}
                className="segmented-option"
                data-state={playlistView === view ? 'active' : 'inactive'}
                onClick={() => onSetPlaylistView(view)}
              >
                {t(view === 'items' ? 'playlist:controls.titles.loose' : 'playlist:controls.titles.bySeries')}
              </button>
            ))}
          </div>
        </SettingsRow>
      ),
    },
  ].filter(f => matchesQuery(f.label));

  const renderTabBadge = (count: number, restartRequired: boolean) => (
    <>
      {count > 0 && <span className="settings-tab-badge">{count}</span>}
      {restartRequired && (
        <span className="settings-tab-restart-dot" title={t('restartRequired.label')}>
          <span className="sr-only">{t('restartRequired.label')}</span>
        </span>
      )}
    </>
  );

  // Mirrors renderTabBadge's "no badge when zero / no marker when not
  // restart-required" logic, serialized to text since a native <option>
  // can't render a chip.
  const buildTabOptionLabel = (label: string, count: number, restartRequired: boolean) =>
    `${label}${count > 0 ? ` (${count})` : ''}${restartRequired ? ` – ${t('restartRequired.label')}` : ''}`;

  const settingsTabs: { id: SettingsTabId; label: string; count: number; restartRequired: boolean }[] = [
    { id: 'general', label: t('tabs.general'), count: 0, restartRequired: false },
    { id: 'integrations', label: t('tabs.integrations'), count: integrationsOverrideCount, restartRequired: integrationsRestartRequired },
    { id: 'content', label: t('tabs.content'), count: contentOverrideCount, restartRequired: false },
    { id: 'notifications', label: t('tabs.notifications'), count: notificationsOverrideCount, restartRequired: notificationsRestartRequired },
    { id: 'advanced', label: t('tabs.advanced'), count: advancedOverrideCount, restartRequired: advancedRestartRequired },
    { id: 'system', label: t('tabs.system'), count: 0, restartRequired: false },
  ];

  return (
    <div className="configuration-page">
      <div className="configuration-page-content">
        <header className="arr-header">
          <div>
            <h2 className="arr-title">{t('title')}</h2>
            <p className="arr-subtitle">{t('subtitle')}</p>
          </div>
          <button type="button" className="btn-secondary" onClick={onBack}>{t('close')}</button>
        </header>

        <div className="settings-summary">
          <span className={`badge badge--dot ${totalOverrideCount === 0 ? 'badge-neutral' : 'badge-progress'}`}>
            {totalOverrideCount === 0
              ? t('overview.noOverrides')
              : t('overview.totalOverrides', { count: totalOverrideCount })}
          </span>
          {restartRequiredCount > 0 && (
            <span className="badge badge--dot badge-warning">{t('overview.restartRequired', { count: restartRequiredCount })}</span>
          )}
        </div>

        <label className="arr-search settings-search">
          <Search size={16} aria-hidden="true" />
          <input
            type="text"
            placeholder={t('search.placeholder')}
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            aria-label={t('search.placeholder')}
          />
        </label>

        <Tabs.Root value={activeSettingsTab} onValueChange={v => setActiveSettingsTab(v as SettingsTabId)}>
          {isMobile ? (
            <select
              className="custom-select settings-tabs-select"
              aria-label={t('tabs.selectLabel')}
              value={activeSettingsTab}
              onChange={e => setActiveSettingsTab(e.target.value as SettingsTabId)}
            >
              {settingsTabs.map(({ id, label, count, restartRequired }) => (
                <option key={id} value={id}>{buildTabOptionLabel(label, count, restartRequired)}</option>
              ))}
            </select>
          ) : (
            <Tabs.List className="segmented settings-tabs-list">
              {settingsTabs.map(({ id, label, count, restartRequired }) => (
                <Tabs.Trigger key={id} value={id} className="segmented-option">
                  {label}
                  {renderTabBadge(count, restartRequired)}
                </Tabs.Trigger>
              ))}
            </Tabs.List>
          )}

          <Tabs.Content value="general" className="settings-tab-panel">
            <div className="settings-stack">
              {appearanceRows.length > 0 && (
                <SettingsPanel title={t('sections.appearance')}>{appearanceRows.map(f => f.node)}</SettingsPanel>
              )}
              {languageRows.length > 0 && (
                <SettingsPanel title={t('sections.language')}>{languageRows.map(f => f.node)}</SettingsPanel>
              )}
              {preferencesRows.length > 0 && (
                <SettingsPanel title={t('sections.preferences')}>{preferencesRows.map(f => f.node)}</SettingsPanel>
              )}
            </div>
          </Tabs.Content>

          <Tabs.Content value="integrations" className="settings-tab-panel">
            <IntegrationsSection
              isExpanded={activeSettingsTab === 'integrations'}
              settings={settings}
              loading={settingsLoading}
              onSetSetting={setSetting}
              onClearSetting={clearSetting}
              searchQuery={searchQuery}
            />
          </Tabs.Content>

          <Tabs.Content value="content" className="settings-tab-panel">
            <div className="settings-stack">
              <FiltersSection
                isExpanded={activeSettingsTab === 'content'}
                filters={filters}
                filterOrigin={filterOrigin}
                filtersLoading={filtersLoading}
                onDeleteFilter={onDeleteFilter}
                onOpenCreate={onOpenCreateFilter}
                sources={sources}
                searchQuery={searchQuery}
              />
              <M3uSourcesSection
                isExpanded={activeSettingsTab === 'content'}
                sources={sources}
                originNames={originNames}
                loading={sourcesLoading}
                onCreate={createSource}
                onUpdate={updateSource}
                onDelete={deleteSource}
                searchQuery={searchQuery}
              />
            </div>
          </Tabs.Content>

          <Tabs.Content value="notifications" className="settings-tab-panel">
            <NotificationsSection
              isExpanded={activeSettingsTab === 'notifications'}
              settings={settings}
              loading={settingsLoading}
              onSetSetting={setSetting}
              onClearSetting={clearSetting}
              searchQuery={searchQuery}
            />
          </Tabs.Content>

          <Tabs.Content value="advanced" className="settings-tab-panel">
            <AdvancedSection
              isExpanded={activeSettingsTab === 'advanced'}
              settings={settings}
              loading={settingsLoading}
              onSetSetting={setSetting}
              onClearSetting={clearSetting}
              searchQuery={searchQuery}
              scheduleWindows={scheduleWindows}
              scheduleWindowsLoading={scheduleWindowsLoading}
              onCreateScheduleWindow={createScheduleWindow}
              onUpdateScheduleWindow={updateScheduleWindow}
              onDeleteScheduleWindow={deleteScheduleWindow}
              effectivePolicy={effectivePolicy}
              onFetchEffectivePolicy={fetchEffectivePolicy}
            />
          </Tabs.Content>

          <Tabs.Content value="system" className="settings-tab-panel">
            <div className="settings-stack">
              <SystemStatusSection isExpanded={activeSettingsTab === 'system'} />

              {matchesQuery(t('sections.about')) && (
                <SettingsPanel title={t('sections.about')}>
                  <SettingsRow label={t('about.appName')}>
                    <a href={REPOSITORY_URL} target="_blank" rel="noopener noreferrer" className="btn-secondary settings-link-btn">
                      <GithubIcon size={14} />
                      {t('about.repositoryLink')}
                    </a>
                  </SettingsRow>
                </SettingsPanel>
              )}
            </div>
          </Tabs.Content>
        </Tabs.Root>
      </div>
    </div>
  );
}
