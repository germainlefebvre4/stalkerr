export interface ChipOption {
  value: string;
  label: string;
}

interface ChipGroupProps {
  caption: string;
  id: string;
  options: ChipOption[];
  value: string;
  onChange: (value: string) => void;
}

// A labelled group of single-choice filter chips (aria-pressed toggles).
export function ChipGroup({ caption, id, options, value, onChange }: ChipGroupProps) {
  return (
    <div className="filter-group" role="group" aria-labelledby={id}>
      <span className="filter-caption" id={id}>{caption}</span>
      <div className="filter-chips">
        {options.map(option => (
          <button
            key={option.value}
            type="button"
            className="filter-chip"
            aria-pressed={value === option.value}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}
