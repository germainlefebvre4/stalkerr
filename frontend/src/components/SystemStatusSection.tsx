import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useSystemStatus } from '../hooks/useSystemStatus';
import { SettingsPanel, SettingsRow } from './SettingsRow';
import { ServiceStatus, ServiceStatusState, DiskUsageEntry } from '../types';

interface SystemStatusSectionProps {
  isExpanded: boolean;
}

const BADGE_CLASS: Record<ServiceStatusState, string> = {
  ok: 'badge-success',
  ko: 'badge-failed',
  not_configured: 'badge-pending',
};

function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  const exp = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, exp);
  return `${exp === 0 ? value : value.toFixed(1)} ${units[exp]}`;
}

function ServiceRow({ label, status, t }: { label: string; status: ServiceStatus; t: (key: string) => string }) {
  return (
    <div className="settings-row">
      <div className="settings-row-label"><span className="settings-row-title"><span>{label}</span></span></div>
      <div className="settings-row-control">
        {status.status === 'ko' && status.reason && (
          <small className="settings-row-hint">{t(`systemStatus.reasons.${status.reason}`)}</small>
        )}
        <span className={`badge badge--dot ${BADGE_CLASS[status.status]}`}>{t(`systemStatus.states.${status.status}`)}</span>
      </div>
    </div>
  );
}

function DiskUsageRow({ entry, t }: { entry: DiskUsageEntry; t: (key: string) => string }) {
  return (
    <div className="settings-row">
      <div className="settings-row-label">
        <span className="settings-row-title settings-value-wrap"><span>{entry.paths.join(', ')}</span></span>
        {entry.unavailable || entry.total == null || entry.available == null ? (
          <small className="settings-row-hint is-error">{t(`systemStatus.reasons.${entry.reason || 'unavailable'}`)}</small>
        ) : (
          <small className="settings-row-hint tabular">
            {t('systemStatus.disk.used')}: {formatBytes(entry.total - entry.available)} / {formatBytes(entry.total)}
            {' '}({formatBytes(entry.available)} {t('systemStatus.disk.available')})
          </small>
        )}
      </div>
    </div>
  );
}

// Content for the Configuration page's "Système" tab. Fetches only while
// active: no request before the tab's first activation, and a fresh one on
// every re-activation.
export function SystemStatusSection({ isExpanded }: SystemStatusSectionProps) {
  const { t } = useTranslation('dialogs');
  const { status, loading, error, fetchStatus } = useSystemStatus();

  useEffect(() => {
    if (!isExpanded) return;
    void Promise.resolve().then(fetchStatus);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isExpanded]);

  if (!isExpanded) return null;

  return (
    <div className="settings-stack">
      {loading && <div className="arr-state">{t('systemStatus.loading')}</div>}

      {error && !loading && <div className="arr-panel-error" role="alert">{t('systemStatus.error')}</div>}

      {status && !loading && (
        <>
          <SettingsPanel title={t('systemStatus.health.title')}>
            <ServiceRow label={t('systemStatus.rows.database')} status={status.database} t={t} />
            <ServiceRow label={t('systemStatus.rows.radarr')} status={status.radarr} t={t} />
            <ServiceRow label={t('systemStatus.rows.sonarr')} status={status.sonarr} t={t} />
            <ServiceRow label={t('systemStatus.rows.tmdb')} status={status.tmdb} t={t} />
          </SettingsPanel>

          <SettingsPanel title={t('systemStatus.disk.title')}>
            {status.disk.length === 0 ? (
              <div className="arr-state">{t('systemStatus.disk.empty')}</div>
            ) : (
              status.disk.map((entry, i) => <DiskUsageRow key={i} entry={entry} t={t} />)
            )}
          </SettingsPanel>

          <SettingsPanel title={t('systemStatus.build.title')}>
            <SettingsRow label={t('systemStatus.build.version')}><span className="tabular">{status.version}</span></SettingsRow>
            <SettingsRow label={t('systemStatus.build.commit')}><span className="tabular">{status.commit}</span></SettingsRow>
            <SettingsRow label={t('systemStatus.build.date')}><span className="tabular">{status.date}</span></SettingsRow>
          </SettingsPanel>
        </>
      )}

      <div className="settings-footer">
        <button onClick={fetchStatus} disabled={loading} className="btn-secondary">{t('systemStatus.refresh')}</button>
      </div>
    </div>
  );
}
