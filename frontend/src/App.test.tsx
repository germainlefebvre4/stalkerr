import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import i18n from './i18n';
import App from './App';
import { api } from './services/api';

afterEach(() => {
  cleanup();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
});

function setMatchMedia(matches: boolean) {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })) as unknown as typeof window.matchMedia;
}

describe('App mobile fallback off the Erreurs tab', () => {
  it('falls back to another tab when mounted below the 768px breakpoint with errors active', async () => {
    window.history.replaceState(null, '', '/?tab=errors');
    setMatchMedia(true);

    await act(async () => {
      render(
        <I18nextProvider i18n={i18n}>
          <App />
        </I18nextProvider>
      );
    });

    // The Erreurs tab's own content must not be the active panel once the
    // mobile fallback effect has run.
    expect(screen.queryByText('Naming Errors')).not.toBeInTheDocument();
    // Its trigger is also absent from the mobile bottom tab bar.
    expect(screen.queryByText('Errors')).not.toBeInTheDocument();
  });

  it('keeps the Erreurs tab active on a desktop-width viewport', async () => {
    window.history.replaceState(null, '', '/?tab=errors');
    setMatchMedia(false);

    await act(async () => {
      render(
        <I18nextProvider i18n={i18n}>
          <App />
        </I18nextProvider>
      );
    });

    expect(screen.getByText('Naming Errors')).toBeInTheDocument();
  });
});

describe('App falls back off the removed Filtres tab', () => {
  it('falls back to Home on a mobile-width viewport ("filters" is no longer a valid tab)', async () => {
    window.history.replaceState(null, '', '/?tab=filters');
    setMatchMedia(true);

    await act(async () => {
      render(
        <I18nextProvider i18n={i18n}>
          <App />
        </I18nextProvider>
      );
    });

    expect(screen.getByText('Last Processing Run')).toBeInTheDocument();
  });

  it('falls back to Home on a desktop-width viewport ("filters" is no longer a valid tab)', async () => {
    window.history.replaceState(null, '', '/?tab=filters');
    setMatchMedia(false);

    await act(async () => {
      render(
        <I18nextProvider i18n={i18n}>
          <App />
        </I18nextProvider>
      );
    });

    expect(screen.getByText('Last Processing Run')).toBeInTheDocument();
  });
});

describe('App default tab', () => {
  it('activates Home when no tab param and no localStorage value are present', async () => {
    setMatchMedia(false);

    await act(async () => {
      render(
        <I18nextProvider i18n={i18n}>
          <App />
        </I18nextProvider>
      );
    });

    expect(screen.getByText('Last Processing Run')).toBeInTheDocument();
  });

  it('restores a previously selected tab over the Home default', async () => {
    window.history.replaceState(null, '', '/?tab=downloads');
    setMatchMedia(false);

    await act(async () => {
      render(
        <I18nextProvider i18n={i18n}>
          <App />
        </I18nextProvider>
      );
    });

    expect(screen.queryByText('Last Processing Run')).not.toBeInTheDocument();
  });
});

describe('App settings navigation', () => {
  it('replaces the active tab with the Configuration page and restores it on close', async () => {
    setMatchMedia(false);

    await act(async () => {
      render(
        <I18nextProvider i18n={i18n}>
          <App />
        </I18nextProvider>
      );
    });

    // Starts on Home.
    expect(screen.getByText('Last Processing Run')).toBeInTheDocument();

    fireEvent.click(screen.getByTitle('Settings'));

    // Home's tab content is replaced by the Configuration page - distinct
    // from the tabs, per frontend-configuration-page.
    expect(screen.queryByText('Last Processing Run')).not.toBeInTheDocument();
    expect(screen.getByText('Appearance')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Close'));

    // Home is restored, unchanged - the active tab was never touched.
    expect(screen.getByText('Last Processing Run')).toBeInTheDocument();
  });
});

describe('App settings navigation via URL', () => {
  it('opens the Configuration page directly when the URL carries tab=settings', async () => {
    window.history.replaceState(null, '', '/?tab=settings');
    setMatchMedia(false);

    await act(async () => {
      render(
        <I18nextProvider i18n={i18n}>
          <App />
        </I18nextProvider>
      );
    });

    expect(screen.getByText('Appearance')).toBeInTheDocument();
  });

  it('opens the Configuration page directly on the tab identified by settingsTab', async () => {
    window.history.replaceState(null, '', '/?tab=settings&settingsTab=advanced');
    setMatchMedia(false);

    await act(async () => {
      render(
        <I18nextProvider i18n={i18n}>
          <App />
        </I18nextProvider>
      );
    });

    expect(screen.getByRole('tab', { name: /Advanced/ })).toHaveAttribute('data-state', 'active');
  });

  it('restores the previously active main tab on Close, regardless of which Configuration-page tab was last selected', async () => {
    window.history.replaceState(null, '', '/?tab=playlist');
    setMatchMedia(false);

    await act(async () => {
      render(
        <I18nextProvider i18n={i18n}>
          <App />
        </I18nextProvider>
      );
    });

    expect(screen.getByPlaceholderText('Search by title...')).toBeInTheDocument();

    fireEvent.click(screen.getByTitle('Settings'));
    expect(screen.getByText('Appearance')).toBeInTheDocument();

    // Switch to a different Configuration-page tab before closing.
    fireEvent.mouseDown(screen.getByRole('tab', { name: /Advanced/ }));

    fireEvent.click(screen.getByText('Close'));

    expect(screen.getByPlaceholderText('Search by title...')).toBeInTheDocument();
  });
});

describe('App mobile bottom tab bar', () => {
  it('shows Home first and does not show Filtres', async () => {
    setMatchMedia(true);

    let container!: HTMLElement;
    await act(async () => {
      ({ container } = render(
        <I18nextProvider i18n={i18n}>
          <App />
        </I18nextProvider>
      ));
    });

    const labels = Array.from(container.querySelectorAll('.mobile-tab-bar-label')).map(el => el.textContent);
    expect(labels[0]).toBe('Home');
    expect(labels).not.toContain('Filters');
  });
});

describe('App Suggestions tab', () => {
  const emptyPage = {
    data: [],
    total: 0,
    limit: 20,
    offset: 0,
    total_pages: 0,
    coverage: { scored: 0, eligible: 0 },
  };

  beforeEach(() => {
    vi.spyOn(api, 'getSuggestions').mockResolvedValue(emptyPage);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  async function renderApp() {
    await act(async () => {
      render(
        <I18nextProvider i18n={i18n}>
          <App />
        </I18nextProvider>
      );
    });
  }

  it('opens the Suggestions page from a ?tab=suggestions deep link and persists it as the active tab', async () => {
    window.history.replaceState(null, '', '/?tab=suggestions');
    setMatchMedia(false);

    await renderApp();

    expect(screen.getByRole('heading', { name: 'Suggestions' })).toBeInTheDocument();
    expect(screen.queryByText('Last Processing Run')).not.toBeInTheDocument();
    expect(api.getSuggestions).toHaveBeenCalled();
    expect(localStorage.getItem('stalkeer_active_tab')).toBe('suggestions');
  });

  it('switches to the Suggestions page from the desktop tab bar', async () => {
    setMatchMedia(false);
    await renderApp();

    await act(async () => {
      fireEvent.mouseDown(screen.getByRole('tab', { name: /Suggestions/ }));
    });

    expect(screen.getByRole('heading', { name: 'Suggestions' })).toBeInTheDocument();
    expect(localStorage.getItem('stalkeer_active_tab')).toBe('suggestions');
  });

  it('restores the Suggestions tab as the startup tab', async () => {
    localStorage.setItem('stalkeer_active_tab', 'suggestions');
    setMatchMedia(false);

    await renderApp();

    expect(screen.getByRole('heading', { name: 'Suggestions' })).toBeInTheDocument();
  });

  it('shows the Suggestions entry in the mobile bottom bar together with the other mobile tabs', async () => {
    setMatchMedia(true);
    await renderApp();

    const bar = document.querySelector('.mobile-tab-bar') as HTMLElement;
    expect(bar).not.toBeNull();
    const labels = Array.from(bar.querySelectorAll('.mobile-tab-bar-label')).map(el => el.textContent);
    expect(labels).toEqual(['Home', 'Playlist', 'Suggestions', 'Processing', 'Downloads', 'Arr-Suite']);
  });

  it('opens the Suggestions page from the mobile bottom bar', async () => {
    setMatchMedia(true);
    await renderApp();

    const bar = document.querySelector('.mobile-tab-bar') as HTMLElement;
    await act(async () => {
      fireEvent.click(Array.from(bar.querySelectorAll('button')).find(b => b.textContent?.includes('Suggestions'))!);
    });

    expect(screen.getByRole('heading', { name: 'Suggestions' })).toBeInTheDocument();
  });
});
