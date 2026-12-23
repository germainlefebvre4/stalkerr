import * as Tabs from '@radix-ui/react-tabs';
import { useTranslation } from 'react-i18next';
import { SlidersHorizontal } from 'lucide-react';
import { BrandMark } from './BrandMark';
import { NAV_ITEMS } from './navigation';
import type { ApiHealth } from '../hooks/useApiHealth';

interface SidebarProps {
  activeTab: string;
  settingsActive: boolean;
  onOpenSettings: () => void;
  /** A section was clicked, the current one included. */
  onSelect?: () => void;
  errorCount: number;
  health: ApiHealth;
}

// Left navigation rail, rendered at >= 768px inside the app's `Tabs.Root`, so
// the vertical `Tabs.List` keeps roving tabindex and drives the same active
// tab state as before.
export function Sidebar({ activeTab, settingsActive, onOpenSettings, onSelect, errorCount, health }: SidebarProps) {
  const { t } = useTranslation();

  return (
    <aside className="rail">
      <div className="rail-brand">
        <BrandMark />
        <span className="rail-brand-name">{t('app.name')}</span>
      </div>

      <nav aria-label={t('app.navigation')}>
        <Tabs.List className="rail-list" aria-orientation="vertical">
          {NAV_ITEMS.map(({ value, labelKey, icon: Icon }) => {
            const isCurrent = !settingsActive && activeTab === value;
            return (
              <Tabs.Trigger
                key={value}
                value={value}
                className="rail-item"
                aria-current={isCurrent ? 'page' : undefined}
                onClick={onSelect}
              >
                <Icon size={18} aria-hidden="true" />
                <span className="rail-item-label">{t(labelKey)}</span>
                {value === 'errors' && errorCount > 0 && (
                  <span className="rail-badge tabular" aria-label={t('app.errorCount', { count: errorCount })}>
                    {errorCount > 99 ? '99+' : errorCount}
                  </span>
                )}
              </Tabs.Trigger>
            );
          })}
        </Tabs.List>
      </nav>

      <div className="rail-footer">
        <button
          type="button"
          className="rail-item"
          aria-label={t('settings:trigger')}
          aria-current={settingsActive ? 'page' : undefined}
          onClick={onOpenSettings}
        >
          <SlidersHorizontal size={18} aria-hidden="true" />
          <span className="rail-item-label">{t('settings:trigger')}</span>
        </button>
        <div className="rail-meta">
          <span className="rail-health" data-health={health} role="status">
            <span className="rail-health-led" aria-hidden="true" />
            {t(`apiStatus.${health}`)}
          </span>
          <span className="rail-version tabular">v{__APP_VERSION__}</span>
        </div>
      </div>
    </aside>
  );
}
