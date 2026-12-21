import { useCallback, useEffect, useRef } from 'react';
import { useURLState, URLStateSchema } from './useURLState';

export type PlaylistDisplay = 'list' | 'album';

const VALID_DISPLAYS: PlaylistDisplay[] = ['list', 'album'];
const DEFAULT_DISPLAY: PlaylistDisplay = 'album';
export const PLAYLIST_DISPLAY_STORAGE_KEY = 'stalkeer_playlist_display';

const PLAYLIST_DISPLAY_URL_SCHEMA = {
  display: {
    default: DEFAULT_DISPLAY as PlaylistDisplay,
    parse: (raw: string) => raw as PlaylistDisplay,
    serialize: (v: PlaylistDisplay) => v,
    isValid: (v: PlaylistDisplay) => VALID_DISPLAYS.includes(v),
  },
} satisfies URLStateSchema;

// Own useURLState instance, like usePlaylistView, so toggling the presentation
// never touches filters, sort or pagination. The URL wins on load; without a
// valid `display` param the last stored choice applies, then the default.
export function usePlaylistDisplay() {
  const [urlState, patchURLState] = useURLState(PLAYLIST_DISPLAY_URL_SCHEMA);

  const didApplyStored = useRef(false);
  useEffect(() => {
    if (didApplyStored.current) return;
    didApplyStored.current = true;

    const raw = new URLSearchParams(window.location.search).get('display');
    if (raw !== null && VALID_DISPLAYS.includes(raw as PlaylistDisplay)) return;

    const stored = localStorage.getItem(PLAYLIST_DISPLAY_STORAGE_KEY);
    if (stored && VALID_DISPLAYS.includes(stored as PlaylistDisplay) && stored !== DEFAULT_DISPLAY) {
      patchURLState({ display: stored as PlaylistDisplay });
    }
  }, [patchURLState]);

  const setPlaylistDisplay = useCallback(
    (display: PlaylistDisplay) => {
      localStorage.setItem(PLAYLIST_DISPLAY_STORAGE_KEY, display);
      patchURLState({ display });
    },
    [patchURLState]
  );

  return { playlistDisplay: urlState.display, setPlaylistDisplay };
}
