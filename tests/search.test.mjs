import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { describe, it } from 'node:test';
import { searchPlaces } from '../src/search.js';

const data = JSON.parse(await readFile(new URL('../data/app-data.json', import.meta.url), 'utf8'));
const scored = data.ntas.filter((n) => n.hvi != null);

describe('searchPlaces', () => {
  it('ranks an exact ZIP first', () => {
    const hits = searchPlaces('11373', { zips: data.zips, ntas: scored });
    assert.equal(hits[0].type, 'zip');
    assert.equal(hits[0].zip.zcta, '11373');
    assert.equal(hits[0].zip.name, 'Elmhurst');
  });

  it('finds Elmhurst by name and tolerates a typo', () => {
    const exact = searchPlaces('Elmhurst', { zips: data.zips, ntas: scored });
    assert.ok(exact.some((h) => h.type === 'nta' && h.nta.id === 'QN0401'));
    const typo = searchPlaces('Elmhust', { zips: data.zips, ntas: scored });
    assert.ok(typo[0].label.startsWith('Elmhurst'), typo[0].label);
    assert.equal(/East Elmhurst/.test(typo[0].label), false);
  });

  it('finds Corona, a higher-risk neighbor of Elmhurst', () => {
    const hits = searchPlaces('Corona', { zips: data.zips, ntas: scored });
    assert.ok(hits.some((h) => h.type === 'nta' && h.nta.name === 'Corona'));
  });

  it('does not fuzzy-match nearby ZIP numbers', () => {
    const hits = searchPlaces('Elmhurst 11373', { zips: data.zips, ntas: scored });
    assert.equal(hits[0].zip?.zcta, '11373');
    assert.equal(hits.some((h) => /Arverne|Bayside|Astoria/.test(h.label)), false, hits.map((h) => h.label).join('; '));
  });
});
