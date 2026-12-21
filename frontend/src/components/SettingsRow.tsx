import { ReactNode } from 'react';

interface SettingsRowProps {
  label: string;
  /** Id of the control the label names; when absent the label is a span other controls reference via `labelId`. */
  htmlFor?: string;
  labelId?: string;
  hint?: string;
  /** Chips next to the label: restart required, modified... */
  chips?: ReactNode;
  pending?: boolean;
  children: ReactNode;
}

// One setting: what it is (label, hint, chips) on the left, how to change it on
// the right. Rows sit inside a settings panel and are separated by a hairline.
export function SettingsRow({ label, htmlFor, labelId, hint, chips, pending, children }: SettingsRowProps) {
  return (
    <div className={`settings-row${pending ? ' is-pending' : ''}`}>
      <div className="settings-row-label">
        <span className="settings-row-title">
          {htmlFor
            ? <label htmlFor={htmlFor}>{label}</label>
            : <span id={labelId}>{label}</span>}
          {chips}
        </span>
        {hint && <small className="settings-row-hint">{hint}</small>}
      </div>
      <div className="settings-row-control">{children}</div>
    </div>
  );
}

interface SettingsPanelProps {
  title?: string;
  icon?: string;
  /** Right-hand side of the header (actions). */
  actions?: ReactNode;
  children: ReactNode;
}

export function SettingsPanel({ title, icon, actions, children }: SettingsPanelProps) {
  return (
    <section className="settings-panel" aria-label={title}>
      {(title || actions) && (
        <header className="settings-panel-header">
          {icon && <img src={icon} alt="" className="settings-panel-icon" />}
          {title && <h3>{title}</h3>}
          {actions && <div className="settings-panel-actions">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  );
}
