import { useState } from 'react';
import * as Tabs from '@radix-ui/react-tabs';
import { useTranslation } from 'react-i18next';
import { PlaylistItem, SuggestionEntry, SuggestionType } from '../types';
import { useSuggestions } from '../hooks/useSuggestions';
import { MediaOccurrenceDrawer } from './MediaOccurrenceDrawer';
import { Pagination } from './Pagination';
import { SuggestionCard } from './SuggestionCard';

const TYPE_OPTIONS: SuggestionType[] = ['all', 'movie', 'tv'];

/** Libraries consulted by the API, with the media types each one can hold. */
const LIBRARY_SERVICES: { key: 'radarr' | 'sonarr'; name: string; types: SuggestionType[] }[] = [
  { key: 'radarr', name: 'Radarr', types: ['all', 'movie'] },
  { key: 'sonarr', name: 'Sonarr', types: ['all', 'tv'] },
];

function cardKey(entry: SuggestionEntry): string {
  return `${entry.media_type}:${entry.tmdb_id}`;
}

/**
 * The Suggestions page: well-rated titles that are processed but not owned yet.
 * The tab content is mounted only while the tab is active, so the lists are
 * (re)loaded each time the user comes back to it.
 */
function SuggestionsPanel() {
  const { t, i18n } = useTranslation('suggestions');
  const {
    type, setType, page, setPage, pageSize, zone, list, total, coverage, library, loading, error, reload,
  } = useSuggestions(true);
  const [selectedItem, setSelectedItem] = useState<PlaylistItem | null>(null);

  const formatNumber = (n: number) => new Intl.NumberFormat(i18n.language).format(n);

  const handleDrawerOpenChange = (open: boolean) => {
    if (open) return;
    setSelectedItem(null);
    // The user may have queued a download: reload so an owned title disappears.
    reload();
  };

  const hasContent = zone.length > 0 || list.length > 0;
  const showInitialLoading = loading && !hasContent && !error;
  const scoresPending = !loading && !error && total === 0
    && coverage !== null && coverage.scored === 0 && coverage.eligible > 0;
  const emptyForType = !loading && !error && total === 0 && zone.length === 0 && !scoresPending;
  const showCoverageHint = coverage !== null && coverage.scored < coverage.eligible;
  // Only a configured service that could not be read, and that can hold titles
  // of the selected type, warrants a notice.
  const unavailableServices = LIBRARY_SERVICES
    .filter(service => service.types.includes(type) && library?.[service.key] === 'unavailable')
    .map(service => service.name);

  return (
    <>
      <div className="suggestions-header">
        <div>
          <h2 className="suggestions-heading">{t('heading')}</h2>
          <p className="suggestions-subtitle">{t('subtitle')}</p>
        </div>
        <button type="button" onClick={reload} className="btn-secondary suggestions-refresh">{t('refresh')}</button>
      </div>

      <div className="suggestions-type-selector segmented-tabs-list" role="group" aria-label={t('typeSelector.label')}>
        {TYPE_OPTIONS.map(option => (
          <button
            key={option}
            type="button"
            className="segmented-tabs-trigger suggestions-type-option"
            data-state={type === option ? 'active' : 'inactive'}
            aria-pressed={type === option}
            onClick={() => setType(option)}
          >
            {t(`typeSelector.${option}`)}
          </button>
        ))}
      </div>

      {showCoverageHint && coverage && (
        <p className="suggestions-coverage-hint" role="status">
          {t('coverage.hint', { scored: formatNumber(coverage.scored), eligible: formatNumber(coverage.eligible) })}
        </p>
      )}

      {unavailableServices.length > 0 && (
        <p className="suggestions-library-notice" role="status">
          {t('library.unavailable', {
            count: unavailableServices.length,
            services: new Intl.ListFormat(i18n.language, { style: 'long', type: 'conjunction' }).format(unavailableServices),
          })}
        </p>
      )}

      {error && (
        <div className="suggestions-state suggestions-state--error" role="alert">
          <p className="suggestions-state-title">{t('states.errorTitle')}</p>
          <p className="suggestions-state-body">{t('states.errorBody')}</p>
          <button type="button" className="btn-primary" onClick={reload}>{t('states.retry')}</button>
        </div>
      )}

      {showInitialLoading && (
        <p className="suggestions-state" role="status">{t('states.loading')}</p>
      )}

      {scoresPending && (
        <div className="suggestions-state">
          <p className="suggestions-state-title">{t('states.scoresPendingTitle')}</p>
          <p className="suggestions-state-body">{t('states.scoresPendingBody')}</p>
        </div>
      )}

      {emptyForType && (
        <div className="suggestions-state">
          <p className="suggestions-state-title">{t('states.emptyTitle')}</p>
          <p className="suggestions-state-body">{t('states.emptyBody')}</p>
        </div>
      )}

      {zone.length > 0 && (
        <section className="suggestions-section suggestions-zone" aria-labelledby="suggestions-zone-heading">
          <h3 id="suggestions-zone-heading" className="suggestions-section-heading">{t('recent.heading')}</h3>
          <p className="suggestions-section-subtitle">{t('recent.subtitle')}</p>
          <div className="suggestions-grid">
            {zone.map(entry => (
              <SuggestionCard key={cardKey(entry)} entry={entry} onOpen={e => setSelectedItem(e.item)} />
            ))}
          </div>
        </section>
      )}

      {list.length > 0 && (
        <section className="suggestions-section suggestions-list" aria-labelledby="suggestions-list-heading" aria-busy={loading}>
          <h3 id="suggestions-list-heading" className="suggestions-section-heading">{t('list.heading')}</h3>
          <div className="suggestions-grid">
            {list.map(entry => (
              <SuggestionCard key={cardKey(entry)} entry={entry} onOpen={e => setSelectedItem(e.item)} />
            ))}
          </div>
          <Pagination total={total} page={page} setPage={setPage} limit={pageSize} />
        </section>
      )}

      <MediaOccurrenceDrawer item={selectedItem} onOpenChange={handleDrawerOpenChange} />
    </>
  );
}

export function SuggestionsTab() {
  return (
    <Tabs.Content value="suggestions" className="card tab-panel suggestions-tab">
      <SuggestionsPanel />
    </Tabs.Content>
  );
}
