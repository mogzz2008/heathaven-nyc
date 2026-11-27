import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { describe, it } from 'node:test';
import { nearbyPlaces, nearestCoolPlace } from '../src/places.js';

const data = JSON.parse(await readFile(new URL('../data/app-data.json', import.meta.url), 'utf8'));
const elmhurst = data.zips.find((z) => z.zcta === '11373');

describe('nearbyPlaces', () => {
  it('ranks Elmhurst Library first from the Elmhurst ZIP centroid', () => {
    const rows = nearbyPlaces(elmhurst, data.places, { kinds: ['library'], limit: 5 });
    assert.equal(rows[0].name, 'Elmhurst Library (QPL)');
    assert.ok(rows[0].miles < 0.2);
    assert.equal(rows[0].address, '86-07 Broadway');
    assert.equal(rows[0].phone, '(718) 271-1020');
    assert.ok(rows[0].hours);
  });

  it('can restrict results to places that are open at a known time', () => {
    const monday = new Date('2026-11-30T20:00:00Z');
    const sunday = new Date('2026-11-29T18:00:00Z');
    const openMon = nearbyPlaces(elmhurst, data.places, { kinds: ['library'], openNow: true, now: monday, limit: 20 });
    const openSun = nearbyPlaces(elmhurst, data.places, { kinds: ['library'], openNow: true, now: sunday, limit: 20 });
    assert.ok(openMon.some((p) => p.id === 'lib-elmhurst'));
    assert.equal(openSun.some((p) => p.id === 'lib-elmhurst'), false);
  });

  it('finds Lost Battalion Hall among nearby recreation centers', () => {
    const recs = nearbyPlaces(elmhurst, data.places, { kinds: ['recreation'], limit: 8 });
    assert.ok(recs.some((p) => /Lost Battalion Hall/i.test(p.name)));
  });
});

describe('nearestCoolPlace', () => {
  it('returns an operational indoor option for the default origin', () => {
    const place = nearestCoolPlace(elmhurst, data.places);
    assert.ok(place);
    assert.ok(place.kind === 'library' || place.kind === 'recreation');
    assert.equal(place.status, 'operational');
  });
});
