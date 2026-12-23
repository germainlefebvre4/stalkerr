import * as Dialog from '@radix-ui/react-dialog';
import { useTranslation } from 'react-i18next';
import { FilterTestTarget, M3uSource } from '../types';
import { FilterTestPanelBody } from './FilterTestPanelBody';
import { useBackToClose } from '../hooks/useBackToClose';

interface FilterTestDrawerProps {
  target: FilterTestTarget | null;
  onOpenChange: (open: boolean) => void;
  sources: M3uSource[];
  modal?: boolean;
  withOverlay?: boolean;
}

// The Dialog.Root + .drawer-content shell around FilterTestPanelBody, mirroring
// MediaOccurrenceDrawer's split. Open exactly when target !== null; the title
// is target.label, which the owning component (CreateFilterDialog or
// FiltersSection) computes for its own context. See design.md.
export function FilterTestDrawer({ target, onOpenChange, sources, modal = true, withOverlay = true }: FilterTestDrawerProps) {
  const { t } = useTranslation('filters');
  useBackToClose(target !== null, () => onOpenChange(false));

  return (
    <Dialog.Root open={target !== null} onOpenChange={onOpenChange} modal={modal}>
      <Dialog.Portal>
        {withOverlay && <Dialog.Overlay className="drawer-overlay" />}
        <Dialog.Content className="drawer-content">
          <div className="dl-drawer-head">
            <Dialog.Title className="dl-drawer-title">{target?.label}</Dialog.Title>
            <Dialog.Close className="btn-secondary dl-drawer-close">{t('dryRun.close')}</Dialog.Close>
          </div>

          <Dialog.Description className="sr-only">{t('dryRun.drawerDescription')}</Dialog.Description>

          {target && <FilterTestPanelBody target={target} sources={sources} />}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
