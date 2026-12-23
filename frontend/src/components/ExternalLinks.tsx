import { useTranslation } from 'react-i18next';
import * as Tooltip from '@radix-ui/react-tooltip';
import imdbIcon from '../assets/icons/imdb.svg';
import seerrIcon from '../assets/icons/seerr.svg';
import tvdbIcon from '../assets/icons/tvdb.svg';

interface ExternalLinksProps {
  /** Each target is `null` when the id is unknown; unknown targets render nothing. */
  imdbUrl?: string | null;
  tvdbUrl?: string | null;
  /** `null` also when no Seerr address is configured. */
  seerrUrl?: string | null;
}

/**
 * Icon-only links to the title's pages on IMDb, TheTVDB and Seerr (TMDB is the badge of
 * `RatingsBadges`, which links there with or without a score). Sits next to
 * the rating badges, so it stays quiet: no border, desaturated until hovered
 * or focused. The name is carried by aria-label and a tooltip.
 */
export function ExternalLinks({ imdbUrl = null, tvdbUrl = null, seerrUrl = null }: ExternalLinksProps) {
  const { t } = useTranslation('playlist');

  const links = [
    { key: 'imdb', href: imdbUrl, icon: imdbIcon, label: t('drawer.viewOnImdb') },
    { key: 'tvdb', href: tvdbUrl, icon: tvdbIcon, label: t('drawer.viewOnTvdb') },
    { key: 'seerr', href: seerrUrl, icon: seerrIcon, label: t('drawer.openInSeerr') },
  ].filter((link): link is typeof link & { href: string } => Boolean(link.href));

  if (links.length === 0) return null;

  return (
    <Tooltip.Provider delayDuration={150}>
      <nav className="external-links" aria-label={t('drawer.externalLinks')}>
        {links.map(link => (
          <Tooltip.Root key={link.key}>
            <Tooltip.Trigger asChild>
              <a
                className="external-link"
                data-link={link.key}
                href={link.href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={link.label}
              >
                <img src={link.icon} alt="" width={26} height={26} />
              </a>
            </Tooltip.Trigger>
            <Tooltip.Portal>
              <Tooltip.Content className="settings-origin-tooltip" sideOffset={4}>
                {link.label}
                <Tooltip.Arrow className="settings-origin-tooltip-arrow" />
              </Tooltip.Content>
            </Tooltip.Portal>
          </Tooltip.Root>
        ))}
      </nav>
    </Tooltip.Provider>
  );
}
