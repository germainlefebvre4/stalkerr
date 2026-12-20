import { describe, expect, it } from 'vitest';
import en from './en/suggestions.json';
import fr from './fr/suggestions.json';
import enCommon from './en/common.json';
import frCommon from './fr/common.json';

const keys = (o: object, prefix = ''): string[] =>
  Object.entries(o)
    .flatMap(([k, v]) => (typeof v === 'object' && v !== null ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`]))
    .sort();

describe('suggestions locale parity', () => {
  it('en and fr suggestions.json expose exactly the same keys', () => {
    expect(keys(fr)).toEqual(keys(en));
  });

  it('has no empty string in either language', () => {
    for (const locale of [en, fr]) {
      for (const key of keys(locale)) {
        const value = key.split('.').reduce<unknown>((acc, part) => (acc as Record<string, unknown>)[part], locale);
        expect(value, key).toBeTruthy();
      }
    }
  });

  it('provides the tab label in both languages', () => {
    expect(enCommon.tabs.suggestions).toBeTruthy();
    expect(frCommon.tabs.suggestions).toBeTruthy();
  });
});
