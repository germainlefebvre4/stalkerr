import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useIsMobile } from '../hooks/useMediaQuery';
import type { PlaylistDisplay } from '../hooks/usePlaylistDisplay';
import { ChipGroup, type ChipOption } from './ChipGroup';
import { FilterBar, type ActiveFilter } from './FilterBar';

type ContentFilter = 'all' | 'movies' | 'tvshows';
type TMDBFilter = 'all' | 'yes' | 'no';
type PlaylistView = 'items' | 'grouped';

const CONTENT_OPTIONS: ContentFilter[] = ['all', 'movies', 'tvshows'];
const STATE_OPTIONS = ['all', 'processed', 'pending', 'downloading', 'organizing', 'downloaded', 'failed'];
const TMDB_OPTIONS: TMDBFilter[] = ['all', 'yes', 'no'];

interface PlaylistFilterBarProps {
  searchName: string;
  onSearchNameChange: (value: string) => void;
  group: string;
  onGroupChange: (value: string) => void;
  type: ContentFilter;
  onTypeChange: (value: ContentFilter) => void;
  state: string;
  onStateChange: (value: string) => void;
  tmdb: TMDBFilter;
  onTMDBChange: (value: TMDBFilter) => void;
  sort: string;
  order: string;
  onSortChange: (column: string, order: 'asc' | 'desc') => void;
  view: PlaylistView;
  onViewChange: (view: PlaylistView) => void;
  display: PlaylistDisplay;
  onDisplayChange: (display: PlaylistDisplay) => void;
}

interface SwitchProps<T extends string> {
  id: string;
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}

function ViewSwitch<T extends string>({ id, label, value, options, onChange }: SwitchProps<T>) {
  return (
    <div className="control-group">
      <span className="sr-only" id={id}>{label}</span>
      <div className="segmented" role="radiogroup" aria-labelledby={id}>
        {options.map(option => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={value === option.value}
            className="segmented-option"
            data-state={value === option.value ? 'active' : 'inactive'}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

// The Playlist's filters: title search and the two view switches, which stay on
// the page at every width, then Type, State and Sort. TMDB and group are one
// disclosure away on wide screens; the phone sheet shows everything at once.
export function PlaylistFilterBar({
  searchName, onSearchNameChange, group, onGroupChange, type, onTypeChange,
  state, onStateChange, tmdb, onTMDBChange, sort, order, onSortChange,
  view, onViewChange, display, onDisplayChange,
}: PlaylistFilterBarProps) {
  const { t } = useTranslation('playlist');
  const isMobile = useIsMobile();
  const [moreOpen, setMoreOpen] = useState(false);

  const isBySeries = view === 'grouped';
  const sortPreset = sort === 'created_at' && order === 'desc'
    ? 'recent'
    : sort === 'tvg_name' && order === 'asc' ? 'az' : 'custom';

  const handleSortPreset = (preset: string) => {
    if (preset === 'recent') onSortChange('created_at', 'desc');
    else if (preset === 'az') onSortChange('tvg_name', 'asc');
  };

  const typeOptions: ChipOption[] = CONTENT_OPTIONS.map(value => ({ value, label: t(`contentFilter.${value}`) }));
  const stateOptions: ChipOption[] = STATE_OPTIONS.map(value => ({ value, label: t(`stateFilter.${value}`) }));
  const tmdbOptions: ChipOption[] = TMDB_OPTIONS.map(value => ({ value, label: t(`tmdbFilter.${value}`) }));

  const hiddenCount = [group !== '', tmdb !== 'all'].filter(Boolean).length;

  const active: ActiveFilter[] = [
    ...(type !== 'all' ? [{ key: 'type', label: t(`contentFilter.${type}`), onRemove: () => onTypeChange('all') }] : []),
    ...(state !== 'all' ? [{ key: 'state', label: t(`stateFilter.${state}`), onRemove: () => onStateChange('all') }] : []),
    ...(tmdb !== 'all' ? [{ key: 'tmdb', label: t('activeFilters.tmdb', { value: t(`tmdbFilter.${tmdb}`) }), onRemove: () => onTMDBChange('all') }] : []),
    ...(group !== '' ? [{ key: 'group', label: t('activeFilters.group', { value: group }), onRemove: () => onGroupChange('') }] : []),
  ];

  const tmdbGroup = (
    <ChipGroup caption={t('fields.tmdbEnrichment')} id="playlist-filter-tmdb" options={tmdbOptions} value={tmdb} onChange={v => onTMDBChange(v as TMDBFilter)} />
  );
  const groupField = (
    <label className="filter-group">
      <span className="filter-caption">{t('fields.groupCategory')}</span>
      <input
        type="text"
        className="custom-input filter-input"
        placeholder={t('search.byGroupPlaceholder')}
        value={group}
        onChange={e => onGroupChange(e.target.value)}
      />
    </label>
  );
  const sortSelect = (
    <select
      id="playlist-sort"
      className="custom-select filter-select"
      value={isBySeries ? 'recent' : sortPreset}
      disabled={isBySeries}
      aria-describedby={isBySeries ? 'playlist-sort-hint' : undefined}
      onChange={e => handleSortPreset(e.target.value)}
    >
      <option value="recent">{t('controls.sort.recent')}</option>
      <option value="az">{t('controls.sort.az')}</option>
      {sortPreset === 'custom' && !isBySeries && (
        <option value="custom" disabled>{t('controls.sort.custom')}</option>
      )}
    </select>
  );

  return (
    <div className="playlist-filter-bar">
      <FilterBar
        search={{
          value: searchName,
          onChange: onSearchNameChange,
          placeholder: t('controls.searchPlaceholder'),
          label: t('controls.searchLabel'),
        }}
        aside={
          <div className="playlist-view">
            <ViewSwitch
              id="playlist-display-label"
              label={t('controls.display.label')}
              value={display}
              options={(['list', 'album'] as const).map(value => ({ value, label: t(`controls.display.${value}`) }))}
              onChange={onDisplayChange}
            />
            <ViewSwitch
              id="playlist-titles-label"
              label={t('controls.titles.label')}
              value={view}
              options={[
                { value: 'items' as const, label: t('controls.titles.loose') },
                { value: 'grouped' as const, label: t('controls.titles.bySeries') },
              ]}
              onChange={onViewChange}
            />
          </div>
        }
        active={active}
        isDefault={active.length === 0}
        onReset={() => { onTypeChange('all'); onStateChange('all'); onTMDBChange('all'); onGroupChange(''); }}
      >
        <ChipGroup caption={t('controls.typeLabel')} id="playlist-filter-type" options={typeOptions} value={type} onChange={v => onTypeChange(v as ContentFilter)} />
        <ChipGroup caption={t('controls.stateLabel')} id="playlist-filter-state" options={stateOptions} value={state} onChange={onStateChange} />
        {isMobile && tmdbGroup}
        {isMobile && groupField}
        <div className="filter-group">
          <label className="filter-caption" htmlFor="playlist-sort">{t('controls.sort.label')}</label>
          {isMobile ? sortSelect : (
            <div className="filter-chips">
              {sortSelect}
              <button
                type="button"
                className="advanced-filters-toggle"
                onClick={() => setMoreOpen(open => !open)}
                aria-expanded={moreOpen}
              >
                <span className="advanced-filters-toggle-label">
                  {t('controls.moreFilters')}
                  {hiddenCount > 0 && (
                    <span className="advanced-filters-count-badge" title={t('advancedFilters.activeCount', { count: hiddenCount })}>
                      {hiddenCount}
                    </span>
                  )}
                </span>
                <ChevronDown size={16} aria-hidden="true" className={`advanced-filters-chevron${moreOpen ? ' is-open' : ''}`} />
              </button>
            </div>
          )}
        </div>
        {isBySeries && (
          <p id="playlist-sort-hint" className="control-hint">{t('controls.sort.lockedBySeries')}</p>
        )}
        {!isMobile && moreOpen && tmdbGroup}
        {!isMobile && moreOpen && groupField}
      </FilterBar>
    </div>
  );
}
