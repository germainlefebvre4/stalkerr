import { useState } from 'react';
import * as Tabs from '@radix-ui/react-tabs';
import { ArrowLeft, EyeOff, LayoutGrid, List, RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { SuggestionEntry, SuggestionMode, SuggestionType } from '../types';
import { suggestionKey, useSuggestions, type SuggestionSection } from '../hooks/useSuggestions';
import { useIsMobile } from '../hooks/useMediaQuery';
import { ChipGroup, type ChipOption } from './ChipGroup';
import { FilterBar, type ActiveFilter } from './FilterBar';
import { DismissedSuggestionsView } from './DismissedSuggestionsView';
import { MediaOccurrenceDrawer } from './MediaOccurrenceDrawer';
import { MultiSelectFilter, type MultiSelectOption } from './MultiSelectFilter';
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
    type, setType, mode, setMode, display, setDisplay, section, setSection, genres, setGenres, decades, setDecades, clearFilters,
    page, setPage, pageSize, zone, list, total, coverage, library, facets, dismissedCount,
    dismiss, dismissing, dismissError, clearDismissError, loading, error, reload,
  } = useSuggestions(true);
  const [selectedEntry, setSelectedEntry] = useState<SuggestionEntry | null>(null);
  const [showDismissed, setShowDismissed] = useState(false);
  const isMobile = useIsMobile();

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

  const filtersActive = genres.length > 0 || decades.length > 0;
  const conjunction = new Intl.ListFormat(i18n.language, { style: 'long', type: 'conjunction' });
  const disjunction = new Intl.ListFormat(i18n.language, { style: 'long', type: 'disjunction' });
  const decadeName = (decade: number) => t('filters.decadeName', { decade });
  // Values of one filter are alternatives, the two filters add up: the sentence says so.
  const filterSummary = conjunction.format([
    ...(genres.length > 0 ? [t('filters.genreSummary', { count: genres.length, genres: disjunction.format(genres) })] : []),
    ...(decades.length > 0 ? [disjunction.format(decades.map(decade => t('filters.decadeSummary', { decade })))] : []),
  ]);

  // The values on offer come from the API, each with the number of titles it has under the
  // other filter: a value with none cannot be ticked. A selected value stays on offer even
  // when the facets no longer list it (its last title was dismissed), so it can always be
  // unchecked.
  const genreFacets = facets?.genres ?? [];
  const decadeFacets = facets?.decades ?? [];
  const genreChoices: MultiSelectOption[] = [
    ...genres.filter(name => !genreFacets.some(g => g.name === name)).map(name => ({ value: name, label: name })),
    ...genreFacets.map(g => ({ value: g.name, label: g.name, count: formatNumber(g.count), disabled: g.count === 0 })),
  ];
  const decadeChoices: MultiSelectOption[] = [
    ...decades.filter(decade => !decadeFacets.some(d => d.decade === decade)).map(decade => ({ value: String(decade), label: decadeName(decade) })),
    ...decadeFacets.map(d => ({ value: String(d.decade), label: decadeName(d.decade), count: formatNumber(d.count), disabled: d.count === 0 })),
  ];
  const showFilters = filtersActive || genreFacets.length > 0 || decadeFacets.length > 0;

  const hasContent = zone.length > 0 || list.length > 0;
  const showInitialLoading = loading && !hasContent && !error;
  const scoresPending = !loading && !error && total === 0 && !filtersActive
    && coverage !== null && coverage.scored === 0 && coverage.eligible > 0;
  // The mode, the genre and the decade only rule the ranked list: they leave with it.
  const onRanked = section === 'ranked';
  const emptyForFilters = !loading && !error && onRanked && total === 0 && filtersActive;
  const emptyForType = !loading && !error && total === 0 && (onRanked || zone.length === 0) && !scoresPending && !filtersActive;
  const emptyRecent = !loading && !error && !onRanked && zone.length === 0 && !scoresPending && !emptyForType;
  const showCoverageHint = coverage !== null && coverage.scored < coverage.eligible;
  // Only a configured service that could not be read, and that can hold titles
  // of the selected type, warrants a notice.
  const unavailableServices = LIBRARY_SERVICES
    .filter(service => service.types.includes(type) && library?.[service.key] === 'unavailable')
    .map(service => service.name);

  // One line per section: what it lists and, while some titles are unscored, how many are.
  const coverageNote = showCoverageHint && coverage && (() => {
    const counts = { scored: formatNumber(coverage.scored), eligible: formatNumber(coverage.eligible) };
    return (
      <p className="suggestions-coverage" role="status" title={t('coverage.hint', counts)}>
        {t('coverage.short', counts)}
      </p>
    );
  })();
  const sectionHead = (subtitle: string) => (
    <div className="suggestions-section-head">
      <p className="suggestions-section-subtitle">{subtitle}</p>
      {coverageNote}
    </div>
  );
  const sectionShown = onRanked ? list.length > 0 : zone.length > 0;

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
    ...(onRanked ? genres.map(genre => ({
      key: `genre:${genre}`, label: genre, onRemove: () => setGenres(genres.filter(g => g !== genre)),
    })) : []),
    ...(onRanked ? decades.map(decade => ({
      key: `decade:${decade}`, label: decadeName(decade), onRemove: () => setDecades(decades.filter(d => d !== decade)),
    })) : []),
  ];

  const rankedLabel = mode === 'discoveries' ? t('mode.discoveries') : t('list.heading');
  // No count until something is known: a "0" while loading would read as an empty section.
  const sectionTab = (value: SuggestionSection, label: string, count: number) => (
    <Tabs.Trigger value={value} className="suggestions-tab">
      {/* One run of text: the count sits on the label's baseline and wraps with it. */}
      <span>
        {label}
        {!showInitialLoading && <> <span className="suggestions-tab-count tabular">{count}</span></>}
      </span>
    </Tabs.Trigger>
  );

  // On phones a single button flips the view: it shows the one it leads to.
  const otherDisplay = display === 'list' ? 'album' : 'list';
  const OtherDisplayIcon = otherDisplay === 'album' ? LayoutGrid : List;
  const otherDisplayLabel = t(otherDisplay === 'album' ? 'display.showAlbum' : 'display.showList');

  return (
    <>
      <header className={`arr-header${isMobile && !showDismissed ? ' suggestions-header--compact' : ''}`}>
        <div className="suggestions-heading">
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
              {isMobile ? (
                <button
                  type="button"
                  className="suggestions-icon-button"
                  onClick={() => setDisplay(otherDisplay)}
                  aria-label={otherDisplayLabel}
                  title={otherDisplayLabel}
                >
                  <OtherDisplayIcon size={20} aria-hidden="true" />
                </button>
              ) : (
                <div className="suggestions-display">
                  <ViewSwitch
                    id="suggestions-display-label"
                    label={t('display.label')}
                    value={display}
                    options={(['list', 'album'] as const).map(value => ({ value, label: t(`display.${value}`) }))}
                    onChange={setDisplay}
                  />
                </div>
              )}
              <button
                type="button"
                onClick={() => setShowDismissed(true)}
                className={isMobile ? 'suggestions-icon-button' : 'btn-secondary suggestions-dismissed-toggle'}
                aria-label={t('dismissed.openCount', { count: dismissedCount })}
                title={isMobile ? t('dismissed.open') : undefined}
              >
                <EyeOff size={isMobile ? 20 : 15} aria-hidden="true" />
                {!isMobile && t('dismissed.open')}
                <span className={`${isMobile ? '' : 'suggestions-count '}tabular`} aria-hidden="true">{dismissedCount}</span>
              </button>
              <button
                type="button"
                onClick={handleRefresh}
                className={isMobile ? 'suggestions-icon-button' : 'btn-secondary arr-refresh suggestions-refresh'}
                aria-label={isMobile ? t('refresh') : undefined}
                title={isMobile ? t('refresh') : undefined}
              >
                <RefreshCw size={isMobile ? 20 : 15} aria-hidden="true" />
                {!isMobile && t('refresh')}
              </button>
            </>
          )}
        </div>
      </header>

      {showDismissed ? (
        <DismissedSuggestionsView onRestored={reload} />
      ) : (
        <Tabs.Root value={section} onValueChange={v => setSection(v as SuggestionSection)}>
          <Tabs.List className="suggestions-tabs" aria-label={t('sections.label')}>
            {sectionTab('recent', t('recent.heading'), zone.length)}
            {sectionTab('ranked', rankedLabel, total)}
          </Tabs.List>

          <FilterBar
            view={onRanked && <ChipGroup caption={t('mode.label')} id="suggestions-filter-mode" options={modeChips} value={mode} onChange={v => setMode(v as SuggestionMode)} />}
            actions={onRanked && filtersActive && (
              <button type="button" className="btn-secondary suggestions-filters-clear" onClick={clearFilters}>
                {t('filters.clear')}
              </button>
            )}
            active={activeFilters}
            isDefault={type === 'all' && !(onRanked && filtersActive)}
            // Resets what the sheet offers: the genre and the decade only on the ranked list.
            onReset={() => { setType('all'); if (onRanked) clearFilters(); }}
          >
            <ChipGroup caption={t('typeSelector.label')} id="suggestions-filter-type" options={typeChips} value={type} onChange={v => setType(v as SuggestionType)} />
            {onRanked && showFilters && (
              <>
                <MultiSelectFilter
                  id="suggestions-filter-genre"
                  caption={t('filters.genre')}
                  allLabel={t('filters.allGenres')}
                  countLabel={count => t('filters.genreCount', { count })}
                  options={genreChoices}
                  selected={genres}
                  onChange={setGenres}
                />
                <MultiSelectFilter
                  id="suggestions-filter-decade"
                  caption={t('filters.decade')}
                  allLabel={t('filters.allDecades')}
                  countLabel={count => t('filters.decadeCount', { count })}
                  options={decadeChoices}
                  selected={decades.map(String)}
                  onChange={next => setDecades(next.map(Number))}
                />
              </>
            )}
          </FilterBar>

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

          {!sectionShown && coverageNote}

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

          {emptyRecent && (
            <div className="arr-state">
              <p className="suggestions-state-title">{t('recent.emptyTitle')}</p>
              <p className="suggestions-state-body">{t('recent.emptyBody')}</p>
              <button type="button" className="btn-primary" onClick={() => setSection('ranked')}>
                {t('recent.emptyAction', { section: rankedLabel })}
              </button>
            </div>
          )}

          <Tabs.Content value="recent" className="suggestions-section suggestions-zone">
            {zone.length > 0 && (
              <>
                {sectionHead(t('recent.subtitle'))}
                <div className={gridClass}>{zone.map(entry => renderCard(entry))}</div>
              </>
            )}
          </Tabs.Content>

          <Tabs.Content value="ranked" className="suggestions-section suggestions-list" aria-busy={loading}>
            {list.length > 0 && (
              <>
                {sectionHead(mode === 'discoveries' ? t('list.discoveriesSubtitle') : t('list.subtitle'))}
                <div className={gridClass}>
                  {list.map((entry, index) => renderCard(entry, mode === 'best' ? rankOffset + index + 1 : undefined))}
                </div>
                <Pagination total={total} page={page} setPage={setPage} limit={pageSize} />
              </>
            )}
          </Tabs.Content>
        </Tabs.Root>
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
