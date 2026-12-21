/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Design-system guard: components must take colours from the CSS tokens in
 * `variables.css` (var(--…)), never from hex / rgb() / hsl() literals, so that both
 * themes stay coherent and the contrast script remains the single source of truth.
 */
const sources = import.meta.glob('./components/**/*.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

// Read with fs: vitest blanks the content of `.css` imports, even with `?raw`.
const cssDir = `${process.cwd()}/src`;
const stylesheets: Record<string, string> = Object.fromEntries(
  readdirSync(cssDir)
    .filter(name => name.endsWith('.css'))
    .map(name => [`./${name}`, readFileSync(`${cssDir}/${name}`, 'utf8')]),
);

export const COLOUR_LITERAL = /#[0-9a-fA-F]{3,8}\b|\b(?:rgb|rgba|hsl|hsla)\(/;

describe('design tokens guard', () => {
  it('scans the stylesheets', () => {
    expect(Object.keys(stylesheets).length).toBeGreaterThan(5);
    expect(stylesheets['./arr.css']).toContain('.arr-poster');
  });

  it('scans the component sources', () => {
    expect(Object.keys(sources).length).toBeGreaterThan(20);
  });

  it('keeps colour literals out of component sources', () => {
    const offenders = Object.entries(sources)
      .filter(([file]) => !file.endsWith('.test.tsx'))
      .flatMap(([file, text]) =>
        text.split('\n').flatMap((line, i) => (COLOUR_LITERAL.test(line) ? [`${file}:${i + 1}: ${line.trim()}`] : [])),
      );
    expect(offenders).toEqual([]);
  });

  it('keeps colour literals out of stylesheets (tokens live in variables.css, fonts.css has none)', () => {
    const offenders = Object.entries(stylesheets)
      .filter(([file]) => file !== './variables.css')
      .flatMap(([file, text]) =>
        text
          .replace(/\/\*[\s\S]*?\*\//g, '')
          .split('\n')
          .flatMap((line, i) => (COLOUR_LITERAL.test(line) ? [`${file}:${i + 1}: ${line.trim()}`] : [])),
      );
    expect(offenders).toEqual([]);
  });

  it('detects a literal when one is present', () => {
    expect(COLOUR_LITERAL.test("style={{ color: '#6366f1' }}")).toBe(true);
    expect(COLOUR_LITERAL.test("style={{ background: 'rgba(0, 0, 0, 0.1)' }}")).toBe(true);
    expect(COLOUR_LITERAL.test("style={{ color: 'var(--text-main)' }}")).toBe(false);
  });
});
