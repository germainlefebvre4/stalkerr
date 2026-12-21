import { describe, expect, it } from 'vitest';

/**
 * Design-system guard: components must take colours from the CSS tokens in
 * `variables.css` (var(--…)), never from hex / rgb() / hsl() literals, so that both
 * themes stay coherent and the contrast script remains the single source of truth.
 */
const sources = import.meta.glob('./components/**/*.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

export const COLOUR_LITERAL = /#[0-9a-fA-F]{3,8}\b|\b(?:rgb|rgba|hsl|hsla)\(/;

describe('design tokens guard', () => {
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

  it('detects a literal when one is present', () => {
    expect(COLOUR_LITERAL.test("style={{ color: '#6366f1' }}")).toBe(true);
    expect(COLOUR_LITERAL.test("style={{ background: 'rgba(0, 0, 0, 0.1)' }}")).toBe(true);
    expect(COLOUR_LITERAL.test("style={{ color: 'var(--text-main)' }}")).toBe(false);
  });
});
