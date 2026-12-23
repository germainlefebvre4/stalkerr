import { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '../i18n';
import { Pagination } from './Pagination';

afterEach(cleanup);

function Harness({ anchorRef }: { anchorRef?: React.RefObject<HTMLElement | null> }) {
  const [page, setPage] = useState(2);
  return (
    <div data-testid="scroller" style={{ overflowY: 'auto' }}>
      <Pagination total={500} page={page} setPage={setPage} limit={10} setLimit={() => {}} limitOptions={[10, 50]} anchorRef={anchorRef} />
    </div>
  );
}

function scrolledDown(anchorRef?: React.RefObject<HTMLElement | null>) {
  render(<Harness anchorRef={anchorRef} />);
  const scroller = screen.getByTestId('scroller');
  scroller.scrollTop = 400;
  return scroller;
}

describe('Pagination scroll', () => {
  it.each(['First page', 'Previous page', 'Next page', 'Last page', '3'])('goes back to the top on "%s"', name => {
    const scroller = scrolledDown();
    fireEvent.click(screen.getByRole('button', { name }));
    expect(scroller.scrollTop).toBe(0);
  });

  it('goes back to the top on "Go to" and on a page size change', () => {
    const scroller = scrolledDown();
    fireEvent.change(screen.getByLabelText('Go to:'), { target: { value: '7' } });
    fireEvent.click(screen.getByRole('button', { name: 'Go' }));
    expect(scroller.scrollTop).toBe(0);

    scroller.scrollTop = 400;
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '50' } });
    expect(scroller.scrollTop).toBe(0);
  });

  it('stays put when "Go to" is empty', () => {
    const scroller = scrolledDown();
    fireEvent.click(screen.getByRole('button', { name: 'Go' }));
    expect(scroller.scrollTop).toBe(400);
  });

  it('brings the anchored block into view instead of going to the top', () => {
    const anchor = document.createElement('div');
    anchor.scrollIntoView = vi.fn();
    const scroller = scrolledDown({ current: anchor });
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(anchor.scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' });
    expect(scroller.scrollTop).toBe(400);
  });
});
