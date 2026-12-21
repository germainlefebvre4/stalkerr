import { useTranslation } from 'react-i18next';
import { SettingsField } from '../types';
import { RADARR_FIELDS, SONARR_FIELDS, TMDB_FIELDS, MDBLIST_FIELDS, JELLYFIN_FIELDS } from '../settingsFieldGroups';
import radarrIcon from '../assets/icons/radarr.svg';
import sonarrIcon from '../assets/icons/sonarr.svg';
import { SettingsGroupCard, SettingsGroupFieldSpec } from './SettingsGroupCard';

interface IntegrationsSectionProps {
  isExpanded: boolean;
  settings: SettingsField[];
  loading: boolean;
  onSetSetting: (key: string, value: unknown) => Promise<unknown>;
  onClearSetting: (key: string) => Promise<unknown>;
  searchQuery?: string;
}

// Renders the Radarr/Sonarr/TMDB/MDBList/Jellyfin field groups as cards under the
// "Intégrations" tab. See the Settings Field Layout requirement.
export function IntegrationsSection({
  isExpanded, settings, loading, onSetSetting, onClearSetting, searchQuery,
}: IntegrationsSectionProps) {
  const { t } = useTranslation('settings');

  if (!isExpanded) return null;

  if (loading && settings.length === 0) {
    return <div className="arr-state">{t('loading')}</div>;
  }

  const localizedFields = (fields: SettingsGroupFieldSpec[]) =>
    fields.map(f => ({ ...f, label: t(`fields.${f.label}`) }));

  return (
    <div className="settings-stack">
      <SettingsGroupCard
        title={t('groups.radarr')}
        icon={radarrIcon}
        fields={localizedFields(RADARR_FIELDS)}
        settings={settings}
        onSetSetting={onSetSetting}
        onClearSetting={onClearSetting}
        searchQuery={searchQuery}
        testConfig={{ service: 'radarr', urlKey: 'radarr.url', apiKeyKey: 'radarr.api_key' }}
      />
      <SettingsGroupCard
        title={t('groups.sonarr')}
        icon={sonarrIcon}
        fields={localizedFields(SONARR_FIELDS)}
        settings={settings}
        onSetSetting={onSetSetting}
        onClearSetting={onClearSetting}
        searchQuery={searchQuery}
        testConfig={{ service: 'sonarr', urlKey: 'sonarr.url', apiKeyKey: 'sonarr.api_key' }}
      />
      <SettingsGroupCard
        title={t('groups.tmdb')}
        fields={localizedFields(TMDB_FIELDS)}
        settings={settings}
        onSetSetting={onSetSetting}
        onClearSetting={onClearSetting}
        searchQuery={searchQuery}
      />
      {/* No testConfig: there is no MDBList connectivity test. */}
      <SettingsGroupCard
        title={t('groups.mdblist')}
        description={t('groupDescriptions.mdblist')}
        fields={localizedFields(MDBLIST_FIELDS)}
        settings={settings}
        onSetSetting={onSetSetting}
        onClearSetting={onClearSetting}
        searchQuery={searchQuery}
      />
      <SettingsGroupCard
        title={t('groups.jellyfin')}
        fields={localizedFields(JELLYFIN_FIELDS)}
        settings={settings}
        onSetSetting={onSetSetting}
        onClearSetting={onClearSetting}
        searchQuery={searchQuery}
        testConfig={{ service: 'jellyfin', urlKey: 'jellyfin.url', apiKeyKey: 'jellyfin.api_key' }}
      />
    </div>
  );
}
