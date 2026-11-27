import { formatMiles, haversineMiles, walkMinutes } from './geo.js';
import { hoursSummary, isOpenAt } from './hours.js';

export const KIND_LABEL = {
  library: 'Library',
  recreation: 'Recreation center',
  pool: 'Pool',
};

export function placeDistance(origin, place) {
  const miles = haversineMiles(origin, { lat: place.lat, lon: place.lon });
  return {
    miles,
    walkMin: walkMinutes(miles),
    milesLabel: formatMiles(miles),
  };
}

/**
 * Rank cool places by walking distance from an origin.
 * Non-operational sites are excluded unless includeClosed is set.
 */
export function nearbyPlaces(origin, places, options = {}) {
  const {
    kinds = null,
    limit = 8,
    includeClosed = false,
    openNow = false,
    accessibleOnly = false,
    indoorPoolsOnly = false,
    now = new Date(),
    timeZone = 'America/New_York',
  } = options;
  if (!origin || !Number.isFinite(origin.lat) || !Number.isFinite(origin.lon)) return [];
  const kindSet = kinds && kinds.length ? new Set(kinds) : null;
  const rows = [];
  for (const place of places) {
    if (kindSet && !kindSet.has(place.kind)) continue;
    if (!includeClosed && place.status && place.status !== 'operational') continue;
    if (accessibleOnly && place.kind === 'library' && !/fully accessible/i.test(place.accessibility || '')) continue;
    if (indoorPoolsOnly && place.kind === 'pool' && !place.indoor) continue;
    let open = null;
    if (place.hours) open = isOpenAt(place.hours, now, timeZone);
    if (openNow && open !== true) continue;
    const dist = placeDistance(origin, place);
    const summary = place.hours ? hoursSummary(place.hours, now, timeZone) : { label: place.seasonal || '', open };
    rows.push({ ...place, ...dist, open, hoursLabel: summary.label });
  }
  rows.sort((a, b) => a.miles - b.miles || a.name.localeCompare(b.name));
  return limit == null ? rows : rows.slice(0, limit);
}

export function nearestCoolPlace(origin, places, now = new Date()) {
  const rows = nearbyPlaces(origin, places, { kinds: ['library', 'recreation'], includeClosed: false, limit: 1, now });
  return rows[0] || null;
}
