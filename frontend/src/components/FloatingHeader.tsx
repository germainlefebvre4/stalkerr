import { useTranslation } from 'react-i18next';
import { SlidersHorizontal } from 'lucide-react';
import { BrandMark } from './BrandMark';

interface FloatingHeaderProps {
  onOpenSettings: () => void;
}

// Mobile title row only: on desktop the navigation rail carries the brand and
// the settings entry.
export function FloatingHeader({ onOpenSettings }: FloatingHeaderProps) {
  const { t } = useTranslation();

  return (
    <header className="mobile-header">
      <h1 className="mobile-header-title">
        <BrandMark size={24} />
        {t('app.name')}
      </h1>
      <button
        type="button"
        className="icon-button"
        aria-label={t('settings:trigger')}
        title={t('settings:trigger')}
        onClick={onOpenSettings}
      >
        <SlidersHorizontal size={18} aria-hidden="true" />
      </button>
    </header>
  );
}
