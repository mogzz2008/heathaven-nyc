import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { describe, it } from 'node:test';
import { buildData } from '../tools/build-data.mjs';

const current = JSON.parse(await readFile(new URL('../data/app-data.json', import.meta.url), 'utf8'));

describe('official data', () => {
  it('rebuilds identically from the raw public extracts', async () => {
    const rebuilt = await buildData();
    assert.equal(JSON.stringify(rebuilt), JSON.stringify(current));
  });

  it('keeps official ZIP and Elmhurst neighborhood scores in range', () => {
    assert.equal(current.zips.length, 184);
    assert.equal(current.citywide.ntaCount, 197);
    const zip = current.zips.find((z) => z.zcta === '11373');
    const nta = current.ntas.find((n) => n.id === 'QN0401');
    assert.equal(zip.hvi, 3);
    assert.equal(zip.name, 'Elmhurst');
    assert.equal(nta.hvi, 3);
    assert.equal(nta.surfaceTemp, 87.7);
    assert.equal(nta.acPct, 95.3);
    assert.equal(nta.greenPct, 20.2);
    assert.equal(nta.medianIncome, 60591);
    const coronaZip = current.zips.find((z) => z.zcta === '11368');
    assert.equal(coronaZip.hvi, 4);
    for (const z of current.zips) {
      assert.ok(z.hvi >= 1 && z.hvi <= 5);
      assert.ok(Number.isFinite(z.lat) && Number.isFinite(z.lon));
    }
    const scored = current.ntas.filter((n) => n.hvi != null);
    assert.equal(scored.length, 197);
    assert.equal(scored.filter((n) => n.hvi === 5).length, current.citywide.highestRiskCount);
  });

  it('includes operational libraries with coordinates and no placeholder stubs', () => {
    const libs = current.places.filter((p) => p.kind === 'library');
    assert.equal(libs.length, 218);
    assert.ok(libs.filter((p) => p.status === 'operational').length >= 180);
    assert.ok(libs.every((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon)));
    const blob = JSON.stringify(current.places);
    assert.equal(blob.includes('TBD'), false);
    assert.equal(blob.includes('lorem'), false);
    assert.equal(blob.includes('FIXME'), false);
  });
});
