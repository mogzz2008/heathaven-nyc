import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { describe, it } from 'node:test';
import { formatMiles, haversineMiles, pointInPolygons, shoelaceCentroid, walkMinutes } from '../src/geo.js';

const data = JSON.parse(await readFile(new URL('../data/app-data.json', import.meta.url), 'utf8'));

describe('distance', () => {
  it('places Elmhurst Library a few minutes from the official ZIP centroid', () => {
    const zip = data.zips.find((z) => z.zcta === '11373');
    const lib = data.places.find((p) => p.id === 'lib-elmhurst');
    const miles = haversineMiles(zip, lib);
    assert.ok(miles < 0.2, `expected a short walk, got ${miles}`);
    assert.equal(walkMinutes(miles), Math.max(1, Math.round((miles / 3) * 60)));
    assert.match(formatMiles(miles), /ft|mi/);
  });
});

describe('polygons', () => {
  it('keeps the Elmhurst ZIP centroid inside the Elmhurst neighborhood polygon', () => {
    const zip = data.zips.find((z) => z.zcta === '11373');
    const elm = data.ntas.find((n) => n.id === 'QN0401');
    assert.equal(pointInPolygons(zip.lon, zip.lat, elm.polygons), true);
    const c = shoelaceCentroid(elm.polygons[0][0]);
    assert.ok(Math.abs(c.lat - elm.lat) < 0.02);
  });
});
