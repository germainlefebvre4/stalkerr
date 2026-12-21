import { useState } from 'react';
import * as Tabs from '@radix-ui/react-tabs';
import { useTranslation } from 'react-i18next';
import { SuggestionEntry, SuggestionMode, SuggestionType } from '../types';
import { suggestionKey, useSuggestions } from '../hooks/useSuggestions';
import { DismissedSuggestionsView } from './DismissedSuggestionsView';
import { MediaOccurrenceDrawer } from './MediaOccurrenceDrawer';
import { Pagination } from './Pagination';
import { SuggestionCard } from './SuggestionCard';

const TYPE_OPTIONS: SuggestionType[] = ['all', 'movie', 'tv'];
const MODE_OPTIONS: SuggestionMode[] = ['best', 'discoveries'];

/** Libraries consulted by the API, with the media types each one can hold. */
const LIBRARY_SERVICES: { key: 'radarr' | 'sonarr'; name: string; types: SuggestionType[] }[] = [
  { key: 'radarr', name: 'Radarr', types: ['all', 'movie'] },
  { key: 'sonarr', name: 'Sonarr', types: ['all', 'tv'] },
];

/**
 * The Suggestions page: well-rated titles that are processed but not owned yet.
 * The tab content is mounted only while the tab is active, so the lists are
 * (re)loaded each time the user comes back to it.
 */
function SuggestionsPanel() {
  const { t, i18n } = useTranslation('suggestions');
  const {
    type, setType, mode, setMode, genre, setGenre, decade, setDecade, clearFilters,
    page, setPage, pageSize, zone, list, total, coverage, library, facets, dismissedCount,
    dismiss, dismissing, dismissError, clearDismissError, loading, error, reload,
  } = useSuggestions(true);
  const [selectedEntry, setSelectedEntry] = useState<SuggestionEntry | null>(null);
  const [showDismissed, setShowDismissed] = useState(false);

  const formatNumber = (n: number) => new Intl.NumberFormat(i18n.language).format(n);

  const handleDrawerOpenChange = (open: boolean) => {
    if (open) return;
    setSelectedEntry(null);
    // The user may have queued a download: reload so an owned title disappears.
    reload();
  };

  // The details panel closes first, then the title is dismissed: the reload that follows
  // a dismissal refreshes the page, so the plain close-and-reload path is not needed.
  const handleDrawerDismiss = () => {
    const entry = selectedEntry;
    setSelectedEntry(null);
    if (entry) void dismiss(entry);
  };

  const handleRefresh = () => {
    clearDismissError();
    reload();
  };

  const filtersActive = genre !== '' || decade !== null;
  const filterSummary = new Intl.ListFormat(i18n.language, { style: 'long', type: 'conjunction' }).format([
    ...(genre !== '' ? [t('filters.genreSummary', { genre })] : []),
    ...(decade !== null ? [t('filters.decadeSummary', { decade })] : []),
  ]);

  // The values on offer come from the API. The selected value stays on offer even when the
  // facets no longer list it (its last title was dismissed), so the selector never lies.
  const genreOptions = facets?.genres ?? [];
  const decadeOptions = facets?.decades ?? [];
  const genreListed = genreOptions.some(g => g.name === genre);
  const decadeListed = decadeOptions.some(d => d.decade === decade);
  const showFilters = filtersActive || genreOptions.length > 0 || decadeOptions.length > 0;

  const hasContent = zone.length > 0 || list.length > 0;
  const showInitialLoading = loading && !hasContent && !error;
  const scoresPending = !loading && !error && total === 0 && !filtersActive
    && coverage !== null && coverage.scored === 0 && coverage.eligible > 0;
  const emptyForFilters = !loading && !error && total === 0 && filtersActive;
  const emptyForType = !loading && !error && total === 0 && zone.length === 0 && !scoresPending && !filtersActive;
  const showCoverageHint = coverage !== null && coverage.scored < coverage.eligible;
  // Only a configured service that could not be read, and that can hold titles
  // of the selected type, warrants a notice.
  const unavailableServices = LIBRARY_SERVICES
    .filter(service => service.types.includes(type) && library?.[service.key] === 'unavailable')
    .map(service => service.name);

  const renderCard = (entry: SuggestionEntry) => (
    <SuggestionCard
      key={suggestionKey(entry)}
      entry={entry}
      onOpen={e => setSelectedEntry(e)}
      onDismiss={e => void dismiss(e)}
      dismissing={dismissing.has(suggestionKey(entry))}
    />
  );

  return (
    <>
      <div className="suggestions-header">
        <div>
          <h2 className="suggestions-heading">{t('heading')}</h2>
          <p className="suggestions-subtitle">{t('subtitle')}</p>
        </div>
        <div className="suggestions-header-actions">
          {showDismissed ? (
            <button type="button" onClick={() => setShowDismissed(false)} className="btn-secondary suggestions-dismissed-toggle">
              {t('dismissed.back')}
            </button>
          ) : (
            <button type="button" onClick={() => setShowDismissed(true)} className="btn-secondary suggestions-dismissed-toggle">
              {t('dismissed.open', { count: dismissedCount })}
            </button>
          )}
          <button type="button" onClick={handleRefresh} className="btn-secondary suggestions-refresh">{t('refresh')}</button>
        </div>
      </div>

      {showDismissed ? (
        <DismissedSuggestionsView onRestored={reload} />
      ) : (
        <>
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

          <div className="suggestions-mode-selector segmented-tabs-list" role="group" aria-label={t('mode.label')}>
            {MODE_OPTIONS.map(option => (
              <button
                key={option}
                type="button"
                className="segmented-tabs-trigger suggestions-mode-option"
                data-state={mode === option ? 'active' : 'inactive'}
                aria-pressed={mode === option}
                onClick={() => setMode(option)}
              >
                {t(`mode.${option}`)}
              </button>
            ))}
          </div>

          {mode === 'discoveries' && (
            <p className="suggestions-rotation-notice" role="note">{t('mode.rotationNotice')}</p>
          )}

          {showFilters && (
            <div className="suggestions-filters" role="group" aria-label={t('filters.label')}>
              <label className="suggestions-filter">
                <span className="suggestions-filter-label">{t('filters.genre')}</span>
                <select
                  className="custom-select suggestions-filter-select"
                  value={genre}
                  onChange={e => setGenre(e.target.value)}
                >
                  <option value="">{t('filters.allGenres')}</option>
                  {genre !== '' && !genreListed && <option value={genre}>{genre}</option>}
                  {genreOptions.map(g => (
                    <option key={g.name} value={g.name}>
                      {t('filters.genreOption', { name: g.name, count: formatNumber(g.count) })}
                    </option>
                  ))}
                </select>
              </label>
              <label className="suggestions-filter">
                <span className="suggestions-filter-label">{t('filters.decade')}</span>
                <select
                  className="custom-select suggestions-filter-select"
                  value={decade === null ? '' : String(decade)}
                  onChange={e => setDecade(e.target.value === '' ? null : Number(e.target.value))}
                >
                  <option value="">{t('filters.allDecades')}</option>
                  {decade !== null && !decadeListed && <option value={String(decade)}>{decade}</option>}
                  {decadeOptions.map(d => (
                    <option key={d.decade} value={String(d.decade)}>
                      {t('filters.decadeOption', { decade: d.decade, count: formatNumber(d.count) })}
                    </option>
                  ))}
                </select>
              </label>
              {filtersActive && (
                <button type="button" className="btn-secondary suggestions-filters-clear" onClick={clearFilters}>
                  {t('filters.clear')}
                </button>
              )}
            </div>
          )}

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

          {dismissError && (
            <p className="suggestions-state--error suggestions-dismiss-error" role="alert">
              {t('states.dismissError')}{' '}
              <button type="button" className="suggestions-link-button" onClick={clearDismissError}>{t('states.close')}</button>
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

          {emptyForFilters && (
            <div className="suggestions-state">
              <p className="suggestions-state-title">{t('filters.emptyTitle')}</p>
              <p className="suggestions-state-body">{t('filters.emptyBody', { filters: filterSummary })}</p>
              <button type="button" className="btn-primary" onClick={clearFilters}>{t('filters.clear')}</button>
            </div>
          )}

          {zone.length > 0 && (
            <section className="suggestions-section suggestions-zone" aria-labelledby="suggestions-zone-heading">
              <h3 id="suggestions-zone-heading" className="suggestions-section-heading">{t('recent.heading')}</h3>
              <p className="suggestions-section-subtitle">{t('recent.subtitle')}</p>
              <div className="suggestions-grid">{zone.map(renderCard)}</div>
            </section>
          )}

          {list.length > 0 && (
            <section className="suggestions-section suggestions-list" aria-labelledby="suggestions-list-heading" aria-busy={loading}>
              <h3 id="suggestions-list-heading" className="suggestions-section-heading">
                {mode === 'discoveries' ? t('list.discoveriesHeading') : t('list.heading')}
              </h3>
              <div className="suggestions-grid">{list.map(renderCard)}</div>
              <Pagination total={total} page={page} setPage={setPage} limit={pageSize} />
            </section>
          )}
        </>
      )}

      <MediaOccurrenceDrawer
        item={selectedEntry?.item ?? null}
        onOpenChange={handleDrawerOpenChange}
        onDismiss={handleDrawerDismiss}
      />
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
