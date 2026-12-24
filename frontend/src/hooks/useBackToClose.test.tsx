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
      {panel && (
        <div className="drawer-content">
          <p>panel</p>
          <input aria-label="search" />
          <div data-testid="scroller" style={{ overflowX: 'auto' }}>wide table</div>
        </div>
      )}
      {dialog && <p>dialog</p>}
    </>
  );
}

const click = async (name: string) => {
  fireEvent.click(screen.getByText(name));
  await settle();
};

async function swipe(target: Element, from: [number, number], to: [number, number]) {
  const touch = ([clientX, clientY]: [number, number]) => [{ clientX, clientY }];
  fireEvent.touchStart(target, { touches: touch(from) });
  fireEvent.touchEnd(target, { touches: [], changedTouches: touch(to) });
  await settle();
}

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

  it('closes the panel on a swipe to the right from inside it', async () => {
    render(<Panels />);
    await click('open panel');

    await swipe(screen.getByText('panel'), [150, 300], [260, 320]);

    expect(screen.queryByText('panel')).not.toBeInTheDocument();
    expect(depth()).toBe(0);
  });

  it.each<[string, [number, number], [number, number]]>([
    ['to the left', [260, 300], [150, 300]],
    ['too short', [150, 300], [190, 300]],
    ['mostly vertical', [150, 300], [230, 450]],
    ['from the edge, which belongs to the system', [10, 300], [200, 300]],
  ])('keeps the panel open on a swipe %s', async (_, from, to) => {
    render(<Panels />);
    await click('open panel');

    await swipe(screen.getByText('panel'), from, to);

    expect(screen.getByText('panel')).toBeInTheDocument();
  });

  it('leaves a swipe to a text field or to content that can scroll back', async () => {
    render(<Panels />);
    await click('open panel');
    const scroller = screen.getByTestId('scroller');
    Object.defineProperties(scroller, {
      scrollWidth: { value: 600 },
      clientWidth: { value: 300 },
      scrollLeft: { value: 100 },
    });

    await swipe(scroller, [150, 300], [260, 300]);
    await swipe(screen.getByLabelText('search'), [150, 300], [260, 300]);

    expect(screen.getByText('panel')).toBeInTheDocument();
  });

  it('leaves the history alone on desktop', async () => {
    setMobile(false);
    render(<Panels />);

    await click('open panel');

    expect(depth()).toBe(0);
  });
});
