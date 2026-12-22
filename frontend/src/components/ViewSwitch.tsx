interface ViewSwitchProps<T extends string> {
  id: string;
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}

// A segmented single choice between presentations of the same content.
export function ViewSwitch<T extends string>({ id, label, value, options, onChange }: ViewSwitchProps<T>) {
  return (
    <div className="control-group">
      <span className="sr-only" id={id}>{label}</span>
      <div className="segmented" role="radiogroup" aria-labelledby={id}>
        {options.map(option => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={value === option.value}
            className="segmented-option"
            data-state={value === option.value ? 'active' : 'inactive'}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}
