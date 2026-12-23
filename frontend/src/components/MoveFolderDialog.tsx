import { useState, useEffect } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useTranslation } from 'react-i18next';
import { api } from '../services/api';
import { ConfigPaths } from '../types';
import { useApiErrorMessage } from '../hooks/useApiErrorMessage';
import { useBackToClose } from '../hooks/useBackToClose';

interface MoveFolderDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  moveItem: { id: number; title: string; type: 'movie' | 'tvshow'; currentPath?: string } | null;
  configPaths: ConfigPaths | null;
  onSuccess: (message: string) => void;
}

export function MoveFolderDialog({
  isOpen,
  onOpenChange,
  moveItem,
  configPaths,
  onSuccess
}: MoveFolderDialogProps) {
  const { t } = useTranslation('dialogs');
  const translateApiError = useApiErrorMessage();
  useBackToClose(isOpen, () => onOpenChange(false));
  const [targetDir, setTargetDir] = useState('');
  const [customDirInput, setCustomDirInput] = useState('');
  const [isMoving, setIsMoving] = useState(false);
  const [moveError, setMoveError] = useState<string | null>(null);
  const [moveSuccess, setMoveSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!moveItem) return;
    void Promise.resolve().then(() => {
      setTargetDir(moveItem.type === 'movie' ? configPaths?.movies_path || '' : configPaths?.tvshows_path || '');
      setCustomDirInput('');
      setMoveError(null);
      setMoveSuccess(null);
    });
  }, [moveItem, configPaths]);

  const handleMoveFolder = () => {
    if (!moveItem) return;
    setIsMoving(true);
    setMoveError(null);
    setMoveSuccess(null);

    const destDir = customDirInput || targetDir;
    if (!destDir) {
      setMoveError(t('moveFolder.destinationRequired'));
      setIsMoving(false);
      return;
    }

    api.moveFolder(moveItem.id, moveItem.type, destDir)
      .then(() => {
        const successMessage = t('moveFolder.successMessage');
        setMoveSuccess(successMessage);
        onSuccess(successMessage);
        setTimeout(() => {
          onOpenChange(false);
          setCustomDirInput('');
          setMoveSuccess(null);
        }, 2000);
      })
      .catch((err: unknown) => {
        setMoveError(translateApiError(err));
      })
      .finally(() => setIsMoving(false));
  };

  return (
    <Dialog.Root open={isOpen} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content className="dialog-content">
          <Dialog.Title className="dialog-title">
            {t('moveFolder.title')}
          </Dialog.Title>
          <Dialog.Description className="dialog-description">
            {t('moveFolder.description')}
          </Dialog.Description>

          {moveItem && (
            <div className="dialog-summary">
              <div><strong>{t('moveFolder.workLabel')}</strong> {moveItem.title} <span className="badge badge-pending">{moveItem.type}</span></div>
              <div><strong>{t('moveFolder.currentPathLabel')}</strong> <code className="dialog-path">{moveItem.currentPath || t('moveFolder.unknownPath')}</code></div>
            </div>
          )}

          {/* Input Selection */}
          <div className="dialog-form">
            <div className="form-field">
              <label className="form-label">{t('moveFolder.destinationLabel')}</label>
              <select
                value={targetDir}
                onChange={e => { setTargetDir(e.target.value); setCustomDirInput(''); }}
                className="custom-select"
              >
                <option value="">{t('moveFolder.selectRootPlaceholder')}</option>
                {configPaths && (
                  <>
                    <option value={configPaths.movies_path}>{t('moveFolder.moviesFolderOption', { path: configPaths.movies_path })}</option>
                    <option value={configPaths.tvshows_path}>{t('moveFolder.tvshowsFolderOption', { path: configPaths.tvshows_path })}</option>
                  </>
                )}
                <option value="custom">{t('moveFolder.customFolderOption')}</option>
              </select>
            </div>

            {(targetDir === 'custom' || !configPaths) && (
              <div className="form-field">
                <label className="form-label">{t('moveFolder.customPathLabel')}</label>
                <input
                  type="text"
                  placeholder={t('moveFolder.customPathPlaceholder')}
                  value={customDirInput}
                  onChange={e => setCustomDirInput(e.target.value)}
                  className="custom-input"
                />
              </div>
            )}
          </div>

          {moveError && (
            <div className="dialog-error" role="alert">
              {moveError}
            </div>
          )}

          {moveSuccess && (
            <div className="dialog-success" role="status">
              {moveSuccess}
            </div>
          )}

          {/* Actions */}
          <div className="dialog-actions">
            <button
              disabled={isMoving}
              onClick={() => { onOpenChange(false); setCustomDirInput(''); }}
              className="btn-secondary"
             
            >
              {t('cancel')}
            </button>
            <button
              disabled={isMoving}
              onClick={handleMoveFolder}
              className="btn-primary"
             
            >
              {isMoving ? t('moveFolder.moving') : t('moveFolder.confirm')}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
