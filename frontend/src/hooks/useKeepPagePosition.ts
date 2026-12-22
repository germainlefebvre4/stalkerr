import { useLayoutEffect, useRef } from 'react';
import { fitPageSize } from '../utils/gridPageSize';

/**
 * When the column count changes the page size (window resize, List/Album
 * switch), moves to the page that holds the first entry that was on screen.
 * `columns` is null while the album has not been measured: nothing moves then,
 * so a page number restored from the URL is left alone.
 */
export function useKeepPagePosition(
  columns: number | null,
  size: number,
  page: number,
  setPage: (page: number) => void
) {
  const previousColumns = useRef<number | null>(null);
  // Offset of the first entry, kept across successive resizes so that going
  // back and forth does not drift towards page 1.
  const anchor = useRef<{ page: number; offset: number } | null>(null);

  useLayoutEffect(() => {
    if (columns === null) return;
    const previous = previousColumns.current;
    previousColumns.current = columns;
    if (previous === null || previous === columns || page === 1) return;

    const previousSize = fitPageSize(size, previous);
    const nextSize = fitPageSize(size, columns);
    if (previousSize === nextSize) return;

    const offset = anchor.current?.page === page ? anchor.current.offset : (page - 1) * previousSize;
    const nextPage = Math.floor(offset / nextSize) + 1;
    anchor.current = { page: nextPage, offset };
    if (nextPage !== page) setPage(nextPage);
  }, [columns, size, page, setPage]);
}
