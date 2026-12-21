import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { M3uSource, M3uSourceInput } from '../types';
import { M3uSourceDialog } from './M3uSourceDialog';
import { SettingsPanel } from './SettingsRow';

interface M3uSourcesSectionProps {
  isExpanded: boolean;
  sources: M3uSource[];
  originNames: Set<string>;
  loading: boolean;
  onCreate: (name: string, input: M3uSourceInput) => Promise<void>;
  onUpdate: (name: string, input: M3uSourceInput) => Promise<void>;
  onDelete: (name: string) => Promise<void>;
  searchQuery?: string;
}

export function M3uSourcesSection({
  isExpanded, sources, originNames, loading, onCreate, onUpdate, onDelete, searchQuery,
}: M3uSourcesSectionProps) {
  const { t } = useTranslation('settings');
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingSource, setEditingSource] = useState<M3uSource | null>(null);

  if (!isExpanded) return null;

  const runtimeOnlyNames = sources.filter(s => s.is_runtime && !originNames.has(s.name)).map(s => s.name);
  const existingNames = sources.map(s => s.name);

  const query = (searchQuery ?? '').trim().toLowerCase();
  const visibleSources = query ? sources.filter(s => s.name.toLowerCase().includes(query)) : sources;

  const openCreate = () => {
    setEditingSource(null);
    setIsDialogOpen(true);
  };

  const openEdit = (source: M3uSource) => {
    setEditingSource(source);
    setIsDialogOpen(true);
  };

  const handleDelete = (name: string) => {
    if (!confirm(t('m3uSources.confirmDelete', { name }))) return;
    onDelete(name);
  };

  const originForName = (name: string) => (originNames.has(name) ? 'config' : undefined);

  return (
    <SettingsPanel
      title={t('m3uSources.heading')}
      actions={<button onClick={openCreate} className="btn-primary">{t('m3uSources.createButton')}</button>}
    >
      <p className="settings-panel-subtitle">{t('m3uSources.subtitle')}</p>

      {loading && sources.length === 0 ? (
        <div className="arr-state">{t('loading')}</div>
      ) : sources.length === 0 ? (
        <div className="arr-state">{t('m3uSources.emptyTitle')}</div>
      ) : (
        visibleSources.map(source => (
          <div key={source.name} className="settings-item">
            <div className="settings-item-main">
              <h4>{source.name}</h4>
              <div className="settings-pattern">
                <span className="settings-pattern-key">{t('m3uSources.filePathLabel')}</span>
                <code className="settings-value-wrap">{source.file_path || '—'}</code>
              </div>
              <div className="settings-pattern">
                <span className="settings-pattern-key">{t('m3uSources.urlLabel')}</span>
                <code className="settings-value-wrap">{source.url || '—'}</code>
              </div>
              {source.has_auth_password && (
                <div className="settings-pattern">
                  <span className="settings-pattern-key">{t('m3uSources.authPasswordLabel')}</span>
                  <span>{t('sensitive.set')}</span>
                </div>
              )}
            </div>
            <span className="settings-item-chips">
              <span className={`badge badge--dot ${source.is_runtime ? 'badge-progress' : 'badge-neutral'}`}>
                {source.is_runtime ? t('origin.interface') : t('origin.config')}
              </span>
              {source.is_runtime && originForName(source.name) === 'config' && (
                <span className="badge badge--dot badge-progress">{t('m3uSources.overridesOrigin')}</span>
              )}
            </span>
            <div className="settings-item-actions">
              <button onClick={() => openEdit(source)} className="btn-secondary">{t('m3uSources.edit')}</button>
              {source.is_runtime && (
                <button onClick={() => handleDelete(source.name)} className="btn-danger">{t('m3uSources.delete')}</button>
              )}
            </div>
          </div>
        ))
      )}

      <M3uSourceDialog
        isOpen={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        source={editingSource}
        existingNames={existingNames}
        runtimeOnlyNames={runtimeOnlyNames}
        onSubmit={async (name, input) => {
          if (editingSource) {
            await onUpdate(name, input);
          } else {
            await onCreate(name, input);
          }
        }}
      />
    </SettingsPanel>
  );
}
