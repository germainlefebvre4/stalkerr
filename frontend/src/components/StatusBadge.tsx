import type { BadgeKind } from '../utils/playlistCards';

interface StatusBadgeProps {
  kind: BadgeKind;
  label: string;
  /** Download progress 0-100; appended to the label while a transfer runs. */
  percent?: number;
}

// Status is always carried by text, never by colour alone.
export function StatusBadge({ kind, label, percent }: StatusBadgeProps) {
  return (
    <span className="status-badge" data-kind={kind}>
      {label}
      {percent != null && <span className="tabular"> {Math.round(percent)} %</span>}
    </span>
  );
}
