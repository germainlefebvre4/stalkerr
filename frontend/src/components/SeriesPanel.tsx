import { useEffect, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useTranslation } from 'react-i18next';
import { api } from '../services/api';
import type { MediaGroupItem, PlaylistItem } from '../types';
import { StatusBadge } from './StatusBadge';
import { formatClock } from '../utils/date';
import { episodeLabel, inkIndex, seasonRangeLabel, seriesBadgeLabel, stateBadge } from '../utils/playlistCards';

// One request for the latest run's episodes; a run with more than this many
// episodes of one series is far beyond what the household's playlists produce.
const EPISODES_LIMIT = 100;

const RESOLUTION = /\b(2160p|1080p|720p|480p|4K)\b/i;

interface SeriesPanelProps {
  group: MediaGroupItem | null;
  title: string;
  onClose: () => void;
  onOpenItem: (item: PlaylistItem) => void;
  /** Element to give focus back to when the panel is dismissed. */
  returnFocusTo: HTMLElement | null;
}

// Side panel (bottom sheet on mobile) listing the episodes of a group's latest
// processing run. Activating an episode hands it to `onOpenItem`.
export function SeriesPanel({ group, title, onClose, onOpenItem, returnFocusTo }: SeriesPanelProps) {
  const { t, i18n } = useTranslation('playlist');
  const [episodes, setEpisodes] = useState<PlaylistItem[]>([]);
  const [loading, setLoading] = useState(false);
  const handingOff = useRef(false);

  useEffect(() => {
    if (!group) return;
    let cancelled = false;
    // Deferred a tick, like the other effects that fetch on open.
    void Promise.resolve().then(() => {
      if (cancelled) return;
      setLoading(true);
      return api.getGroupItems(group, 1, EPISODES_LIMIT)
        .then(data => { if (!cancelled) setEpisodes(data.data || []); })
        .catch(() => { if (!cancelled) setEpisodes([]); })
        .finally(() => { if (!cancelled) setLoading(false); });
    });
    return () => { cancelled = true; };
  }, [group]);

  const count = group?.item_count ?? 0;
  const done = group?.state_counts?.downloaded ?? 0;
  const badge = group ? seriesBadgeLabel(t, group) : null;
  const season = group ? seasonRangeLabel(group.season_start, group.season_end) : null;

  return (
    <Dialog.Root open={!!group} onOpenChange={open => { if (!open) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="drawer-overlay" />
        <Dialog.Content
          className="series-panel"
          onCloseAutoFocus={event => {
            event.preventDefault();
            if (handingOff.current) { handingOff.current = false; return; }
            returnFocusTo?.focus();
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Dialog.Title className="control-label" style={{ margin: 0 }}>{t('seriesPanel.title')}</Dialog.Title>
            <Dialog.Close className="btn-secondary" style={{ padding: '0.25rem 0.75rem', fontSize: '0.8rem' }}>
              {t('seriesPanel.close')}
            </Dialog.Close>
          </div>
          <Dialog.Description style={{ display: 'none' }}>{t('seriesPanel.episodes')}</Dialog.Description>

          <div className="series-panel-hero" data-ink={inkIndex(title)}>
            <h2>{title}</h2>
            <div className="series-panel-summary">
              {badge && <StatusBadge kind={badge.kind} label={badge.label} />}
              <span className="tabular">{t('seriesPanel.downloadedCount', { done, total: count })}</span>
              {season && <span className="tabular">{season}</span>}
            </div>
          </div>

          <h3 className="control-label">{t('seriesPanel.episodes')}</h3>
          {loading ? (
            <p className="control-hint">{t('seriesPanel.loading')}</p>
          ) : episodes.length === 0 ? (
            <p className="control-hint">{t('seriesPanel.empty')}</p>
          ) : (
            <ul className="episode-list">
              {episodes.map(episode => {
                const label = episodeLabel(episode) ?? episode.tvg_name;
                const info = stateBadge(episode.state);
                const resolution = RESOLUTION.exec(episode.tvg_name)?.[1];
                return (
                  <li key={episode.id}>
                    <button
                      type="button"
                      className="episode-button"
                      aria-label={t('seriesPanel.openEpisode', { label })}
                      onClick={() => { handingOff.current = true; onOpenItem(episode); }}
                    >
                      <span className="episode-label tabular">{label}</span>
                      {resolution && <span className="episode-time tabular">{resolution}</span>}
                      <span className="episode-time tabular">{formatClock(episode.created_at, i18n.language)}</span>
                      <StatusBadge kind={info.kind} label={t(`cards.badge.${info.labelKey}`)} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
