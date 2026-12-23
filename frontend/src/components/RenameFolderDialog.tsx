import { useState, useEffect } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useTranslation } from 'react-i18next';
import { api } from '../services/api';
import { useApiErrorMessage } from '../hooks/useApiErrorMessage';
import { useBackToClose } from '../hooks/useBackToClose';

interface RenameFolderDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  renameItem: { id: number; title: string; folderName: string } | null;
  onSuccess: (id: number, newPath: string, message: string) => void;
}

export function RenameFolderDialog({
  isOpen,
  onOpenChange,
  renameItem,
  onSuccess
}: RenameFolderDialogProps) {
  const { t } = useTranslation('dialogs');
  const translateApiError = useApiErrorMessage();
  useBackToClose(isOpen, () => onOpenChange(false));
  const [newName, setNewName] = useState('');
  const [destinationParentDir, setDestinationParentDir] = useState('');
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameError, setRenameError] = useState<string | null>(null);
  const [renameSuccess, setRenameSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!renameItem) return;
    void Promise.resolve().then(() => {
      setNewName(renameItem.folderName);
      setDestinationParentDir('');
      setRenameError(null);
      setRenameSuccess(null);
    });
  }, [renameItem]);

  const handleRenameFolder = () => {
    if (!renameItem) return;
    if (!newName.trim()) {
      setRenameError(t('renameFolder.nameRequired'));
      return;
    }

    setIsRenaming(true);
    setRenameError(null);
    setRenameSuccess(null);

    api.renameDownload(renameItem.id, {
      new_name: newName.trim(),
      ...(destinationParentDir ? { destination_parent_dir: destinationParentDir } : {}),
    })
      .then((res) => {
        const successMessage = t('renameFolder.successMessage');
        setRenameSuccess(successMessage);
        onSuccess(renameItem.id, res.new_path, successMessage);
        setTimeout(() => {
          onOpenChange(false);
          setRenameSuccess(null);
        }, 2000);
      })
      .catch((err: unknown) => {
        setRenameError(translateApiError(err));
      })
      .finally(() => setIsRenaming(false));
  };

  return (
    <Dialog.Root open={isOpen} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content className="dialog-content">
          <Dialog.Title className="dialog-title">
            {t('renameFolder.title')}
          </Dialog.Title>
          <Dialog.Description className="dialog-description">
            {t('renameFolder.description')}
          </Dialog.Description>

          {renameItem && (
            <div className="dialog-summary">
              <div><strong>{t('renameFolder.workLabel')}</strong> {renameItem.title}</div>
            </div>
          )}

          <div className="dialog-form">
            <div className="form-field">
              <label className="form-label">{t('renameFolder.nameLabel')}</label>
              <input
                type="text"
                value={newName}
                onChange={e => setNewName(e.target.value)}
                className="custom-input"
              />
            </div>

            <div className="form-field">
              <label className="form-label">{t('renameFolder.destinationLabel')}</label>
              <input
                type="text"
                placeholder={t('renameFolder.destinationPlaceholder')}
                value={destinationParentDir}
                onChange={e => setDestinationParentDir(e.target.value)}
                className="custom-input"
              />
            </div>
          </div>

          {renameError && (
            <div className="dialog-error" role="alert">
              {renameError}
            </div>
          )}

          {renameSuccess && (
            <div className="dialog-success" role="status">
              {renameSuccess}
            </div>
          )}

          <div className="dialog-actions">
            <button
              disabled={isRenaming}
              onClick={() => onOpenChange(false)}
              className="btn-secondary"
             
            >
              {t('cancel')}
            </button>
            <button
              disabled={isRenaming}
              onClick={handleRenameFolder}
              className="btn-primary"
             
            >
              {isRenaming ? t('renameFolder.renaming') : t('renameFolder.confirm')}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
