import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ManualOverrideDialog } from './ManualOverrideDialog';
import { api } from '../services/api';
import { PlaylistItem } from '../types';
import i18n from '../i18n';

vi.mock('../services/api', () => ({
  api: { searchTMDB: vi.fn(), getPlaylist: vi.fn(), forceOverride: vi.fn() },
}));

const item = { id: 1, tvg_name: 'Show S01 E01', group_title: 'Series', content_type: 'tvshows' } as PlaylistItem;
const sibling = { ...item, id: 2, tvg_name: 'Show S01 E02' };

describe('ManualOverrideDialog', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en');
    vi.mocked(api.searchTMDB).mockResolvedValue([
      { id: 10, title: 'First match', overview: '' },
      { id: 11, title: 'Second match', overview: '' },
    ] as never);
    vi.mocked(api.getPlaylist).mockResolvedValue({ data: [item, sibling] } as never);
  });

  it('collapses to the picked result, counts the batch and can show all results again', async () => {
    render(<ManualOverrideDialog isOpen onOpenChange={vi.fn()} overrideItemData={item} onSuccess={vi.fn()} />);

    fireEvent.click(await screen.findByRole('button', { name: /First match/ }));

    expect(screen.queryByRole('button', { name: /Second match/ })).toBeNull();
    expect(await screen.findByRole('button', { name: 'Force association (2 entries)' })).toBeTruthy();

    fireEvent.click(screen.getByRole('checkbox'));
    expect(screen.getByRole('button', { name: 'Force association' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Show all results (2)' }));

    expect(screen.getByRole('button', { name: /Second match/ })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /First match/ }));
    expect(screen.queryByRole('checkbox')).toBeNull();
  });
});
