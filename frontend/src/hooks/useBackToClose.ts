import { useEffect, useRef } from 'react';
import { pushLayer } from '../utils/backStack';
import { useIsMobile } from './useMediaQuery';

/**
 * On mobile, going back closes this layer (side panel, or a dialog over one).
 * Layers close in the reverse order of their opening.
 */
export function useBackToClose(open: boolean, onClose: () => void) {
  const isMobile = useIsMobile();
  const closeRef = useRef(onClose);

  useEffect(() => {
    closeRef.current = onClose;
  });

  useEffect(() => {
    if (!open || !isMobile) return;
    return pushLayer(() => closeRef.current());
  }, [open, isMobile]);
}
