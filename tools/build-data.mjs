import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseHours } from '../src/hours.js';
import { boroughFromNta, median, shoelaceCentroid } from '../src/geo.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const raw = (...p) => join(root, 'data-raw', ...p);

function by(key) {
  return (a, b) => (a[key] < b[key] ? -1 : a[key] > b[key] ? 1 : 0);
}

function num(v, digits) {
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return digits == null ? n : Number(n.toFixed(digits));
}

function titleCase(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/(^|[\s/'-])([a-z])/g, (m) => m.toUpperCase())
    .replace(/\bPo\b/g, 'PO')
    .replace(/\bNy\b/g, 'NY')
    .replace(/\bNyc\b/g, 'NYC')
    .replace(/\bQpl\b/g, 'QPL')
    .replace(/\bNypl\b/g, 'NYPL')
    .replace(/\bBpl\b/g, 'BPL')
    .replace(/([A-Za-z])'S\b/g, "$1's");
}

function cleanName(text) {
  return String(text || '')
    .replace(/\s+/g, ' ')
    .replace(/\s+,/g, ',')
    .trim();
}

function libraryKey(name) {
  return cleanName(name)
    .toLowerCase()
    .replace(/,?\s*(qpl|nypl|bpl|queens public library|brooklyn public library|new york public library)$/i, '')
    .replace(/\b(branch|library)\b/g, '')
    .replace(/[^a-z0-9]+/g, '')
    .trim();
}

function recKey(name) {
  return cleanName(name)
    .toLowerCase()
    .replace(/^nyc parks\s*-?\s*/i, '')
    .replace(/^camp\s+/i, '')
    .replace(/\s+day camp$/i, '')
    .replace(/[’']/g, '')
    .replace(/\bpark and\b/g, '')
    .replace(/\bstreet\b/g, 'st')
    .replace(/\breverend\b/g, 'rev')
    .replace(/^john hansborough\b/, 'hansborough')
    .replace(/\b(recreation center|rec center)\b/g, 'rec')
    .replace(/[^a-z0-9]+/g, '')
    .trim();
}

function websiteUrl(value) {
  if (!value) return '';
  if (typeof value === 'string') return value;
  return value.url || '';
}

function poolCentroid(polygon) {
  if (!polygon || !polygon.coordinates) return null;
  const type = polygon.type;
  let ring;
  if (type === 'Polygon') ring = polygon.coordinates[0];
  else if (type === 'MultiPolygon') ring = polygon.coordinates[0][0];
  if (!ring) return null;
  return shoelaceCentroid(ring);
}

function decodeTopology(topo) {
  const { scale, translate } = topo.transform;
  const decodedArcs = topo.arcs.map((arc) => {
    let x = 0;
    let y = 0;
    return arc.map(([dx, dy]) => {
      x += dx;
      y += dy;
      return [Number((x * scale[0] + translate[0]).toFixed(5)), Number((y * scale[1] + translate[1]).toFixed(5))];
    });
  });

  function resolveArc(index) {
    const pts = index >= 0 ? decodedArcs[index] : decodedArcs[~index].slice().reverse();
    return pts;
  }

  function decodeRing(indexes) {
    const ring = [];
    for (const index of indexes) {
      const pts = resolveArc(index);
      const start = ring.length ? 1 : 0;
      for (let i = start; i < pts.length; i += 1) ring.push(pts[i]);
    }
    return ring;
  }

  function decodeGeom(geom) {
    if (!geom || geom.type === 'GeometryCollection') return [];
    if (geom.type === 'Polygon') return [geom.arcs.map(decodeRing)];
    if (geom.type === 'MultiPolygon') return geom.arcs.map((poly) => poly.map(decodeRing));
    return [];
  }

  return { decodeGeom };
}

/** Drop nearly-colinear points while keeping the first/last vertex of each ring. */
function simplifyRing(ring, minDeg = 0.00012) {
  if (!ring || ring.length <= 8) return ring;
  const closed = ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1];
  const pts = closed ? ring.slice(0, -1) : ring.slice();
  const kept = [pts[0]];
  for (let i = 1; i < pts.length - 1; i += 1) {
    const [ax, ay] = kept[kept.length - 1];
    const [bx, by] = pts[i];
    const [cx, cy] = pts[i + 1];
    const area = Math.abs((bx - ax) * (cy - ay) - (by - ay) * (cx - ax));
    const base = Math.hypot(cx - ax, cy - ay) || 1;
    if (area / base >= minDeg) kept.push(pts[i]);
  }
  kept.push(pts[pts.length - 1]);
  if (closed) kept.push(kept[0]);
  return kept;
}

async function loadJson(name) {
  return JSON.parse(await readFile(raw(name), 'utf8'));
}

async function loadCsv(name) {
  const text = await readFile(raw(name), 'utf8');
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim());
  const headers = parseCsvLine(lines[0]);
  return lines.slice(1).map((line) => {
    const cells = parseCsvLine(line);
    const row = {};
    headers.forEach((h, i) => {
      row[h] = cells[i] ?? '';
    });
    return row;
  });
}

function parseCsvLine(line) {
  const out = [];
  let cur = '';
  let inQ = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQ) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else inQ = false;
      } else cur += ch;
    } else if (ch === '"') inQ = true;
    else if (ch === ',') {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out;
}

export async function buildData() {
  const [
    zipHviRaw,
    ntaHviRows,
    ntaZipRows,
    librariesRaw,
    facLibs,
    qplRows,
    recRaw,
    poolsRaw,
    topo,
    modzctaRows,
    zctaCross,
    censusRows,
  ] = await Promise.all([
    loadJson('hvi-zip-4mhf-duep.json'),
    loadCsv('hvi-nta-2020.csv'),
    loadJson('nta_zip_collapsed.json'),
    loadJson('libraries-i7jb-7jku.json'),
    loadJson('facilities-public-libraries.json'),
    loadJson('queens-library-branches-kh3d-xhq7.json'),
    loadJson('facilities-recreation-centers.json'),
    loadJson('parks-pools-y5rm-wagw.json'),
    loadJson('NTA_2020.topo.json'),
    loadCsv('modzcta-names.csv'),
    loadCsv('ZCTA-to-MODZCTA.csv'),
    loadCsv('zcta-centroids-census-2020.csv'),
  ]);

  const ntaToZips = new Map();
  for (const row of ntaZipRows) {
    const id = row.NTACode;
    const zips = String(row.zipcode || '')
      .split(',')
      .map((z) => z.trim())
      .filter((z) => /^\d{5}$/.test(z));
    ntaToZips.set(id, [...new Set(zips)].sort());
  }

  const { decodeGeom } = decodeTopology(topo);
  const topoObject = topo.objects.collection;
  const ntaShapes = new Map();
  for (const geom of topoObject.geometries) {
    const props = geom.properties || {};
    const id = props.NTA2020 || props.NTACode;
    if (!id) continue;
    const polygons = decodeGeom(geom).map((rings) => rings.map((r) => simplifyRing(r)));
    let best = null;
    let bestArea = -1;
    for (const rings of polygons) {
      const c = shoelaceCentroid(rings[0]);
      if (!c) continue;
      let area = 0;
      const ring = rings[0];
      for (let i = 0; i < ring.length - 1; i += 1) {
        area += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
      }
      area = Math.abs(area);
      if (area > bestArea) {
        bestArea = area;
        best = c;
      }
    }
    ntaShapes.set(id, {
      id,
      name: props.GEONAME || '',
      polygons,
      lon: best?.lon ?? null,
      lat: best?.lat ?? null,
    });
  }

  const hviByNta = new Map();
  for (const row of ntaHviRows) {
    hviByNta.set(row.NTACode, {
      id: row.NTACode,
      name: row.GEONAME,
      cdta: row.CDTACode,
      hvi: num(row.HVI_RANK),
      surfaceTemp: num(row.SURFACE_TEMP, 1),
      medianIncome: Math.round(num(row.MEDIAN_INCOME)),
      greenPct: num(row.GREENSPACE, 1),
      acPct: num(row.PCT_HOUSEHOLDS_AC, 1),
      blackPct: num(row.PCT_BLACK_POP, 1),
    });
  }

  const ntas = [];
  for (const [id, shape] of ntaShapes) {
    const hvi = hviByNta.get(id);
    const borough = boroughFromNta(id);
    ntas.push({
      id,
      name: hvi?.name || shape.name,
      borough,
      cdta: hvi?.cdta || null,
      hvi: hvi?.hvi ?? null,
      surfaceTemp: hvi?.surfaceTemp ?? null,
      medianIncome: hvi?.medianIncome ?? null,
      greenPct: hvi?.greenPct ?? null,
      acPct: hvi?.acPct ?? null,
      blackPct: hvi?.blackPct ?? null,
      zips: ntaToZips.get(id) || [],
      lat: shape.lat,
      lon: shape.lon,
      polygons: shape.polygons,
    });
  }
  ntas.sort(by('id'));

  const scored = ntas.filter((n) => n.hvi != null);
  const citywide = {
    ntaCount: scored.length,
    zipCount: zipHviRaw.length,
    hviZips: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
    hviNtas: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
    medianSurfaceTemp: median(scored.map((n) => n.surfaceTemp)),
    medianAcPct: median(scored.map((n) => n.acPct)),
    medianGreenPct: median(scored.map((n) => n.greenPct)),
    medianIncome: Math.round(median(scored.map((n) => n.medianIncome))),
    highestRiskCount: scored.filter((n) => n.hvi === 5).length,
  };

  const modzctaName = new Map();
  const modzctaCoord = new Map();
  for (const row of modzctaRows) {
    modzctaName.set(row.modzcta, row.modzcta_name);
    modzctaCoord.set(row.modzcta, { lat: num(row.lat, 6), lon: num(row.lon, 6) });
  }
  const zctaToMod = new Map();
  for (const row of zctaCross) {
    zctaToMod.set(row.ZCTA, row.MODZCTA);
  }
  const censusCoord = new Map();
  for (const row of censusRows) {
    censusCoord.set(row.zcta, { lat: num(row.lat, 6), lon: num(row.lon, 6) });
  }

  function zipNameAndCoord(zcta, ntaCodes) {
    const mod = zctaToMod.get(zcta) || zcta;
    const named = modzctaName.get(mod) || modzctaName.get(zcta);
    const fromNtas = ntaCodes
      .map((id) => ntas.find((n) => n.id === id))
      .filter((n) => n && n.hvi != null);
    const fallbackName = fromNtas[0]?.name || 'New York City';
    const coord =
      modzctaCoord.get(zcta) ||
      modzctaCoord.get(mod) ||
      censusCoord.get(zcta) ||
      (fromNtas[0] ? { lat: fromNtas[0].lat, lon: fromNtas[0].lon } : null);
    return { name: named || fallbackName, lat: coord?.lat ?? null, lon: coord?.lon ?? null };
  }

  const zipToNtas = new Map();
  for (const nta of ntas) {
    for (const z of nta.zips) {
      if (!zipToNtas.has(z)) zipToNtas.set(z, []);
      zipToNtas.get(z).push(nta.id);
    }
  }

  const zips = zipHviRaw
    .map((row) => {
      const zcta = String(row.zcta20);
      const ntaCodes = (zipToNtas.get(zcta) || []).slice().sort();
      const meta = zipNameAndCoord(zcta, ntaCodes);
      const hvi = num(row.hvi);
      citywide.hviZips[hvi] = (citywide.hviZips[hvi] || 0) + 1;
      return {
        zcta,
        hvi,
        name: meta.name,
        lat: meta.lat,
        lon: meta.lon,
        ntaCodes,
      };
    })
    .sort(by('zcta'));

  for (const n of scored) citywide.hviNtas[n.hvi] += 1;

  const facByKey = new Map();
  for (const fac of facLibs) {
    facByKey.set(libraryKey(fac.facname), fac);
  }
  const qplByKey = new Map();
  for (const row of qplRows) {
    qplByKey.set(libraryKey(row.name), row);
  }

  const places = [];

  for (const lib of librariesRaw) {
    const lat = num(lib.latitude, 6);
    const lon = num(lib.longitude, 6);
    if (lat == null || lon == null) continue;
    const key = libraryKey(lib.facility_name);
    const fac = facByKey.get(key);
    const qpl = qplByKey.get(key);
    const hoursText = lib.hours_of_operation ? String(lib.hours_of_operation).replace(/\r/g, '').trim() : '';
    const name = cleanName(lib.facility_name).replace(/, (QPL|NYPL|BPL)$/, (_, op) => ` (${op})`);
    places.push({
      id: `lib-${key || lib.facility_name}`,
      name,
      kind: 'library',
      operator: lib.operator || '',
      address: fac ? titleCase(`${fac.address}`) : qpl ? titleCase(qpl.address) : '',
      city: fac ? titleCase(fac.city) : qpl ? titleCase(qpl.city) : '',
      zip: fac?.zipcode || qpl?.postcode || '',
      borough: fac ? titleCase(fac.boro) : qpl ? titleCase(qpl.borough) : '',
      lat,
      lon,
      status: (lib.status || '').toLowerCase() === 'operational' ? 'operational' : (lib.status || 'unknown').toLowerCase(),
      seasonal: lib.open || '',
      hoursText,
      hours: parseHours(hoursText),
      accessibility: lib.accessibility || '',
      website: websiteUrl(lib.website) || websiteUrl(qpl?.hours_can_be_viewed_via_branch_url_),
      phone: qpl?.phone || '',
    });
  }

  const recSeen = new Map();
  for (const rec of recRaw) {
    const lat = num(rec.latitude, 6);
    const lon = num(rec.longitude, 6);
    if (lat == null || lon == null) continue;
    const key = recKey(rec.facname);
    const existing = recSeen.get(key);
    const parks = /parks/i.test(rec.opname || '') || rec.facgroup === 'PARKS AND PLAZAS';
    const candidate = {
      id: `rec-${key}`,
      name: titleCase(
        cleanName(rec.facname)
          .replace(/^NYC PARKS\s*-+\s*/i, '')
          .replace(/^CAMP\s+/i, '')
          .replace(/\s+DAY CAMP$/i, ''),
      ),
      kind: 'recreation',
      operator: 'NYC Parks',
      address: titleCase(rec.address || ''),
      city: titleCase(rec.city || ''),
      zip: rec.zipcode || '',
      borough: titleCase(rec.boro || ''),
      lat,
      lon,
      status: 'operational',
      seasonal: 'Year-round indoor center (confirm hours with NYC Parks)',
      hoursText: '',
      hours: null,
      accessibility: '',
      website: 'https://www.nycgovparks.org/facilities/recreationcenters',
      phone: '',
      parks,
    };
    if (!existing || (parks && !existing.parks)) recSeen.set(key, candidate);
  }
  for (const rec of recSeen.values()) {
    delete rec.parks;
    places.push(rec);
  }

  const poolSeen = new Set();
  for (const pool of poolsRaw) {
    const c = poolCentroid(pool.polygon);
    if (!c) continue;
    const indoor = String(pool.location || '').toLowerCase() === 'indoor';
    const name = cleanName(pool.name);
    const key = `${name.toLowerCase()}|${indoor ? 'in' : 'out'}|${(pool.borough || '').toLowerCase()}`;
    if (poolSeen.has(key)) continue;
    poolSeen.add(key);
    const boroughCode = { X: 'Bronx', B: 'Brooklyn', M: 'Manhattan', Q: 'Queens', R: 'Staten Island' };
    places.push({
      id: `pool-${key.replace(/[^a-z0-9]+/g, '-')}`,
      name,
      kind: 'pool',
      operator: 'NYC Parks',
      address: '',
      city: '',
      zip: '',
      borough: boroughCode[pool.borough] || pool.borough || '',
      lat: num(c.lat, 6),
      lon: num(c.lon, 6),
      status: 'operational',
      seasonal: indoor
        ? 'Indoor pool — confirm seasonal hours with NYC Parks'
        : 'Outdoor pool — typically open in summer; confirm hours with NYC Parks',
      hoursText: '',
      hours: null,
      accessibility: '',
      website: 'https://www.nycgovparks.org/facilities/pools',
      phone: '',
      indoor,
      poolType: pool.pooltype || '',
    });
  }

  places.sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));

  const sources = [
    {
      id: 'hvi-zip',
      name: 'Heat Vulnerability Index Rankings',
      agency: 'NYC Department of Health and Mental Hygiene',
      url: 'https://data.cityofnewyork.us/Health/Heat-Vulnerability-Index-Rankings/4mhf-duep',
      retrieved: '2026-11-27',
      updated: '2024-09-19',
    },
    {
      id: 'hvi-nta',
      name: 'Interactive Heat Vulnerability Index (2020 NTAs)',
      agency: 'NYC Department of Health and Mental Hygiene, Environment & Health Data Portal',
      url: 'https://a816-dohbesp.nyc.gov/IndicatorPublic/data-features/hvi/',
      data: 'https://github.com/nychealth/EHDP-data/tree/production/key-topics/heat-vulnerability-index',
      retrieved: '2026-11-27',
    },
    {
      id: 'libraries',
      name: 'Public restroom and facility directory (library subset)',
      agency: 'NYC Open Data dataset i7jb-7jku',
      url: 'https://data.cityofnewyork.us/d/i7jb-7jku',
      retrieved: '2026-11-27',
    },
    {
      id: 'facilities',
      name: 'NYC Facilities Database, public libraries',
      agency: 'Department of City Planning',
      url: 'https://data.cityofnewyork.us/d/ji82-xba5',
      retrieved: '2026-11-27',
    },
    {
      id: 'qpl',
      name: 'Queens Library Branches',
      agency: 'Queens Public Library / NYC Open Data',
      url: 'https://data.cityofnewyork.us/d/kh3d-xhq7',
      retrieved: '2026-11-27',
    },
    {
      id: 'pools',
      name: 'NYC Parks Pools',
      agency: 'NYC Department of Parks & Recreation',
      url: 'https://data.cityofnewyork.us/d/y5rm-wagw',
      retrieved: '2026-11-27',
    },
    {
      id: 'modzcta',
      name: 'MODZCTA names and centroids (geography columns only)',
      agency: 'NYC Department of Health and Mental Hygiene',
      url: 'https://github.com/nychealth/coronavirus-data',
      retrieved: '2026-11-27',
    },
    {
      id: 'census',
      name: '2020 ZCTA National Gazetteer (centroids for NYC HVI ZCTAs)',
      agency: 'U.S. Census Bureau',
      url: 'https://www.census.gov/geographies/reference-files/time-series/geo/gazetteer-files.html',
      retrieved: '2026-11-27',
    },
  ];

  const data = {
    generatedAt: '2026-11-27',
    citywide,
    zips,
    ntas,
    places,
    sources,
  };

  await mkdir(join(root, 'data'), { recursive: true });
  const json = `${JSON.stringify(data)}\n`;
  await writeFile(join(root, 'data/app-data.json'), json);
  return data;
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const data = await buildData();
  const libs = data.places.filter((p) => p.kind === 'library');
  const recs = data.places.filter((p) => p.kind === 'recreation');
  const pools = data.places.filter((p) => p.kind === 'pool');
  console.log(
    `built ${data.zips.length} zips, ${data.ntas.length} ntas (${data.citywide.ntaCount} scored), ${libs.length} libraries, ${recs.length} rec centers, ${pools.length} pools`,
  );
}
