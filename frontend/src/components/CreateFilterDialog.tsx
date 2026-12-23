import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useTranslation } from 'react-i18next';
import { api } from '../services/api';
import { useApiErrorMessage } from '../hooks/useApiErrorMessage';
import { useM3uSources } from '../hooks/useM3uSources';
import { FilterConfig, FilterOriginEntry, FilterTestTarget } from '../types';
import { DialogReplaceWarning } from './DialogReplaceWarning';
import { FilterTestDrawer } from './FilterTestDrawer';
import { useBackToClose } from '../hooks/useBackToClose';

interface CreateFilterDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: (message: string) => void;
  filters: FilterConfig[];
  filterOrigin: FilterOriginEntry[];
}

export function CreateFilterDialog({ isOpen, onOpenChange, onSuccess, filters, filterOrigin }: CreateFilterDialogProps) {
  const { t } = useTranslation('dialogs');
  const translateApiError = useApiErrorMessage();
  useBackToClose(isOpen, () => onOpenChange(false));
  const [newFilterName, setNewFilterName] = useState('');
  const [newFilterAttribute, setNewFilterAttribute] = useState('group_title');
  const [newFilterIncludes, setNewFilterIncludes] = useState('');
  const [newFilterExcludes, setNewFilterExcludes] = useState('');
  const [isFilterCreating, setIsFilterCreating] = useState(false);
  const [filterError, setFilterError] = useState<string | null>(null);

  const { sources, fetchSources } = useM3uSources();
  const [testTarget, setTestTarget] = useState<FilterTestTarget | null>(null);

  // Radix mounts FilterTestDrawer's Dialog.Content in its own portal, outside
  // this dialog's own Content subtree, so dismissing the drawer looks like an
  // "outside interaction" to this dialog's dismissable layer and would
  // otherwise close it too. See RunItemsDialog.tsx for the same pattern.
  const justClosedDrawerRef = useRef(false);

  useEffect(() => {
    if (testTarget !== null) return;
    const id = setTimeout(() => { justClosedDrawerRef.current = false; }, 0);
    return () => clearTimeout(id);
  }, [testTarget]);

  const handleDialogOpenChange = useCallback((open: boolean) => {
    if (!open && (testTarget || justClosedDrawerRef.current)) {
      justClosedDrawerRef.current = false;
      return;
    }
    onOpenChange(open);
  }, [onOpenChange, testTarget]);

  // Reset the form once the dialog finishes closing - adjusted during render
  // (rather than a useEffect+setState pair) per this codebase's convention
  // for "reset local state when a prop transitions" (see SettingsFieldRow).
  const [wasOpen, setWasOpen] = useState(isOpen);
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    if (!isOpen) {
      setNewFilterName('');
      setNewFilterAttribute('group_title');
      setNewFilterIncludes('');
      setNewFilterExcludes('');
      setFilterError(null);
      setTestTarget(null);
    }
  }

  useEffect(() => {
    if (isOpen) {
      fetchSources();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Editing the in-progress values invalidates the current test target/
  // result - adjusted during render (rather than a useEffect+setState pair),
  // same convention as `wasOpen` above - see the "editing patterns resets
  // any previous test result" scenario in frontend-filters-management.
  const testInputsKey = `${newFilterAttribute}|${newFilterIncludes}|${newFilterExcludes}`;
  const [lastTestInputsKey, setLastTestInputsKey] = useState(testInputsKey);
  if (testInputsKey !== lastTestInputsKey) {
    setLastTestInputsKey(testInputsKey);
    setTestTarget(null);
  }

  const handleTestFilter = () => {
    const attributeLabel = newFilterAttribute === 'tvg_name' ? t('filters:tvgNameLabel') : t('filters:groupTitleLabel');
    setTestTarget({
      mode: 'single',
      attribute: newFilterAttribute as 'group_title' | 'tvg_name',
      includePatterns: newFilterIncludes,
      excludePatterns: newFilterExcludes,
      label: t('filters:dryRun.titleInProgress', { attribute: attributeLabel }),
    });
  };

  const existingOverride = filters.find(f => f.attribute === newFilterAttribute);
  const originForAttribute = filterOrigin.find(o => o.attribute === newFilterAttribute);

  const handleLoadCurrentConfig = () => {
    if (existingOverride) {
      setNewFilterIncludes(existingOverride.include_patterns || '');
      setNewFilterExcludes(existingOverride.exclude_patterns || '');
    } else {
      setNewFilterIncludes((originForAttribute?.include_patterns || []).join(', '));
      setNewFilterExcludes((originForAttribute?.exclude_patterns || []).join(', '));
    }
  };

  const handleCreateFilter = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFilterName.trim()) {
      setFilterError(t('createFilter.nameRequired'));
      return;
    }

    setIsFilterCreating(true);
    setFilterError(null);

    const payload = {
      name: newFilterName,
      attribute: newFilterAttribute,
      include_patterns: newFilterIncludes.trim() ? newFilterIncludes : undefined,
      exclude_patterns: newFilterExcludes.trim() ? newFilterExcludes : undefined,
    };

    api.createFilter(payload)
      .then(() => {
        onSuccess(t('createFilter.successMessage'));
        onOpenChange(false);
      })
      .catch((err: unknown) => {
        setFilterError(translateApiError(err));
      })
      .finally(() => setIsFilterCreating(false));
  };

  return (
    <Dialog.Root open={isOpen} onOpenChange={handleDialogOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content className="dialog-content">
          <Dialog.Title className="dialog-title">
            {t('createFilter.title')}
          </Dialog.Title>
          <Dialog.Description className="dialog-description">
            {t('createFilter.description')}
          </Dialog.Description>

          <form onSubmit={handleCreateFilter} className="dialog-form">
            <div className="form-field">
              <label className="form-label">{t('createFilter.nameLabel')}</label>
              <input
                type="text"
                placeholder={t('createFilter.namePlaceholder')}
                value={newFilterName}
                onChange={e => setNewFilterName(e.target.value)}
                className="custom-input"
                required
              />
            </div>

            <div className="form-field">
              <div className="form-label-row">
                <label className="form-label">{t('createFilter.attributeLabel')}</label>
                <button type="button" onClick={handleLoadCurrentConfig} className="btn-secondary btn-compact">
                  {t('createFilter.loadCurrentConfig')}
                </button>
              </div>
              <select
                value={newFilterAttribute}
                onChange={e => setNewFilterAttribute(e.target.value)}
                className="custom-select"
              >
                <option value="group_title">{t('createFilter.attributeGroupTitle')}</option>
                <option value="tvg_name">{t('createFilter.attributeTvgName')}</option>
              </select>
            </div>

            {existingOverride && (
              <DialogReplaceWarning
                message={t('createFilter.replaceWarning', { name: existingOverride.name })}
              />
            )}

            <div className="form-field">
              <label className="form-label">{t('createFilter.includeLabel')}</label>
              <input
                type="text"
                placeholder={t('createFilter.includePlaceholder')}
                value={newFilterIncludes}
                onChange={e => setNewFilterIncludes(e.target.value)}
                className="custom-input"
              />
            </div>

            <div className="form-field">
              <label className="form-label">{t('createFilter.excludeLabel')}</label>
              <input
                type="text"
                placeholder={t('createFilter.excludePlaceholder')}
                value={newFilterExcludes}
                onChange={e => setNewFilterExcludes(e.target.value)}
                className="custom-input"
              />
            </div>

            <div className="form-field form-field--divided">
              <button
                type="button"
                onClick={handleTestFilter}
                className="btn-secondary btn-start"
              >
                {t('createFilter.testButton')}
              </button>
            </div>

            {filterError && (
              <div className="dialog-error" role="alert">
                {filterError}
              </div>
            )}

            {/* Actions */}
            <div className="dialog-actions">
              <button
                type="button"
                disabled={isFilterCreating}
                onClick={() => { onOpenChange(false); setFilterError(null); }}
                className="btn-secondary"
               
              >
                {t('cancel')}
              </button>
              <button
                type="submit"
                disabled={isFilterCreating}
                className="btn-primary"
               
              >
                {isFilterCreating ? t('createFilter.saving') : t('createFilter.save')}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>

      <FilterTestDrawer
        target={testTarget}
        onOpenChange={(open) => { if (!open) { justClosedDrawerRef.current = true; setTestTarget(null); } }}
        sources={sources}
        modal={false}
        withOverlay={false}
      />
    </Dialog.Root>
  );
}
