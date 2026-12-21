import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RotateCcw } from 'lucide-react';
import { SettingsField } from '../types';
import { useApiErrorMessage } from '../hooks/useApiErrorMessage';
import { ToggleSwitch } from './ToggleSwitch';
import { SettingsRow } from './SettingsRow';

interface SettingsFieldRowProps {
  label: string;
  field: SettingsField;
  type?: 'text' | 'number' | 'boolean' | 'select';
  /** Used only when `type === 'select'`: the fixed set of technical values, each with a localized label key. */
  options?: { value: string; labelKey: string }[];
  /** Controlled draft value (raw string, `'true'`/`'false'` for booleans). Defaults to the field's effective value. */
  value?: string;
  /** Whether this field currently has an unsaved staged change (owned by the enclosing group card). */
  pending?: boolean;
  onChange?: (raw: string) => void;
  onClear?: () => Promise<unknown>;
}

function draftFromField(field: SettingsField): string {
  return field.sensitive ? '' : String(field.value ?? '');
}

// A single overridable settings field: shows its effective (or staged
// pending) value, a compact origin indicator revealing "Interface"/"Config"
// on hover/focus, and an icon-only reset-to-config control. Saving is owned
// by the enclosing group card (see SettingsGroupCard) - this component only
// reports draft changes upward via onChange. See frontend-app-settings-management.
export function SettingsFieldRow({ label, field, type = 'text', options, value, pending, onChange, onClear }: SettingsFieldRowProps) {
  const { t } = useTranslation('settings');
  const translateApiError = useApiErrorMessage();
  const [clearing, setClearing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const controlId = useId();
  const labelId = `${controlId}-label`;

  const isOverridden = field.origin === 'interface';
  const restartRequired = field.restart_required;
  const draft = value ?? draftFromField(field);

  const handleClear = async () => {
    if (!onClear) return;
    setClearing(true);
    setError(null);
    try {
      await onClear();
    } catch (err) {
      setError(translateApiError(err));
    } finally {
      setClearing(false);
    }
  };

  const chips = (
    <>
      {restartRequired && (
        <span className="badge badge--dot badge-warning" title={t('restartRequired.hint')}>{t('restartRequired.label')}</span>
      )}
      {isOverridden && <span className="badge badge--dot badge-progress">{t('origin.modified')}</span>}
    </>
  );

  return (
    <SettingsRow label={label} htmlFor={type === 'boolean' ? undefined : controlId} labelId={labelId} chips={chips} pending={pending}>
      {type === 'boolean' ? (
        <ToggleSwitch
          checked={draft === 'true'}
          onChange={checked => onChange?.(checked ? 'true' : 'false')}
          ariaLabel={label}
        />
      ) : type === 'select' ? (
        <select
          id={controlId}
          className="custom-select"
          value={draft}
          onChange={e => onChange?.(e.target.value)}
        >
          {options?.map(option => (
            <option key={option.value} value={option.value}>{t(option.labelKey)}</option>
          ))}
        </select>
      ) : (
        <input
          id={controlId}
          type={field.sensitive ? 'password' : type === 'number' ? 'number' : 'text'}
          className="custom-input"
          value={draft}
          placeholder={field.sensitive ? (field.is_set ? t('sensitive.set') : t('sensitive.notSet')) : undefined}
          onChange={e => onChange?.(e.target.value)}
        />
      )}

      {isOverridden && onClear && (
        <button
          type="button"
          className="settings-reset-icon-btn"
          disabled={clearing}
          onClick={handleClear}
          title={t('resetToConfig')}
          aria-label={t('resetToConfig')}
        >
          <RotateCcw size={14} aria-hidden="true" />
        </button>
      )}

      {error && <p className="settings-row-error" role="alert">{error}</p>}
    </SettingsRow>
  );
}
