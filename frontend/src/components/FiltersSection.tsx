import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FilterConfig, FilterOriginEntry, M3uSource, FilterTestTarget } from '../types';
import { FilterTestDrawer } from './FilterTestDrawer';
import { SettingsPanel } from './SettingsRow';

interface FiltersSectionProps {
  isExpanded: boolean;
  filters: FilterConfig[];
  filterOrigin: FilterOriginEntry[];
  filtersLoading: boolean;
  onDeleteFilter: (id: number) => void;
  onOpenCreate: () => void;
  sources: M3uSource[];
  searchQuery?: string;
}

const ATTRIBUTES = ['group_title', 'tvg_name'] as const;

function joinPatterns(patterns: string[]): string {
  return patterns.join(', ');
}

// The "Filtres" section within the Configuration page's "Contenu" tab: one
// block per attribute (Group Title, TVG Name) showing the origin config.yml
// patterns alongside the active runtime override, if any. See the Filters
// List View requirement in frontend-filters-management.
export function FiltersSection({
  isExpanded,
  filters,
  filterOrigin,
  filtersLoading,
  onDeleteFilter,
  onOpenCreate,
  sources,
  searchQuery,
}: FiltersSectionProps) {
  const { t } = useTranslation('filters');
  const [testTarget, setTestTarget] = useState<FilterTestTarget | null>(null);

  if (!isExpanded) return null;

  const attributeLabel = (attribute: string) => (attribute === 'group_title' ? t('groupTitleLabel') : t('tvgNameLabel'));

  const query = (searchQuery ?? '').trim().toLowerCase();
  const groups = ATTRIBUTES
    .map(attribute => ({
      attribute,
      origin: filterOrigin.find(o => o.attribute === attribute),
      override: filters.find(f => f.attribute === attribute),
    }))
    .filter(group => {
      if (!query) return true;
      const label = attributeLabel(group.attribute).toLowerCase();
      return label.includes(query) || (group.override?.name.toLowerCase().includes(query) ?? false);
    });

  const testSingle = (attribute: 'group_title' | 'tvg_name', includePatterns: string, excludePatterns: string, isOverride: boolean) => {
    setTestTarget({
      mode: 'single',
      attribute,
      includePatterns,
      excludePatterns,
      label: t(isOverride ? 'dryRun.titleOverride' : 'dryRun.titleOrigin', { attribute: attributeLabel(attribute) }),
    });
  };

  // Resolves each attribute's effective patterns - the active override if
  // one exists, otherwise the origin config.yml patterns - the same
  // resolution already used per card above.
  const effectivePatterns = (attribute: 'group_title' | 'tvg_name') => {
    const override = filters.find(f => f.attribute === attribute);
    if (override) {
      return { include: override.include_patterns || '', exclude: override.exclude_patterns || '' };
    }
    const origin = filterOrigin.find(o => o.attribute === attribute);
    return {
      include: origin ? joinPatterns(origin.include_patterns) : '',
      exclude: origin ? joinPatterns(origin.exclude_patterns) : '',
    };
  };

  const testAll = () => {
    const groupTitle = effectivePatterns('group_title');
    const tvgName = effectivePatterns('tvg_name');
    setTestTarget({
      mode: 'combined',
      groupTitleInclude: groupTitle.include,
      groupTitleExclude: groupTitle.exclude,
      tvgNameInclude: tvgName.include,
      tvgNameExclude: tvgName.exclude,
      label: t('dryRun.titleCombined'),
    });
  };

  const patternLines = (include: string, exclude: string) => (
    <>
      <div className="settings-pattern">
        <span className="settings-pattern-key">{t('include')}</span>
        <code>{include}</code>
      </div>
      <div className="settings-pattern">
        <span className="settings-pattern-key">{t('exclude')}</span>
        <code>{exclude}</code>
      </div>
    </>
  );

  return (
    <SettingsPanel
      title={t('heading')}
      actions={(
        <>
          <button onClick={testAll} className="btn-secondary">{t('dryRun.testAllButton')}</button>
          <button onClick={onOpenCreate} className="btn-primary">{t('configureButton')}</button>
        </>
      )}
    >
      <p className="settings-panel-subtitle">{t('subtitle')}</p>

      {filtersLoading && filterOrigin.length === 0 ? (
        <div className="arr-state">{t('loading')}</div>
      ) : (
        groups.map(({ attribute, origin, override }) => {
          const originInclude = origin && origin.include_patterns.length > 0 ? joinPatterns(origin.include_patterns) : t('includeAll');
          const originExclude = origin && origin.exclude_patterns.length > 0 ? joinPatterns(origin.exclude_patterns) : t('excludeNone');
          return (
            <div key={attribute} className="settings-attribute">
              <div className="settings-item">
              <div className="settings-item-main">
                <h4>{attributeLabel(attribute)}</h4>
                {patternLines(originInclude, originExclude)}
              </div>
              <span className="badge badge--dot badge-neutral">{t('originLabel')}</span>
              <div className="settings-item-actions">
                <button
                  type="button"
                  onClick={() => testSingle(attribute, origin ? joinPatterns(origin.include_patterns) : '', origin ? joinPatterns(origin.exclude_patterns) : '', false)}
                  className="btn-secondary"
                >
                  {t('dryRun.testButton')}
                </button>
              </div>
              </div>

              {override && (
                <div className="settings-item settings-item--override">
                  <div className="settings-item-main settings-item-main--override">
                    <h4>{override.name}</h4>
                    {patternLines(override.include_patterns || t('includeAll'), override.exclude_patterns || t('excludeNone'))}
                  </div>
                  <span className="badge badge--dot badge-progress">{t('overrideLabel')}</span>
                  <div className="settings-item-actions">
                    <button
                      type="button"
                      onClick={() => testSingle(attribute, override.include_patterns || '', override.exclude_patterns || '', true)}
                      className="btn-secondary"
                    >
                      {t('dryRun.testButton')}
                    </button>
                    <button onClick={() => onDeleteFilter(override.id)} className="btn-danger" title={t('deleteTitle')}>
                      {t('delete')}
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })
      )}

      <FilterTestDrawer
        target={testTarget}
        onOpenChange={(open) => { if (!open) setTestTarget(null); }}
        sources={sources}
      />
    </SettingsPanel>
  );
}
