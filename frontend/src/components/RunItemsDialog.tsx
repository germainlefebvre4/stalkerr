import { useEffect, useRef, useState, useCallback } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useTranslation } from 'react-i18next';
import { api } from '../services/api';
import { ProcessingLog, PlaylistItem } from '../types';
import { formatDate, formatRunDuration } from '../utils/date';
import { PlaylistItemsTable } from './PlaylistItemsTable';
import { Pagination } from './Pagination';
import { getLogStatusBadgeClass, logStatusLabel } from '../utils/logState';
import { MediaOccurrenceDrawer } from './MediaOccurrenceDrawer';
import { redactUrls } from '../utils/urls';
import { useBackToClose } from '../hooks/useBackToClose';

const RUN_ITEMS_LIMIT = 10;

interface RunItemsDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  log: ProcessingLog | null;
  onOpenOverride: (item: PlaylistItem, onSuccess?: () => void) => void;
  onResetPipeline: (id: number, contentType: string, onDone?: () => void) => void;
}

export function RunItemsDialog({
  isOpen,
  onOpenChange,
  log,
  onOpenOverride,
  onResetPipeline,
}: RunItemsDialogProps) {
  const { t, i18n } = useTranslation('logs');
  const [items, setItems] = useState<PlaylistItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [selectedItem, setSelectedItem] = useState<PlaylistItem | null>(null);
  const duration = log ? formatRunDuration(log.started_at, log.completed_at) : null;
  useBackToClose(isOpen, () => onOpenChange(false));

  useEffect(() => {
    if (!isOpen) return;
    void Promise.resolve().then(() => setPage(1));
  }, [isOpen, log?.id]);

  // Radix mounts MediaOccurrenceDrawer's Dialog.Content in its own portal, outside this
  // dialog's Content subtree, so dismissing the drawer (its close button, outside click,
  // or Escape) looks like an "outside interaction" to this dialog's own dismissable layer
  // and would otherwise close it too. Suppress that for the interaction that just closed
  // the drawer, then let the ref self-expire so it can't linger and swallow a later,
  // unrelated close of this dialog.
  const justClosedDrawerRef = useRef(false);

  useEffect(() => {
    if (selectedItem !== null) return;
    const id = setTimeout(() => { justClosedDrawerRef.current = false; }, 0);
    return () => clearTimeout(id);
  }, [selectedItem]);

  const handleOpenChange = useCallback((open: boolean) => {
    if (!open && (selectedItem || justClosedDrawerRef.current)) {
      justClosedDrawerRef.current = false;
      return;
    }
    onOpenChange(open);
  }, [onOpenChange, selectedItem]);

  const refetch = useCallback(() => {
    if (!log) return;
    setLoading(true);
    api.getRunItems(log.id, page, RUN_ITEMS_LIMIT)
      .then(data => {
        setItems(data.data || []);
        setTotal(data.total || 0);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [log, page]);

  useEffect(() => {
    if (!isOpen || !log) return;
    void Promise.resolve().then(() => refetch());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, log?.id, page]);

  return (
    <Dialog.Root open={isOpen} onOpenChange={handleOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="drawer-overlay" />
        <Dialog.Content className="drawer-content run-panel">
          <div className="run-panel-head">
            <div>
              <Dialog.Title className="run-panel-title">{t('runItemsDialog.title')}</Dialog.Title>
              <Dialog.Description className="run-panel-desc">{t('runItemsDialog.description')}</Dialog.Description>
            </div>
            <Dialog.Close className="btn-secondary dl-drawer-close">{t('runItemsDialog.close')}</Dialog.Close>
          </div>

          {log && (
            <dl className="run-summary">
              <div><dt>{t('table.action')}</dt><dd className="mono">{log.action}</dd></div>
              <div><dt>{t('table.status')}</dt><dd><span className={`badge badge--dot ${getLogStatusBadgeClass(log.status)}`}>{logStatusLabel(log.status, t)}</span></dd></div>
              <div><dt>{t('table.startedAt')}</dt><dd>{formatDate(log.started_at, i18n.language)}</dd></div>
              {duration && <div><dt>{t('table.duration')}</dt><dd className="tabular">{duration}</dd></div>}
              <div><dt>{t('table.itemCount')}</dt><dd className="tabular">{log.item_count}</dd></div>
            </dl>
          )}
          {log?.error_message && <div className="arr-panel-error" role="alert">{redactUrls(log.error_message)}</div>}

          <PlaylistItemsTable
            items={items}
            loading={loading}
            showDateGroups={false}
            priorityColumns
            onRowClick={setSelectedItem}
            onOpenOverride={(item) => onOpenOverride(item, refetch)}
            onResetPipeline={(id, contentType) => onResetPipeline(id, contentType, refetch)}
          />
          <Pagination total={total} page={page} setPage={setPage} limit={RUN_ITEMS_LIMIT} />

        </Dialog.Content>
      </Dialog.Portal>

      <MediaOccurrenceDrawer
        item={selectedItem}
        onOpenChange={(open) => { if (!open) { justClosedDrawerRef.current = true; setSelectedItem(null); } }}
        withOverlay={false}
        modal={false}
      />
    </Dialog.Root>
  );
}
