// Verifies that every text/background token pair in src/variables.css reaches
// WCAG AA (4.5:1) in both themes. Usage: node scripts/check-contrast.mjs
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../src/variables.css', import.meta.url), 'utf8');

function block(selectorStart) {
  const start = css.indexOf(selectorStart);
  const end = css.indexOf('\n}', start);
  return css.slice(start, end);
}

function tokens(text) {
  const map = {};
  for (const [, k, v] of text.matchAll(/--([\w-]+):\s*([^;]+);/g)) map[k] = v.trim();
  return map;
}

const dark = tokens(block(':root,\n[data-theme="dark"]'));
const light = { ...dark, ...tokens(block('[data-theme="light"]')) };

function resolve(set, value) {
  const ref = value.match(/^var\(--([\w-]+)\)$/);
  return ref ? resolve(set, set[ref[1]]) : value;
}

// Composite rgba over a solid base so tinted fills are checked as rendered.
function rgb(value, base) {
  let m = value.match(/^#([0-9a-f]{6})$/i);
  if (m) return [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16));
  m = value.match(/^rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)$/);
  if (m) {
    const a = Number(m[4]);
    return [1, 2, 3].map((i, n) => Math.round(Number(m[i]) * a + base[n] * (1 - a)));
  }
  throw new Error(`Unparsed colour: ${value}`);
}

function lum([r, g, b]) {
  const f = c => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

function ratio(a, b) {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const PAIRS = [
  ['text-main', 'bg-app'], ['text-main', 'bg-card'], ['text-secondary', 'bg-app'], ['text-secondary', 'bg-card'],
  ['text-muted', 'bg-app'], ['text-muted', 'bg-card'], ['primary-slate', 'bg-card'],
  ['accent-text', 'bg-app'], ['accent-text', 'bg-card'], ['on-accent', 'accent-button'],
  ['on-accent', 'accent-button-hover'],
  ['badge-ok-text', 'badge-ok-bg'], ['badge-pending-text', 'badge-pending-bg'],
  ['badge-error-text', 'badge-error-bg'], ['badge-missing-text', 'badge-missing-bg'],
  ['badge-active-text', 'badge-active-bg'],
  ['status-success-text', 'status-success-bg'], ['status-progress-text', 'status-progress-bg'],
  ['status-failed-text', 'status-failed-bg'], ['status-pending-text', 'status-pending-bg'],
  ['status-neutral-text', 'status-neutral-bg'],
  ['status-success-text', 'bg-card'], ['status-failed-text', 'bg-card'], ['status-pending-text', 'bg-card'],
  ...[1, 2, 3, 4, 5, 6].map(n => ['on-ink', `ink-${n}`]),
  // Worst case behind the scrim: a white poster.
  ['on-ink', 'hero-scrim', 'on-ink'],
];

let failures = 0;
for (const [name, set] of [['dark', dark], ['light', light]]) {
  const base = rgb(resolve(set, set['bg-card']), [0, 0, 0]);
  for (const [fg, bg, under] of PAIRS) {
    const bgc = rgb(resolve(set, set[bg]), under ? rgb(resolve(set, set[under]), base) : base);
    const fgc = rgb(resolve(set, set[fg]), bgc);
    const r = ratio(fgc, bgc);
    const ok = r >= 4.5;
    if (!ok) failures++;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${name.padEnd(5)} ${fg} on ${bg}: ${r.toFixed(2)}:1`);
  }
}
if (failures) {
  console.error(`\n${failures} pair(s) below 4.5:1`);
  process.exit(1);
}
console.log('\nAll pairs reach 4.5:1 in both themes.');
