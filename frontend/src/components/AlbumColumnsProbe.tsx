import { useLayoutEffect, useRef } from 'react';

const RESIZE_SETTLE_MS = 150;

interface AlbumColumnsProbeProps {
  onColumns: (columns: number) => void;
}

/**
 * Reports how many columns the album grid currently has. It is an empty, hidden
 * `.album-grid`, so the stylesheet stays the only definition of the columns and
 * the count is known before any card is loaded.
 */
export function AlbumColumnsProbe({ onColumns }: AlbumColumnsProbeProps) {
  const gridRef = useRef<HTMLDivElement>(null);
  const report = useRef(onColumns);

  useLayoutEffect(() => {
    report.current = onColumns;
  }, [onColumns]);

  useLayoutEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;

    const measure = () => {
      const tracks = getComputedStyle(grid).gridTemplateColumns;
      if (!tracks || tracks === 'none') return;
      report.current(tracks.trim().split(/\s+/).length);
    };

    measure();
    let timer: number | undefined;
    const observer = new ResizeObserver(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(measure, RESIZE_SETTLE_MS);
    });
    observer.observe(grid);
    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
    };
  }, []);

  return (
    <div className="album-probe" aria-hidden="true">
      <div ref={gridRef} className="album-grid" />
    </div>
  );
}
