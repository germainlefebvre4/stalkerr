import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useKeepPagePosition } from './useKeepPagePosition';
import { fitPageSize } from '../utils/gridPageSize';

function setup(columns: number | null, page: number) {
  const setPage = vi.fn();
  const hook = renderHook(
    (props: { columns: number | null; page: number }) =>
      useKeepPagePosition(props.columns, 10, props.page, setPage),
    { initialProps: { columns, page } }
  );
  return { setPage, rerender: hook.rerender };
}

describe('fitPageSize', () => {
  it('rounds up to full rows', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8].map(columns => fitPageSize(10, columns)))
      .toEqual([10, 10, 12, 12, 10, 12, 14, 16]);
  });

  it('keeps the chosen size without a grid', () => {
    expect(fitPageSize(50, 0)).toBe(50);
  });
});

describe('useKeepPagePosition', () => {
  it('leaves a restored page alone on the first measure', () => {
    const { setPage, rerender } = setup(null, 3);
    rerender({ columns: 4, page: 3 });
    expect(setPage).not.toHaveBeenCalled();
  });

  it('moves to the page holding the first entry that was on screen', () => {
    const { setPage, rerender } = setup(8, 4); // 16 per page, from entry 49
    rerender({ columns: 4, page: 4 }); // 12 per page
    expect(setPage).toHaveBeenCalledWith(5);
  });

  it('does not drift when resizing back and forth', () => {
    const { setPage, rerender } = setup(4, 5); // 12 per page, from entry 49
    rerender({ columns: 8, page: 5 }); // 16 per page
    expect(setPage).toHaveBeenLastCalledWith(4);
    rerender({ columns: 8, page: 4 });
    rerender({ columns: 4, page: 4 });
    expect(setPage).toHaveBeenLastCalledWith(5);
  });

  it('follows the switch from list to album', () => {
    const { setPage, rerender } = setup(0, 7); // 10 per page, from entry 61
    rerender({ columns: 4, page: 7 }); // 12 per page
    expect(setPage).toHaveBeenCalledWith(6);
  });
});
