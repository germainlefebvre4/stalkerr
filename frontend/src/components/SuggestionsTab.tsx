import { useState } from 'react';
import * as Tabs from '@radix-ui/react-tabs';
import { ArrowLeft, EyeOff, RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { SuggestionEntry, SuggestionMode, SuggestionType } from '../types';
import { suggestionKey, useSuggestions } from '../hooks/useSuggestions';
import { ChipGroup, type ChipOption } from './ChipGroup';
import { FilterBar, type ActiveFilter } from './FilterBar';
import { DismissedSuggestionsView } from './DismissedSuggestionsView';
import { MediaOccurrenceDrawer } from './MediaOccurrenceDrawer';
import { Pagination } from './Pagination';
import { SuggestionAlbumCard } from './SuggestionAlbumCard';
import { SuggestionCard } from './SuggestionCard';
import { ViewSwitch } from './ViewSwitch';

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
    type, setType, mode, setMode, display, setDisplay, genre, setGenre, decade, setDecade, clearFilters,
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

  // The list is a ranking in "Best" mode only: Discoveries is drawn afresh each week.
  const rankOffset = (page - 1) * pageSize;
  const Card = display === 'album' ? SuggestionAlbumCard : SuggestionCard;
  const gridClass = display === 'album' ? 'album-grid' : 'suggestions-grid';
  const renderCard = (entry: SuggestionEntry, rank?: number) => (
    <Card
      key={suggestionKey(entry)}
      entry={entry}
      rank={rank}
      onOpen={e => setSelectedEntry(e)}
      onDismiss={e => void dismiss(e)}
      dismissing={dismissing.has(suggestionKey(entry))}
    />
  );

  const typeChips: ChipOption[] = TYPE_OPTIONS.map(option => ({ value: option, label: t(`typeSelector.${option}`) }));
  const modeChips: ChipOption[] = MODE_OPTIONS.map(option => ({ value: option, label: t(`mode.${option}`) }));

  const activeFilters: ActiveFilter[] = [
    ...(type !== 'all' ? [{ key: 'type', label: t(`typeSelector.${type}`), onRemove: () => setType('all') }] : []),
    ...(genre !== '' ? [{ key: 'genre', label: genre, onRemove: () => setGenre('') }] : []),
    ...(decade !== null ? [{ key: 'decade', label: t('filters.decadeSummary', { decade }), onRemove: () => setDecade(null) }] : []),
  ];

  return (
    <>
      <header className="arr-header">
        <div>
          <h2 className="arr-title">{showDismissed ? t('dismissed.heading') : t('heading')}</h2>
          <p className="arr-subtitle">{showDismissed ? t('dismissed.subtitle') : t('subtitle')}</p>
        </div>
        <div className="suggestions-header-actions">
          {showDismissed ? (
            <button type="button" onClick={() => setShowDismissed(false)} className="btn-secondary suggestions-dismissed-toggle">
              <ArrowLeft size={15} aria-hidden="true" />
              {t('dismissed.back')}
            </button>
          ) : (
            <>
              <div className="suggestions-display">
                <ViewSwitch
                  id="suggestions-display-label"
                  label={t('display.label')}
                  value={display}
                  options={(['list', 'album'] as const).map(value => ({ value, label: t(`display.${value}`) }))}
                  onChange={setDisplay}
                />
              </div>
              <button type="button" onClick={() => setShowDismissed(true)} className="btn-secondary suggestions-dismissed-toggle" aria-label={t('dismissed.openCount', { count: dismissedCount })}>
                <EyeOff size={15} aria-hidden="true" />
                {t('dismissed.open')}
                <span className="suggestions-count tabular" aria-hidden="true">{dismissedCount}</span>
              </button>
              <button type="button" onClick={handleRefresh} className="btn-secondary arr-refresh suggestions-refresh">
                <RefreshCw size={15} aria-hidden="true" />
                {t('refresh')}
              </button>
            </>
          )}
        </div>
      </header>

      {showDismissed ? (
        <DismissedSuggestionsView onRestored={reload} />
      ) : (
        <>
          <FilterBar
            view={<ChipGroup caption={t('mode.label')} id="suggestions-filter-mode" options={modeChips} value={mode} onChange={v => setMode(v as SuggestionMode)} />}
            actions={filtersActive && (
              <button type="button" className="btn-secondary suggestions-filters-clear" onClick={clearFilters}>
                {t('filters.clear')}
              </button>
            )}
            active={activeFilters}
            isDefault={type === 'all' && !filtersActive}
            // A type change also clears the genre and the decade.
            onReset={() => setType('all')}
          >
            <ChipGroup caption={t('typeSelector.label')} id="suggestions-filter-type" options={typeChips} value={type} onChange={v => setType(v as SuggestionType)} />
            {showFilters && (
              <>
                <label className="filter-group suggestions-filter">
                  <span className="filter-caption">{t('filters.genre')}</span>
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
                <label className="filter-group suggestions-filter">
                  <span className="filter-caption">{t('filters.decade')}</span>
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
              </>
            )}
          </FilterBar>

          {mode === 'discoveries' && (
            <p className="suggestions-notice" role="note">{t('mode.rotationNotice')}</p>
          )}

          {showCoverageHint && coverage && (
            <p className="suggestions-notice" role="status">
              {t('coverage.hint', { scored: formatNumber(coverage.scored), eligible: formatNumber(coverage.eligible) })}
            </p>
          )}

          {unavailableServices.length > 0 && (
            <p className="suggestions-notice suggestions-notice--warning" role="status">
              {t('library.unavailable', {
                count: unavailableServices.length,
                services: new Intl.ListFormat(i18n.language, { style: 'long', type: 'conjunction' }).format(unavailableServices),
              })}
            </p>
          )}

          {dismissError && (
            <p className="suggestions-notice suggestions-notice--error" role="alert">
              {t('states.dismissError')}{' '}
              <button type="button" className="suggestions-link-button" onClick={clearDismissError}>{t('states.close')}</button>
            </p>
          )}

          {error && (
            <div className="arr-state arr-state--error" role="alert">
              <p className="suggestions-state-title">{t('states.errorTitle')}</p>
              <p className="suggestions-state-body">{t('states.errorBody')}</p>
              <button type="button" className="btn-primary" onClick={reload}>{t('states.retry')}</button>
            </div>
          )}

          {showInitialLoading && (
            <p className="arr-state" role="status">{t('states.loading')}</p>
          )}

          {scoresPending && (
            <div className="arr-state">
              <p className="suggestions-state-title">{t('states.scoresPendingTitle')}</p>
              <p className="suggestions-state-body">{t('states.scoresPendingBody')}</p>
            </div>
          )}

          {emptyForType && (
            <div className="arr-state">
              <p className="suggestions-state-title">{t('states.emptyTitle')}</p>
              <p className="suggestions-state-body">{t('states.emptyBody')}</p>
            </div>
          )}

          {emptyForFilters && (
            <div className="arr-state">
              <p className="suggestions-state-title">{t('filters.emptyTitle')}</p>
              <p className="suggestions-state-body">{t('filters.emptyBody', { filters: filterSummary })}</p>
              <button type="button" className="btn-primary" onClick={clearFilters}>{t('filters.clear')}</button>
            </div>
          )}

          {zone.length > 0 && (
            <section className="suggestions-section suggestions-zone" aria-labelledby="suggestions-zone-heading">
              <h3 id="suggestions-zone-heading" className="suggestions-section-heading">
                {t('recent.heading')} <span className="suggestions-count tabular" aria-hidden="true">{zone.length}</span>
              </h3>
              <p className="suggestions-section-subtitle">{t('recent.subtitle')}</p>
              <div className={gridClass}>{zone.map(entry => renderCard(entry))}</div>
            </section>
          )}

          {list.length > 0 && (
            <section className="suggestions-section suggestions-list" aria-labelledby="suggestions-list-heading" aria-busy={loading}>
              <h3 id="suggestions-list-heading" className="suggestions-section-heading">
                {mode === 'discoveries' ? t('list.discoveriesHeading') : t('list.heading')}{' '}
                <span className="suggestions-count tabular" aria-hidden="true">{total}</span>
              </h3>
              <p className="suggestions-section-subtitle">{mode === 'discoveries' ? t('list.discoveriesSubtitle') : t('list.subtitle')}</p>
              <div className={gridClass}>
                {list.map((entry, index) => renderCard(entry, mode === 'best' ? rankOffset + index + 1 : undefined))}
              </div>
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
    <Tabs.Content value="suggestions" className="suggestions-page">
      <SuggestionsPanel />
    </Tabs.Content>
  );
}
