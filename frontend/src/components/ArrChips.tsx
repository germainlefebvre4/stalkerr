import { useTranslation } from 'react-i18next';
import type { FileState } from '../types';
import { fichierBadgeClass, fichierBadgeKind, fichierLabel, suiviBadgeClass, suiviBadgeKind, suiviLabel, type FileCounts } from '../utils/arrStatus';
import { StatusBadge } from './StatusBadge';

// Status chips of the Radarr/Sonarr rows and episodes. The leading dot
// reinforces the colour; the meaning is always in the text.
export function SuiviChip({ monitored }: { monitored: boolean }) {
  const { t } = useTranslation('radarrSonarr');
  return <span className={`badge badge--dot ${suiviBadgeClass(monitored)}`}>{suiviLabel(t, monitored)}</span>;
}

export function FichierChip({ state, monitored, counts }: { state: FileState; monitored: boolean; counts?: FileCounts }) {
  const { t } = useTranslation('radarrSonarr');
  return <span className={`badge badge--dot ${fichierBadgeClass(state, monitored)}`}>{fichierLabel(t, state, counts)}</span>;
}

// The two verdicts in the title hero of a movie or series. A partial series
// says no count here: the line it sits on already gives it.
export function HeroArrBadges({ monitored, state }: { monitored: boolean; state: FileState }) {
  const { t } = useTranslation('radarrSonarr');
  return (
    <>
      <StatusBadge kind={suiviBadgeKind(monitored)} label={suiviLabel(t, monitored)} />
      <StatusBadge kind={fichierBadgeKind(state, monitored)} label={fichierLabel(t, state)} />
    </>
  );
}

// Playlist match chip: green when matched, a hollow dashed chip when not (an
// absence, not an error).
export function MatchChip({ matched, matchedLabel, unmatchedLabel }: { matched: boolean; matchedLabel: string; unmatchedLabel: string }) {
  return matched
    ? <span className="badge badge--dot badge-success">{matchedLabel}</span>
    : <span className="badge badge--dot badge--hollow badge-neutral">{unmatchedLabel}</span>;
}
