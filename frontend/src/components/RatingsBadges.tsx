import { useTranslation } from 'react-i18next';
import * as Tooltip from '@radix-ui/react-tooltip';
import { ItemRatings } from '../types';
import tomatoFreshIcon from '../assets/icons/tomato-fresh.svg';
import tomatoRottenIcon from '../assets/icons/tomato-rotten.svg';
import popcornFullIcon from '../assets/icons/popcorn-full.svg';
import popcornSpilledIcon from '../assets/icons/popcorn-spilled.svg';
import tmdbIcon from '../assets/icons/tmdb.svg';

/** Score from which a Rotten Tomatoes meter is "fresh" / "full". */
export const RATING_FRESH_THRESHOLD = 60;

const MDBLIST_URL = 'https://mdblist.com';
const ROTTEN_TOMATOES_ORIGIN = 'https://www.rottentomatoes.com/';

interface RatingsBadgesProps {
  /** `null` when nothing is available (not loaded, failed, or no data). */
  ratings: ItemRatings | null;
  loading: boolean;
  /** The title's TMDB page, built from its numeric TMDB id by the caller; `null` when unknown. */
  tmdbUrl?: string | null;
}

interface Badge {
  key: 'tomatometer' | 'popcornmeter' | 'tmdb';
  icon: string;
  sourceLabel: string;
  score: number;
  tooltip: string | null;
  href: string | null;
}

/**
 * The ratings row of the track details panel: Rotten Tomatoes Tomatometer and
 * Popcornmeter, and the TMDB user score. Purely presentational - all state
 * comes from props. A missing score has no badge, no placeholder and no error;
 * while loading, a fixed-height placeholder reserves the row so nothing shifts
 * when the badges appear.
 */
export function RatingsBadges({ ratings, loading, tmdbUrl = null }: RatingsBadgesProps) {
  const { t, i18n } = useTranslation('playlist');

  if (loading) {
    return <div className="ratings-row ratings-row-placeholder" data-testid="ratings-placeholder" aria-hidden="true" />;
  }
  if (!ratings) return null;

  const numberFormat = new Intl.NumberFormat(i18n.language);
  const rt = ratings.rotten_tomatoes;
  // The server builds this link from a validated path; refuse anything else
  // here too so the badge can never point off Rotten Tomatoes.
  const rtUrl = rt?.url && rt.url.startsWith(ROTTEN_TOMATOES_ORIGIN) ? rt.url : null;

  const badges: Badge[] = [];

  if (rt?.tomatometer) {
    const { score, votes } = rt.tomatometer;
    badges.push({
      key: 'tomatometer',
      icon: score >= RATING_FRESH_THRESHOLD ? tomatoFreshIcon : tomatoRottenIcon,
      sourceLabel: t('drawer.ratings.tomatometer'),
      score,
      tooltip: votes != null ? t('drawer.ratings.tomatometerVotes', { count: votes }) : null,
      href: rtUrl,
    });
  }
  if (rt?.popcornmeter) {
    const { score, votes } = rt.popcornmeter;
    badges.push({
      key: 'popcornmeter',
      icon: score >= RATING_FRESH_THRESHOLD ? popcornFullIcon : popcornSpilledIcon,
      sourceLabel: t('drawer.ratings.popcornmeter'),
      score,
      tooltip: votes != null ? t('drawer.ratings.popcornmeterVotes', { count: votes }) : null,
      href: rtUrl,
    });
  }
  if (ratings.tmdb) {
    const { score, votes } = ratings.tmdb;
    badges.push({
      key: 'tmdb',
      icon: tmdbIcon,
      sourceLabel: t('drawer.ratings.tmdb'),
      score,
      tooltip: votes != null ? t('drawer.ratings.tmdbVotes', { count: votes }) : null,
      href: tmdbUrl,
    });
  }

  if (badges.length === 0) return null;

  const showsRottenTomatoes = badges.some(b => b.key !== 'tmdb');

  return (
    <Tooltip.Provider delayDuration={150}>
      <div className="ratings-row" role="group" aria-label={t('drawer.ratings.title')}>
        {badges.map(badge => {
          const accessibleName = t('drawer.ratings.accessibleName', { source: badge.sourceLabel, score: badge.score });
          const content = (
            <>
              <img src={badge.icon} alt="" className="rating-badge-icon" width={18} height={18} />
              <span className="rating-badge-score">{numberFormat.format(badge.score)}%</span>
            </>
          );

          // A badge is a link only when its target is known; otherwise it is
          // plain content (focusable only to reach its vote-count tooltip).
          const element = badge.href ? (
            <a
              className="rating-badge rating-badge-link"
              data-rating={badge.key}
              href={badge.href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={accessibleName}
            >
              {content}
            </a>
          ) : (
            <span
              className="rating-badge"
              data-rating={badge.key}
              role="img"
              aria-label={accessibleName}
              tabIndex={badge.tooltip ? 0 : undefined}
            >
              {content}
            </span>
          );

          if (!badge.tooltip) return <span key={badge.key} className="rating-badge-wrap">{element}</span>;

          return (
            <Tooltip.Root key={badge.key}>
              <Tooltip.Trigger asChild>{element}</Tooltip.Trigger>
              <Tooltip.Portal>
                <Tooltip.Content className="settings-origin-tooltip" sideOffset={4}>
                  {badge.tooltip}
                  <Tooltip.Arrow className="settings-origin-tooltip-arrow" />
                </Tooltip.Content>
              </Tooltip.Portal>
            </Tooltip.Root>
          );
        })}
        {showsRottenTomatoes && (
          <a
            className="ratings-attribution"
            href={MDBLIST_URL}
            target="_blank"
            rel="noopener noreferrer"
            title={t('drawer.ratings.attributionTitle')}
          >
            {t('drawer.ratings.attribution')}
          </a>
        )}
      </div>
    </Tooltip.Provider>
  );
}
