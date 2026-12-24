// On a phone, "back" (edge swipe, system gesture or button) is how a side panel
// is dismissed. The browser keeps that gesture to itself and only reports the
// history moving, so each open layer owns one history entry: going back past it
// closes the layer instead of leaving the app.

const DEPTH_KEY = 'stalkeerLayer';

interface Layer {
  close: () => void;
}

const layers: Layer[] = [];

const depthOf = (state: unknown): number =>
  (state as Record<string, number> | null)?.[DEPTH_KEY] ?? 0;

// Entries of ours below the current one. A reload keeps them, hence the read.
let depth = depthOf(window.history.state);
// A history.go() of ours has not landed yet: nothing moves until it does.
let unwinding = false;
let scheduled = false;
// The query string is the app's state: going back over our own entries must
// not bring back the one they were pushed with.
let url = window.location.href;

function sync() {
  scheduled = false;
  if (unwinding) return;
  if (layers.length > depth) {
    url = window.location.href;
    while (depth < layers.length) window.history.pushState({ [DEPTH_KEY]: ++depth }, '');
  } else if (layers.length < depth) {
    unwinding = true;
    window.history.go(layers.length - depth);
  }
}

// Deferred, so that a layer replaced by another (or remounted by StrictMode)
// leaves the history alone, and so that a closed layer has had time to leave.
function scheduleSync() {
  if (scheduled) return;
  scheduled = true;
  setTimeout(sync, 0);
}

window.addEventListener('popstate', event => {
  const wentBack = !unwinding && depthOf(event.state) < depth;
  unwinding = false;
  depth = depthOf(event.state);
  if (window.location.href !== url) window.history.replaceState(event.state, '', url);
  // Topmost first. A layer that refuses to close gets its entry back.
  if (wentBack) layers.slice(depth).reverse().forEach(layer => layer.close());
  scheduleSync();
});

// iOS only reads "back" from a thin strip along the screen edge, so a side panel
// also takes a swipe to the right from anywhere inside it.
const PANELS = '.drawer-content, .drawer-content--secondary';
// Left to the system gesture: answering it too would close two layers at once.
const EDGE_PX = 24;
const SWIPE_PX = 70;

let swipeStart: Touch | null = null;

// A drag there moves the caret, or brings back what was scrolled out of view.
function keepsTheDrag(element: Element | null): boolean {
  for (; element && !element.matches(PANELS); element = element.parentElement) {
    if (element.matches('input, textarea, select')) return true;
    if (element.scrollWidth > element.clientWidth && element.scrollLeft > 0) return true;
  }
  return false;
}

document.addEventListener('touchstart', event => {
  const target = event.target as Element;
  const [touch] = event.touches;
  const starts = event.touches.length === 1 && touch.clientX > EDGE_PX &&
    !!target.closest(PANELS) && !keepsTheDrag(target);
  swipeStart = starts ? touch : null;
}, { passive: true });

document.addEventListener('touchcancel', () => { swipeStart = null; });

document.addEventListener('touchend', event => {
  const from = swipeStart;
  swipeStart = null;
  if (!from || depth === 0 || unwinding) return;
  const [to] = event.changedTouches;
  const dx = to.clientX - from.clientX;
  if (dx >= SWIPE_PX && Math.abs(to.clientY - from.clientY) <= dx / 2) window.history.back();
});

/** Replaces the current URL without losing the layer the entry stands for. */
export function replaceURL(next: string) {
  window.history.replaceState(window.history.state, '', next);
  url = window.location.href;
}

/** Puts a layer on top of the stack; the returned function takes it off. */
export function pushLayer(close: () => void): () => void {
  const layer = { close };
  layers.push(layer);
  scheduleSync();
  return () => {
    layers.splice(layers.indexOf(layer), 1);
    scheduleSync();
  };
}
