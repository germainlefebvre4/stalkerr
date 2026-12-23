import React from 'react';
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useIsMobile } from '../hooks/useMediaQuery';
import { scrollToTop } from '../utils/scrollToTop';

interface PaginationProps {
  total: number;
  page: number;
  setPage: React.Dispatch<React.SetStateAction<number>>;
  limit: number;
  setLimit?: (limit: number) => void;
  limitOptions?: number[];
  /** Size actually served for an option, when a grid rounds it up to full rows. */
  pageSizeFor?: (option: number) => number;
  /**
   * Start of the paged block when it is only part of the view: a page change
   * keeps it in sight instead of scrolling to the top.
   */
  anchorRef?: React.RefObject<HTMLElement | null>;
}

export function Pagination({
  total,
  page,
  setPage,
  limit,
  setLimit,
  limitOptions,
  pageSizeFor = option => option,
  anchorRef,
}: PaginationProps) {
  const { t } = useTranslation('playlist');
  const isMobile = useIsMobile();
  const [gotoPageInput, setGotoPageInput] = React.useState('');
  const navRef = React.useRef<HTMLElement>(null);

  const pageSize = pageSizeFor(limit);
  const totalPages = Math.ceil(total / pageSize);

  // Only on a click here: a resize or a filter changing the page must not scroll.
  const showPageStart = () => {
    if (anchorRef) anchorRef.current?.scrollIntoView?.({ block: 'nearest' });
    else if (navRef.current) scrollToTop(navRef.current);
  };

  const goTo = (next: React.SetStateAction<number>) => {
    setPage(next);
    showPageStart();
  };

  const handleGotoPage = () => {
    const parsed = parseInt(gotoPageInput, 10);
    if (!isNaN(parsed)) {
      goTo(Math.min(Math.max(1, parsed), totalPages));
    }
    setGotoPageInput('');
  };

  if (total === 0) return null;

  const atStart = page === 1;
  const atEnd = page === totalPages;

  return (
    <nav ref={navRef} className="pagination" aria-label={t('pagination.label')}>
      <div className="pagination-info">
        <span className="pagination-summary tabular">
          {t('pagination.showing', {
            from: (page - 1) * pageSize + 1,
            to: Math.min(page * pageSize, total),
            total,
          })}
        </span>

        {limitOptions && setLimit && (
          <label className="pagination-limit">
            <span>{t('pagination.show')}</span>
            <select
              value={limit}
              onChange={e => {
                setLimit(parseInt(e.target.value, 10));
                showPageStart();
              }}
              className="custom-select pagination-select"
            >
              {limitOptions.map(option => (
                <option key={option} value={option}>{pageSizeFor(option)}</option>
              ))}
            </select>
            <span>{t('pagination.perPage')}</span>
          </label>
        )}
      </div>

      {totalPages > 1 && (
        <div className="pagination-controls">
          <button type="button" disabled={atStart} onClick={() => goTo(1)} className="btn-secondary pagination-btn" title={t('pagination.firstPage')} aria-label={t('pagination.firstPage')}>
            <ChevronsLeft size={16} aria-hidden="true" />
          </button>
          <button type="button" disabled={atStart} onClick={() => goTo(p => Math.max(1, p - 1))} className="btn-secondary pagination-btn" title={t('pagination.prevPage')} aria-label={t('pagination.prevPage')}>
            <ChevronLeft size={16} aria-hidden="true" />
          </button>

          {isMobile ? (
            <span className="pagination-page tabular">{t('pagination.page', { current: page, total: totalPages })}</span>
          ) : (
            getPaginationRange(page, totalPages).map((p, index) => {
              if (p === '...') {
                return <span key={`ellipsis-${index}`} className="pagination-ellipsis" aria-hidden="true">…</span>;
              }
              return (
                <button
                  type="button"
                  key={`page-${p}`}
                  onClick={() => goTo(p as number)}
                  className={`${page === p ? 'btn-primary' : 'btn-secondary'} pagination-btn tabular`}
                  aria-current={page === p ? 'page' : undefined}
                >
                  {p}
                </button>
              );
            })
          )}

          <button type="button" disabled={atEnd} onClick={() => goTo(p => Math.min(totalPages, p + 1))} className="btn-secondary pagination-btn" title={t('pagination.nextPage')} aria-label={t('pagination.nextPage')}>
            <ChevronRight size={16} aria-hidden="true" />
          </button>
          <button type="button" disabled={atEnd} onClick={() => goTo(totalPages)} className="btn-secondary pagination-btn" title={t('pagination.lastPage')} aria-label={t('pagination.lastPage')}>
            <ChevronsRight size={16} aria-hidden="true" />
          </button>

          {!isMobile && (
            <div className="pagination-goto">
              <label htmlFor="pagination-goto-input">{t('pagination.goTo')}</label>
              <input
                id="pagination-goto-input"
                type="number"
                min={1}
                max={totalPages}
                value={gotoPageInput}
                onChange={e => setGotoPageInput(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') handleGotoPage(); }}
                placeholder={String(page)}
                className="custom-input pagination-input"
              />
              <button type="button" onClick={handleGotoPage} className="btn-secondary pagination-btn">
                {t('pagination.go')}
              </button>
            </div>
          )}
        </div>
      )}
    </nav>
  );
}

function getPaginationRange(current: number, total: number): (number | string)[] {
  const range: number[] = [];
  const delta = 1;

  for (let i = 1; i <= total; i++) {
    if (i === 1 || i === total || (i >= current - delta && i <= current + delta)) {
      range.push(i);
    }
  }

  const result: (number | string)[] = [];
  let prev: number | null = null;
  for (const i of range) {
    if (prev !== null) {
      if (i - prev === 2) {
        result.push(prev + 1);
      } else if (i - prev > 2) {
        result.push('...');
      }
    }
    result.push(i);
    prev = i;
  }
  return result;
}
