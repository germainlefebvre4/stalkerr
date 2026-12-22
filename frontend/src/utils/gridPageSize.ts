/**
 * Smallest page size, at least `size`, that fills whole rows of a grid of
 * `columns`. Without a grid (0 columns: list display, or not measured yet) the
 * chosen size applies unchanged.
 */
export function fitPageSize(size: number, columns: number): number {
  return columns > 0 ? Math.ceil(size / columns) * columns : size;
}
