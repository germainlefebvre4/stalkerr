import { StrictMode, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { replaceURL } from '../utils/backStack';
import { useBackToClose } from './useBackToClose';

const desktopMatchMedia = window.matchMedia;

function setMobile(matches: boolean) {
  window.matchMedia = ((query: string) => ({
    ...desktopMatchMedia(query),
    matches,
  })) as typeof window.matchMedia;
}

// The history moves asynchronously: let pushes, traversals and popstate land.
const settle = () => act(() => new Promise<void>(resolve => setTimeout(resolve, 50)));

async function goBack() {
  window.history.back();
  await settle();
}

const depth = () => window.history.state?.stalkeerLayer ?? 0;

function Panels() {
  const [panel, setPanel] = useState(false);
  const [dialog, setDialog] = useState(false);
  useBackToClose(panel, () => setPanel(false));
  useBackToClose(dialog, () => setDialog(false));

  return (
    <>
      <button onClick={() => setPanel(true)}>open panel</button>
      <button onClick={() => setPanel(false)}>close panel</button>
      <button onClick={() => setDialog(true)}>open dialog</button>
      {panel && <p>panel</p>}
      {dialog && <p>dialog</p>}
    </>
  );
}

const click = async (name: string) => {
  fireEvent.click(screen.getByText(name));
  await settle();
};

describe('useBackToClose', () => {
  beforeEach(() => setMobile(true));

  afterEach(async () => {
    cleanup();
    await settle();
    window.matchMedia = desktopMatchMedia;
  });

  it('closes the panel when going back', async () => {
    render(<StrictMode><Panels /></StrictMode>);
    await click('open panel');
    expect(depth()).toBe(1);

    await goBack();

    expect(screen.queryByText('panel')).not.toBeInTheDocument();
    expect(depth()).toBe(0);
  });

  it('closes one layer at a time, the last opened first', async () => {
    render(<Panels />);
    await click('open panel');
    await click('open dialog');

    await goBack();
    expect(screen.queryByText('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('panel')).toBeInTheDocument();

    await goBack();
    expect(screen.queryByText('panel')).not.toBeInTheDocument();
  });

  it('takes its history entry away when the panel is closed otherwise', async () => {
    render(<Panels />);
    await click('open panel');

    await click('close panel');

    await waitFor(() => expect(depth()).toBe(0));
  });

  it('keeps the current query string when going back', async () => {
    window.history.replaceState(null, '', '/?page=1');
    render(<Panels />);
    await click('open panel');
    replaceURL('/?page=2');

    await goBack();

    expect(window.location.search).toBe('?page=2');
  });

  it('leaves the history alone on desktop', async () => {
    setMobile(false);
    render(<Panels />);

    await click('open panel');

    expect(depth()).toBe(0);
  });
});
