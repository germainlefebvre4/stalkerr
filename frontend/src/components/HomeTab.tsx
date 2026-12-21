import { ReactNode, useState } from 'react';
import * as Tabs from '@radix-ui/react-tabs';
import * as Progress from '@radix-ui/react-progress';
import { useTranslation } from 'react-i18next';
import { TFunction } from 'i18next';
import { ArrowRight } from 'lucide-react';
import { ProcessingLog, StatsResponse, RadarrSonarrStats } from '../types';
import { formatDate, formatRunDuration } from '../utils/date';
import radarrIcon from '../assets/icons/radarr.svg';
import sonarrIcon from '../assets/icons/sonarr.svg';

interface HomeTabProps {
  latestLog: ProcessingLog | null;
  latestLogLoading: boolean;
  stats: StatsResponse | null;
  getDownloadSuccessRatio: () => string;
  radarrSonarrStats: RadarrSonarrStats | null;
  radarrSonarrStatsLoading: boolean;
  radarrSonarrStatsError: string | null;
  downloadsTotal: number;
  errorsTotal: number;
  /** Opens the tab a panel summarises; each panel is one click target. */
  onNavigate: (tab: string) => void;
}

const GROUP_TITLES_VISIBLE_COUNT = 3;

// A run's statistics are only meaningful once every count field is present:
// a pre-migration processing_logs row has them all absent (undefined), while
// a run that legitimately processed nothing has them present and zero.
function hasRunStatistics(log: ProcessingLog): boolean {
  return log.movies_count !== undefined && log.movies_count !== null;
}

function parsePercent(value: string): number {
  const parsed = parseInt(value, 10);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function ratioPercent(matched: number | null, monitored: number | null): number {
  return monitored && monitored > 0 && matched !== null ? Math.round((matched / monitored) * 100) : 0;
}

interface PanelProps {
  title: string;
  tab: string;
  onNavigate: (tab: string) => void;
  className?: string;
  /** Right-hand side of the header: a state chip, or the call to action. */
  aside?: ReactNode;
  children: ReactNode;
}

// One summary panel. The heading is a button stretched over the whole panel
// (::after), so a panel stays a single stop for keyboard and screen readers.
// Interactive children (the group disclosure) sit above that layer.
function Panel({ title, tab, onNavigate, className = '', aside, children }: PanelProps) {
  return (
    <section className={`home-panel ${className}`} aria-label={title}>
      <header className="home-panel-header">
        <h3>
          <button type="button" className="home-panel-link" onClick={() => onNavigate(tab)}>{title}</button>
        </h3>
        {aside}
      </header>
      {children}
    </section>
  );
}

function Go({ label }: { label: string }) {
  return (
    <span className="home-go" aria-hidden="true">
      {label}
      <ArrowRight size={14} />
    </span>
  );
}

function GroupTitles({ groupTitles, t }: { groupTitles: string[] | null | undefined; t: TFunction }) {
  const [expanded, setExpanded] = useState(false);

  if (!groupTitles || groupTitles.length === 0) {
    return <div className="home-tags"><span className="home-caption">{t('lastRun.groupTitles')}</span><span className="home-tag">{t('lastRun.noGroupTitles')}</span></div>;
  }

  const hasOverflow = groupTitles.length > GROUP_TITLES_VISIBLE_COUNT;
  const visibleTitles = expanded || !hasOverflow ? groupTitles : groupTitles.slice(0, GROUP_TITLES_VISIBLE_COUNT);

  return (
    <div className="home-tags">
      <span className="home-caption">{t('lastRun.groupTitles')}</span>
      {/* One text node per list so the titles read as a single comma-separated run. */}
      <span className="home-tags-list">{visibleTitles.join(', ')}</span>
      {hasOverflow && !expanded && (
        <button type="button" className="home-more" onClick={() => setExpanded(true)}>
          {t('lastRun.moreGroupTitles', { count: groupTitles.length - GROUP_TITLES_VISIBLE_COUNT })}
        </button>
      )}
    </div>
  );
}

interface ServiceRowProps {
  icon: string;
  heading: string;
  monitored: number | null;
  matched: number | null;
  errorCode: string | null | undefined;
  loading: boolean;
}

function ServiceRow({ icon, heading, monitored, matched, errorCode, loading }: ServiceRowProps) {
  const { t } = useTranslation('home');
  const { t: tCommon } = useTranslation('common');
  const failed = Boolean(errorCode);
  const percent = ratioPercent(matched, monitored);

  return (
    <div className="home-service">
      <div className="home-service-head">
        <img src={icon} alt="" className="home-brand-icon" />
        <h4>{heading}</h4>
        {!loading && (
          <span className={`badge badge--dot ${failed ? 'badge-failed' : 'badge-success'}`}>
            {failed ? t('radarrSonarr.unavailable') : t('radarrSonarr.connected')}
          </span>
        )}
      </div>
      {failed ? (
        <div className="home-note is-error">{tCommon(`errors.${errorCode}`, { defaultValue: tCommon('errors.generic') })}</div>
      ) : loading ? (
        <div className="home-note">{t('radarrSonarr.loading')}</div>
      ) : (
        <>
          <div className="home-note">
            <strong className="tabular">{percent} %</strong> {t('radarrSonarr.covered')}
            {' · '}
            <strong className="tabular">{matched ?? '-'}</strong> / <strong className="tabular">{monitored ?? '-'}</strong> {t('radarrSonarr.monitored')}
          </div>
          <Progress.Root value={percent} className="progress-root">
            <Progress.Indicator className="progress-indicator" style={{ width: `${percent}%` }} />
          </Progress.Root>
        </>
      )}
    </div>
  );
}

export function HomeTab({
  latestLog, latestLogLoading,
  stats, getDownloadSuccessRatio,
  radarrSonarrStats, radarrSonarrStatsLoading, radarrSonarrStatsError,
  downloadsTotal, errorsTotal, onNavigate,
}: HomeTabProps) {
  const { t, i18n } = useTranslation('home');

  const statsAvailable = latestLog != null && hasRunStatistics(latestLog);
  const duration = latestLog ? formatRunDuration(latestLog.started_at, latestLog.completed_at) : null;

  const lastRunBadgeClass = latestLog?.status === 'success' ? 'badge-success'
    : latestLog?.status === 'failed' ? 'badge-failed'
    : 'badge-progress';
  const lastRunStatusLabel = latestLog ? t(`lastRun.status.${latestLog.status}`, { defaultValue: latestLog.status }) : '';

  const arrLoading = radarrSonarrStatsLoading && radarrSonarrStats === null && !radarrSonarrStatsError;

  const movies = stats?.by_content_type?.movies || 0;
  const shows = stats?.by_content_type?.tvshows || 0;
  const typedTotal = movies + shows;
  const moviesShare = typedTotal > 0 ? (movies / typedTotal) * 100 : 0;

  const successPercent = stats ? parsePercent(getDownloadSuccessRatio()) : 0;

  return (
    <Tabs.Content value="home" className="home-page">
      <header className="arr-header">
        <div>
          <h2 className="arr-title">{t('heading')}</h2>
          <p className="arr-subtitle">{t('subtitle')}</p>
        </div>
      </header>

      <div className="home-grid">
        <Panel
          title={t('lastRun.title')} tab="logs" onNavigate={onNavigate} className="home-panel--run"
          aside={latestLog && <span className={`badge badge--dot ${lastRunBadgeClass}`}>{lastRunStatusLabel}</span>}
        >
          {latestLogLoading && latestLog === null ? (
            <div className="home-note">{t('radarrSonarr.loading')}</div>
          ) : latestLog === null ? (
            <div className="home-note">{t('lastRun.empty')}</div>
          ) : (
            <>
              <div className="home-when">
                <strong>{formatDate(latestLog.started_at, i18n.language)}</strong> {t('lastRun.startedAt')}
                {' · '}
                {duration === null ? t('lastRun.inProgress') : `${t('lastRun.duration')}: ${duration}`}
              </div>
              {!statsAvailable ? (
                <div className="home-note">{t('lastRun.unavailable')}</div>
              ) : (
                <>
                  <dl className="home-kv">
                    <div><dd className="tabular">{latestLog.movies_count}</dd><dt>{t('lastRun.movies')}</dt></div>
                    <div><dd className="tabular">{latestLog.tv_shows_count}</dd><dt>{t('lastRun.tvShows')}</dt></div>
                    <div><dd className="tabular">{latestLog.new_items_count}</dd><dt>{t('lastRun.newItems')}</dt></div>
                    <div><dd className="tabular">{latestLog.tmdb_matched_count}</dd><dt>{t('lastRun.tmdbMatched')}</dt></div>
                    <div><dd className="tabular">{latestLog.tmdb_unmatched_count}</dd><dt>{t('lastRun.tmdbUnmatched')}</dt></div>
                  </dl>
                  <GroupTitles groupTitles={latestLog.group_titles} t={t} />
                </>
              )}
            </>
          )}
        </Panel>

        <Panel title={t('catalog.title')} tab="playlist" onNavigate={onNavigate} className="home-panel--catalog" aside={<Go label={t('catalog.open')} />}>
          <div>
            <div className="home-big tabular">{stats ? stats.total_items.toLocaleString() : '...'}</div>
            <div className="home-caption">{t('catalog.totalItems')}</div>
          </div>
          <div className="home-split" role="img" aria-label={`${movies} ${t('catalog.movies')}, ${shows} ${t('catalog.tvShows')}`}>
            <i className="is-movies" style={{ width: `${moviesShare}%` }} />
            {typedTotal > 0 && <i className="is-shows" style={{ width: `${100 - moviesShare}%` }} />}
          </div>
          <div className="home-legend">
            <span><i className="is-movies" aria-hidden="true" /><strong className="tabular">{stats?.by_content_type ? movies.toLocaleString() : '...'}</strong> {t('catalog.movies')}</span>
            <span><i className="is-shows" aria-hidden="true" /><strong className="tabular">{stats?.by_content_type ? shows.toLocaleString() : '...'}</strong> {t('catalog.tvShows')}</span>
          </div>
        </Panel>

        <Panel title={t('radarrSonarr.title')} tab="radarr-sonarr" onNavigate={onNavigate} className="home-panel--arr" aside={<Go label={t('open')} />}>
          <ServiceRow
            icon={radarrIcon} heading={t('radarrSonarr.radarrHeading')}
            monitored={radarrSonarrStats?.radarr_monitored ?? null} matched={radarrSonarrStats?.radarr_matched ?? null}
            errorCode={radarrSonarrStatsError || radarrSonarrStats?.radarr_error} loading={arrLoading}
          />
          <ServiceRow
            icon={sonarrIcon} heading={t('radarrSonarr.sonarrHeading')}
            monitored={radarrSonarrStats?.sonarr_monitored ?? null} matched={radarrSonarrStats?.sonarr_matched ?? null}
            errorCode={radarrSonarrStatsError || radarrSonarrStats?.sonarr_error} loading={arrLoading}
          />
        </Panel>

        <Panel title={t('downloads.title')} tab="downloads" onNavigate={onNavigate} className="home-panel--downloads" aside={<Go label={t('open')} />}>
          <div>
            <div className="home-big tabular">{downloadsTotal.toLocaleString()}</div>
            <div className="home-caption">{t('downloads.total')}</div>
          </div>
          <Progress.Root value={successPercent} className="progress-root">
            <Progress.Indicator className="progress-indicator" style={{ width: `${successPercent}%` }} />
          </Progress.Root>
          <div className="home-caption">
            <strong className="tabular">{stats ? getDownloadSuccessRatio() : '...'}</strong> {t('downloads.successRate')}
          </div>
        </Panel>

        <Panel title={t('errors.title')} tab="errors" onNavigate={onNavigate} className="home-panel--errors" aside={<Go label={t('errors.open')} />}>
          <div className="home-count">
            <div className="home-big tabular">{errorsTotal.toLocaleString()}</div>
            <span className={`badge badge--dot ${errorsTotal > 0 ? 'badge-failed' : 'badge-neutral'}`}>
              {errorsTotal > 0 ? t('errors.toFix') : t('errors.none')}
            </span>
          </div>
          <div className="home-caption">{t('errors.description')}</div>
        </Panel>
      </div>
    </Tabs.Content>
  );
}
