import { useState, FormEvent } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useTranslation } from 'react-i18next';
import { M3uSource, M3uSourceInput } from '../types';
import { useApiErrorMessage } from '../hooks/useApiErrorMessage';
import { DialogReplaceWarning } from './DialogReplaceWarning';

interface M3uSourceDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  source: M3uSource | null; // null = create mode
  existingNames: string[];
  runtimeOnlyNames: string[];
  onSubmit: (name: string, input: M3uSourceInput) => Promise<void>;
}

const emptyInput = (): M3uSourceInput => ({
  file_path: '',
  enabled: true,
  url: '',
  archive_dir: '',
  retention_count: 5,
  max_file_size_mb: 500,
  timeout_seconds: 300,
  retry_attempts: 3,
  auth_username: '',
  // auth_password intentionally omitted: undefined means "unchanged" for an
  // existing source, and "none" for a new one.
});

// Create/edit dialog for a runtime M3U source. In create mode, submitting a
// name that already identifies an existing runtime-only source warns before
// replacing it in place (see "M3U Sources Management").
export function M3uSourceDialog({ isOpen, onOpenChange, source, existingNames, runtimeOnlyNames, onSubmit }: M3uSourceDialogProps) {
  const { t } = useTranslation('settings');
  const translateApiError = useApiErrorMessage();
  const isEdit = source !== null;

  const [name, setName] = useState('');
  const [input, setInput] = useState<M3uSourceInput>(emptyInput());
  const [passwordTouched, setPasswordTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Reset the form whenever the dialog opens (or opens for a different
  // source), rather than in an effect - the dialog stays mounted across
  // opens/closes for Radix's animations, so it never remounts on its own.
  const [formResetKey, setFormResetKey] = useState({ isOpen, source });
  if (isOpen && (formResetKey.isOpen !== isOpen || formResetKey.source !== source)) {
    setFormResetKey({ isOpen, source });
    setPasswordTouched(false);
    setError(null);
    if (source) {
      setName(source.name);
      setInput({
        file_path: source.file_path,
        enabled: source.enabled,
        url: source.url,
        archive_dir: source.archive_dir,
        retention_count: source.retention_count,
        max_file_size_mb: source.max_file_size_mb,
        timeout_seconds: source.timeout_seconds,
        retry_attempts: source.retry_attempts,
        auth_username: source.auth_username,
      });
    } else {
      setName('');
      setInput(emptyInput());
    }
  } else if (formResetKey.isOpen !== isOpen) {
    setFormResetKey({ isOpen, source });
  }

  const willReplaceRuntime = !isEdit && runtimeOnlyNames.includes(name);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError(t('m3uSources.nameRequired'));
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSubmit(name, input);
      onOpenChange(false);
    } catch (err) {
      setError(translateApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const nameCollisionWarning = !isEdit && name && existingNames.includes(name) && !runtimeOnlyNames.includes(name);

  return (
    <Dialog.Root open={isOpen} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content className="dialog-content">
          <Dialog.Title className="dialog-title">
            {isEdit ? t('m3uSources.editTitle') : t('m3uSources.createTitle')}
          </Dialog.Title>
          <Dialog.Description className="dialog-description">
            {t('m3uSources.description')}
          </Dialog.Description>

          <form onSubmit={handleSubmit} className="dialog-form">
            <div className="form-field">
              <label htmlFor="m3u-source-name" className="form-label">{t('m3uSources.nameLabel')}</label>
              <input
                id="m3u-source-name"
                type="text"
                className="custom-input"
                value={name}
                onChange={e => setName(e.target.value)}
                disabled={isEdit}
                required
              />
              {nameCollisionWarning && (
                <p className="field-hint is-error">
                  {t('m3uSources.nameCollidesWithOrigin')}
                </p>
              )}
            </div>

            {willReplaceRuntime && (
              <DialogReplaceWarning message={t('m3uSources.confirmReplaceRuntime', { name })} />
            )}

            <label className="form-label">
              <input
                type="checkbox"
                checked={input.enabled}
                onChange={e => setInput(prev => ({ ...prev, enabled: e.target.checked }))}
              />
              {t('m3uSources.enabledLabel')}
            </label>

            <div className="form-field">
              <label htmlFor="m3u-source-file-path" className="form-label">{t('m3uSources.filePathLabel')}</label>
              <input
                id="m3u-source-file-path"
                type="text"
                className="custom-input"
                value={input.file_path}
                onChange={e => setInput(prev => ({ ...prev, file_path: e.target.value }))}
                required
              />
            </div>

            <div className="form-field">
              <label className="form-label">{t('m3uSources.urlLabel')}</label>
              <input
                type="text"
                className="custom-input"
                value={input.url}
                onChange={e => setInput(prev => ({ ...prev, url: e.target.value }))}
              />
            </div>

            <div className="form-row">
              <div className="form-field">
                <label className="form-label">{t('m3uSources.authUsernameLabel')}</label>
                <input
                  type="text"
                  className="custom-input"
                  value={input.auth_username}
                  onChange={e => setInput(prev => ({ ...prev, auth_username: e.target.value }))}
                />
              </div>
              <div className="form-field">
                <label className="form-label">{t('m3uSources.authPasswordLabel')}</label>
                <input
                  type="password"
                  className="custom-input"
                  value={input.auth_password ?? ''}
                  placeholder={isEdit ? (source?.has_auth_password ? t('sensitive.set') : t('sensitive.notSet')) : undefined}
                  onChange={e => {
                    setPasswordTouched(true);
                    setInput(prev => ({ ...prev, auth_password: e.target.value }));
                  }}
                />
                {isEdit && passwordTouched && (
                  <p className="field-hint">{t('m3uSources.passwordWillChange')}</p>
                )}
              </div>
            </div>

            <div className="form-row">
              <div className="form-field">
                <label className="form-label">{t('m3uSources.retentionCountLabel')}</label>
                <input
                  type="number"
                  className="custom-input"
                  value={input.retention_count}
                  onChange={e => setInput(prev => ({ ...prev, retention_count: Number(e.target.value) }))}
                />
              </div>
              <div className="form-field">
                <label className="form-label">{t('m3uSources.retryAttemptsLabel')}</label>
                <input
                  type="number"
                  className="custom-input"
                  value={input.retry_attempts}
                  onChange={e => setInput(prev => ({ ...prev, retry_attempts: Number(e.target.value) }))}
                />
              </div>
            </div>

            {error && (
              <div className="dialog-error" role="alert">
                {error}
              </div>
            )}

            <div className="dialog-actions">
              <button type="button" disabled={saving} onClick={() => onOpenChange(false)} className="btn-secondary">
                {t('cancel')}
              </button>
              <button type="submit" disabled={saving} className="btn-primary">
                {saving ? t('saving') : t('save')}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
