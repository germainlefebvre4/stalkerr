import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EffectivePolicy, ScheduleWindow, ScheduleWindowInput, SettingsField } from '../types';
import { SettingsGroupCard } from './SettingsGroupCard';
import { BANDWIDTH_THROTTLE_FIELDS } from '../settingsFieldGroups';
import { ScheduleWindowDialog } from './ScheduleWindowDialog';
import { SettingsPanel } from './SettingsRow';

interface BandwidthScheduleSectionProps {
  isExpanded: boolean;
  settings: SettingsField[];
  onSetSetting: (key: string, value: unknown) => Promise<unknown>;
  onClearSetting: (key: string) => Promise<unknown>;
  windows: ScheduleWindow[];
  windowsLoading: boolean;
  onCreateWindow: (input: ScheduleWindowInput) => Promise<void>;
  onUpdateWindow: (id: number, input: ScheduleWindowInput) => Promise<void>;
  onDeleteWindow: (id: number) => Promise<void>;
  effectivePolicy: EffectivePolicy | null;
  onFetchEffectivePolicy: () => void;
  searchQuery?: string;
}

// Refresh interval for the effective-policy preview: the underlying policy
// can change purely from time passing (a schedule boundary) or from
// Jellyfin's playback state changing, neither of which is a user action on
// this page. See frontend-bandwidth-schedule-management's "Effective Policy
// Preview".
const EFFECTIVE_POLICY_REFRESH_MS = 15000;

const POLICY_BADGE_CLASS: Record<string, string> = {
  none: 'badge-success',
  throttle: 'badge-progress',
  stop: 'badge-failed',
};

// Configuration-page "Avancé" tab section grouping the weekly bandwidth
// schedule editor, the Jellyfin-throttle settings, and the effective-policy
// preview. See frontend-bandwidth-schedule-management.
export function BandwidthScheduleSection({
  isExpanded, settings, onSetSetting, onClearSetting,
  windows, windowsLoading, onCreateWindow, onUpdateWindow, onDeleteWindow,
  effectivePolicy, onFetchEffectivePolicy, searchQuery,
}: BandwidthScheduleSectionProps) {
  const { t } = useTranslation('settings');
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingWindow, setEditingWindow] = useState<ScheduleWindow | null>(null);

  useEffect(() => {
    if (!isExpanded) return;
    onFetchEffectivePolicy();
    const interval = setInterval(onFetchEffectivePolicy, EFFECTIVE_POLICY_REFRESH_MS);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isExpanded]);

  if (!isExpanded) return null;

  const query = (searchQuery ?? '').trim().toLowerCase();
  const matchesQuery = (label: string) => !query || label.toLowerCase().includes(query);

  const openCreate = () => {
    setEditingWindow(null);
    setIsDialogOpen(true);
  };

  const openEdit = (w: ScheduleWindow) => {
    setEditingWindow(w);
    setIsDialogOpen(true);
  };

  const handleDelete = (w: ScheduleWindow) => {
    if (!confirm(t('bandwidthSchedule.confirmDelete'))) return;
    onDeleteWindow(w.id);
  };

  const formatDays = (days: string[]) => days.map(d => t(`bandwidthSchedule.days.${d}`)).join(', ');

  return (
    <>
      {matchesQuery(t('bandwidthSchedule.throttleSettingsTitle')) && (
        <SettingsGroupCard
          title={t('bandwidthSchedule.throttleSettingsTitle')}
          fields={BANDWIDTH_THROTTLE_FIELDS.map(f => ({ ...f, label: t(`fields.bandwidthThrottle.${f.label}`) }))}
          settings={settings}
          onSetSetting={onSetSetting}
          onClearSetting={onClearSetting}
          searchQuery={searchQuery}
        />
      )}

      <SettingsPanel
        title={t('bandwidthSchedule.heading')}
        actions={<button onClick={openCreate} className="btn-primary">{t('bandwidthSchedule.createButton')}</button>}
      >
        <p className="settings-panel-subtitle">{t('bandwidthSchedule.subtitle')}</p>

        {effectivePolicy && (
          <div className="settings-policy">
            <span>{t('bandwidthSchedule.effectivePolicyLabel')}</span>
            <span className={`badge badge--dot ${POLICY_BADGE_CLASS[effectivePolicy.action] ?? 'badge-neutral'}`}>
              {t(`bandwidthSchedule.actions.${effectivePolicy.action}`)}
            </span>
            {effectivePolicy.action !== 'none' && (
              <small>
                {[
                  effectivePolicy.schedule_action !== 'none' ? t('bandwidthSchedule.contributingSchedule') : null,
                  effectivePolicy.jellyfin_action !== 'none' ? t('bandwidthSchedule.contributingJellyfin') : null,
                ].filter(Boolean).join(', ')}
              </small>
            )}
          </div>
        )}

        {windowsLoading && windows.length === 0 ? (
          <div className="arr-state">{t('loading')}</div>
        ) : windows.length === 0 ? (
          <div className="arr-state">{t('bandwidthSchedule.emptyTitle')}</div>
        ) : (
          windows.map(w => (
            <div key={w.id} className="settings-item">
              <div className="settings-item-main">
                <h4>{formatDays(w.days_of_week)}</h4>
                <span className="settings-item-sub tabular">
                  {w.start_time} → {w.end_time}
                  {w.end_time <= w.start_time && (
                    <span className="badge badge--dot badge-progress">{t('bandwidthSchedule.overnightBadge')}</span>
                  )}
                </span>
              </div>
              <span className={`badge badge--dot ${POLICY_BADGE_CLASS[w.action] ?? 'badge-neutral'}`}>
                {t(`bandwidthSchedule.actions.${w.action}`)}
              </span>
              <div className="settings-item-actions">
                <button onClick={() => openEdit(w)} className="btn-secondary">{t('bandwidthSchedule.edit')}</button>
                <button onClick={() => handleDelete(w)} className="btn-danger">{t('bandwidthSchedule.delete')}</button>
              </div>
            </div>
          ))
        )}
      </SettingsPanel>

      <ScheduleWindowDialog
        isOpen={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        window={editingWindow}
        onSubmit={async input => {
          if (editingWindow) {
            await onUpdateWindow(editingWindow.id, input);
          } else {
            await onCreateWindow(input);
          }
        }}
      />
    </>
  );
}
