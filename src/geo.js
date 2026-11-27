/** Earth radius in statute miles (WGS84 mean). */
export const EARTH_MILES = 3958.7613;
/** Typical walking speed used for travel-time estimates. */
export const WALK_MPH = 3;

export function toRad(deg) {
  return (deg * Math.PI) / 180;
}

export function haversineMiles(a, b) {
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const sinLat = Math.sin(dLat / 2);
  const sinLon = Math.sin(dLon / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLon * sinLon;
  return 2 * EARTH_MILES * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function walkMinutes(miles) {
  if (!Number.isFinite(miles) || miles < 0) return null;
  return Math.max(1, Math.round((miles / WALK_MPH) * 60));
}

export function formatMiles(miles) {
  if (!Number.isFinite(miles)) return '';
  if (miles < 0.1) return `${Math.round(miles * 5280)} ft`;
  if (miles < 10) return `${miles.toFixed(1)} mi`;
  return `${Math.round(miles)} mi`;
}

/** Ray-casting point-in-polygon. Ring is [[lon,lat], ...], possibly closed. */
export function pointInRing(lon, lat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect =
      yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi + 0.0) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function pointInPolygons(lon, lat, polygons) {
  if (!polygons) return false;
  return polygons.some((rings) => {
    if (!rings.length) return false;
    if (!pointInRing(lon, lat, rings[0])) return false;
    for (let i = 1; i < rings.length; i += 1) {
      if (pointInRing(lon, lat, rings[i])) return false;
    }
    return true;
  });
}

export function shoelaceCentroid(ring) {
  if (!ring || ring.length < 3) return null;
  let area = 0;
  let cx = 0;
  let cy = 0;
  const n = ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1]
    ? ring.length - 1
    : ring.length;
  for (let i = 0; i < n; i += 1) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[(i + 1) % n];
    const cross = x1 * y2 - x2 * y1;
    area += cross;
    cx += (x1 + x2) * cross;
    cy += (y1 + y2) * cross;
  }
  area *= 0.5;
  if (Math.abs(area) < 1e-12) {
    let sx = 0;
    let sy = 0;
    for (let i = 0; i < n; i += 1) {
      sx += ring[i][0];
      sy += ring[i][1];
    }
    return { lon: sx / n, lat: sy / n };
  }
  return { lon: cx / (6 * area), lat: cy / (6 * area) };
}

export function bboxOfRings(polygons) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const rings of polygons || []) {
    for (const ring of rings) {
      for (const [x, y] of ring) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (!Number.isFinite(minX)) return null;
  return { minLon: minX, minLat: minY, maxLon: maxX, maxLat: maxY };
}

/** Web-Mercator-ish projection scaled to a NYC bounding box, y up in screen space inverted later. */
export const NYC_BOUNDS = {
  minLon: -74.26,
  minLat: 40.49,
  maxLon: -73.7,
  maxLat: 40.92,
};

export function project(lon, lat, width, height, pad = 8, bounds = NYC_BOUNDS) {
  const x = pad + ((lon - bounds.minLon) / (bounds.maxLon - bounds.minLon)) * (width - pad * 2);
  const y = pad + ((bounds.maxLat - lat) / (bounds.maxLat - bounds.minLat)) * (height - pad * 2);
  return [x, y];
}

export function unproject(x, y, width, height, pad = 8, bounds = NYC_BOUNDS) {
  const lon = bounds.minLon + ((x - pad) / (width - pad * 2)) * (bounds.maxLon - bounds.minLon);
  const lat = bounds.maxLat - ((y - pad) / (height - pad * 2)) * (bounds.maxLat - bounds.minLat);
  return { lon, lat };
}

export function boroughFromNta(code) {
  const prefix = String(code || '').slice(0, 2).toUpperCase();
  return { BX: 'Bronx', BK: 'Brooklyn', MN: 'Manhattan', QN: 'Queens', SI: 'Staten Island' }[prefix] || '';
}

export function median(values) {
  const xs = values.filter((v) => Number.isFinite(v)).slice().sort((a, b) => a - b);
  if (!xs.length) return null;
  const mid = Math.floor(xs.length / 2);
  return xs.length % 2 ? xs[mid] : (xs[mid - 1] + xs[mid]) / 2;
}
