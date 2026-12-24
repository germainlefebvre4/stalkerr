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

    expect(screen.getByText('Naming errors')).toBeInTheDocument();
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

    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));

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

    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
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

describe('App shell', () => {
  async function renderApp() {
    let container!: HTMLElement;
    await act(async () => {
      ({ container } = render(
        <I18nextProvider i18n={i18n}>
          <App />
        </I18nextProvider>
      ));
    });
    return container;
  }

  it('renders the rail with exactly one settings button on a desktop viewport', async () => {
    setMatchMedia(false);
    const container = await renderApp();

    expect(container.querySelector('.rail')).toBeInTheDocument();
    expect(container.querySelector('.mobile-tab-bar')).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Settings' })).toHaveLength(1);
  });

  it('renders the title row with exactly one settings button on a mobile viewport', async () => {
    setMatchMedia(true);
    const container = await renderApp();

    expect(container.querySelector('.rail')).not.toBeInTheDocument();
    expect(container.querySelector('.mobile-header')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Settings' })).toHaveLength(1);
  });

  it('keeps Errors off the mobile bar, and uses icons rather than emoji in navigation', async () => {
    setMatchMedia(true);
    const container = await renderApp();

    const bar = container.querySelector('.mobile-tab-bar')!;
    expect(bar.textContent).not.toContain('Errors');
    expect(bar.querySelectorAll('svg.lucide').length).toBe(6);
    expect(bar.textContent).not.toMatch(/\p{Extended_Pictographic}/u);
  });

  it('keeps the mobile bar outside the scrolling page container', async () => {
    setMatchMedia(true);
    const container = await renderApp();

    const bar = container.querySelector('.mobile-tab-bar')!;
    expect(bar.closest('.app-container')).toBeNull();
    expect(bar.parentElement).toHaveClass('app-shell');
  });

  it('writes the active tab to storage when a rail entry is chosen', async () => {
    setMatchMedia(false);
    await renderApp();

    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Downloads' }));
    expect(localStorage.getItem('stalkeer_active_tab')).toBe('downloads');
    expect(screen.getByRole('tab', { name: 'Downloads' })).toHaveAttribute('aria-current', 'page');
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

describe('App scroll on navigation', () => {
  it('opens a section at its top, and goes back up on a click on the current one', async () => {
    setMatchMedia(true);

    await act(async () => {
      render(
        <I18nextProvider i18n={i18n}>
          <App />
        </I18nextProvider>
      );
    });

    // jsdom loads no stylesheet: give the page container its mobile overflow.
    const container = document.querySelector<HTMLElement>('.app-container')!;
    container.style.overflowY = 'auto';
    const processing = screen.getByRole('button', { name: 'Processing' });

    for (const click of ['another section', 'the current one']) {
      container.scrollTop = 400;
      await act(async () => { fireEvent.click(processing); });
      expect(container.scrollTop, click).toBe(0);
    }
  });
});

describe('App startup tab preference', () => {
  async function renderApp() {
    await act(async () => {
      render(
        <I18nextProvider i18n={i18n}>
          <App />
        </I18nextProvider>
      );
    });
  }

  const activeTab = () => screen.getByRole('tab', { current: 'page' }).textContent;

  beforeEach(() => setMatchMedia(false));

  it('keeps the chosen tab when another tab was visited since', async () => {
    localStorage.setItem('stalkeer_startup_tab', 'downloads');
    localStorage.setItem('stalkeer_active_tab', 'playlist');

    await renderApp();

    expect(activeTab()).toContain('Downloads');
  });

  it('opens the last visited tab when no specific tab is chosen', async () => {
    localStorage.setItem('stalkeer_startup_tab', 'last');
    localStorage.setItem('stalkeer_active_tab', 'downloads');

    await renderApp();

    expect(activeTab()).toContain('Downloads');
  });

  it('lets the tab URL parameter win over the chosen tab', async () => {
    localStorage.setItem('stalkeer_startup_tab', 'downloads');
    window.history.replaceState(null, '', '/?tab=suggestions');

    await renderApp();

    expect(activeTab()).toContain('Suggestions');
  });

  it('stores the choice without navigating or being overwritten by navigation', async () => {
    window.history.replaceState(null, '', '/?tab=settings');
    await renderApp();

    const select = screen.getByLabelText('Startup tab') as HTMLSelectElement;
    expect(select.value).toBe('last');
    await act(async () => {
      fireEvent.change(select, { target: { value: 'downloads' } });
    });
    expect(select.value).toBe('downloads');
    expect(localStorage.getItem('stalkeer_startup_tab')).toBe('downloads');
    expect(window.location.search).toContain('tab=settings');

    await act(async () => {
      fireEvent.mouseDown(screen.getByRole('tab', { name: /Suggestions/ }));
    });
    expect(localStorage.getItem('stalkeer_startup_tab')).toBe('downloads');
  });
});
