export interface ToggleSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  ariaLabel: string;
  title?: string;
  disabled?: boolean;
}

// Shared on/off switch, used for boolean preferences and boolean overridable
// settings fields. A native checkbox underneath, so it keeps keyboard and
// screen-reader behaviour.
export function ToggleSwitch({ checked, onChange, ariaLabel, title, disabled }: ToggleSwitchProps) {
  return (
    <label className="view-toggle-switch" title={title} aria-label={ariaLabel}>
      <input
        type="checkbox"
        className="view-toggle-switch-input"
        checked={checked}
        disabled={disabled}
        onChange={e => onChange(e.target.checked)}
      />
      <span className="view-toggle-switch-track">
        <span className="view-toggle-switch-knob" />
      </span>
    </label>
  );
}
