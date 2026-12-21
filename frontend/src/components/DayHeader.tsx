import { useTranslation } from 'react-i18next';

interface DayHeaderProps {
  label: string;
  count: number;
}

// Low-emphasis day divider: one per calendar day, never one per item.
export function DayHeader({ label, count }: DayHeaderProps) {
  const { t } = useTranslation('playlist');
  return (
    <div className="day-header" role="presentation">
      <b>{label}</b>
      <span className="tabular">{t('cards.dayCount', { count })}</span>
    </div>
  );
}
