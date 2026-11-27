import { chime, hoverTick, isMuted, setMuted, tick, toggleMuted, unlockAudio, warnTone, whoosh } from './audio.js';
import { pointInPolygons } from './geo.js';
import { HVI_COLORS, HVI_LABELS, createMap, hviColor } from './map.js';
import { nearbyPlaces, nearestCoolPlace } from './places.js';
import { FACTORS, HEAT_EXHAUSTION_SIGNS, HEAT_STROKE_SIGNS, buildSteps, scorePlan } from './risk.js';
import { searchPlaces } from './search.js';

const DEFAULT_ZIP = '11373';
const data = await fetch(new URL('../data/app-data.json', import.meta.url)).then((r) => r.json());

const ntasById = new Map(data.ntas.map((n) => [n.id, n]));
const zipsById = new Map(data.zips.map((z) => [z.zcta, z]));
const scoredNtas = data.ntas.filter((n) => n.hvi != null);

const state = {
  zip: zipsById.get(DEFAULT_ZIP),
  nta: pickNtaForZip(zipsById.get(DEFAULT_ZIP)),
  origin: null,
  factors: new Set(),
  placeFilter: 'all',
  weather: null,
};

function pickNtaForZip(zip, preferredId) {
  if (!zip) return scoredNtas[0];
  const candidates = zip.ntaCodes.map((id) => ntasById.get(id)).filter((n) => n && n.hvi != null);
  if (preferredId) {
    const hit = candidates.find((n) => n.id === preferredId);
    if (hit) return hit;
  }
  const named = candidates.find((n) => n.name.toLowerCase() === zip.name.toLowerCase().split('/')[0].trim());
  if (named) return named;
  return candidates.slice().sort((a, b) => b.hvi - a.hvi || a.name.localeCompare(b.name))[0] || scoredNtas[0];
}

function originPoint() {
  if (state.origin) return state.origin;
  if (state.nta?.lat != null) return { lat: state.nta.lat, lon: state.nta.lon, label: state.nta.name };
  if (state.zip?.lat != null) return { lat: state.zip.lat, lon: state.zip.lon, label: state.zip.name };
  return { lat: 40.738823, lon: -73.8785, label: 'Elmhurst' };
}

function comparePhrase(value, median, higherGood, unit) {
  if (value == null || median == null) return 'Citywide median unavailable';
  const delta = value - median;
  const abs = Math.abs(delta);
  if (abs < (unit === '%' ? 0.6 : unit === '$' ? 1500 : 0.4)) return `In line with the ${formatMeasure(median, unit)} median`;
  const tone = (delta > 0) === higherGood ? 'better than most' : 'more exposed than most';
  return `${delta > 0 ? 'Above' : 'Below'} the ${formatMeasure(median, unit)} median — ${tone}`;
}

function formatMeasure(value, unit) {
  if (unit === '%') return `${Number(value).toFixed(value % 1 ? 1 : 0)}%`;
  if (unit === '$') return `$${Number(value).toLocaleString('en-US')}`;
  if (unit === '°F') return `${Number(value).toFixed(1)}°F`;
  return String(value);
}

function animateNumber(el, value, format, reduced) {
  if (value == null || Number.isNaN(value)) {
    el.textContent = '–';
    return;
  }
  if (reduced) {
    el.textContent = format(value);
    return;
  }
  const start = performance.now();
  const from = 0;
  const dur = 700;
  function frame(now) {
    const t = Math.min(1, (now - start) / dur);
    const eased = 1 - (1 - t) ** 3;
    el.textContent = format(from + (value - from) * eased);
    if (t < 1) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

function reducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

const els = {
  q: document.getElementById('q'),
  suggest: document.getElementById('suggest'),
  geo: document.getElementById('geo-btn'),
  mute: document.getElementById('mute-btn'),
  weather: document.getElementById('weather-pill'),
  kicker: document.getElementById('place-kicker'),
  title: document.getElementById('place-title'),
  sub: document.getElementById('place-sub'),
  hviNumber: document.getElementById('hvi-number'),
  hviTitle: document.getElementById('hvi-title'),
  hviBlurb: document.getElementById('hvi-blurb'),
  hviNote: document.getElementById('hvi-note'),
  dialArcs: document.getElementById('dial-arcs'),
  dialBead: document.getElementById('dial-bead'),
  valTemp: document.getElementById('val-temp'),
  valAc: document.getElementById('val-ac'),
  valGreen: document.getElementById('val-green'),
  valIncome: document.getElementById('val-income'),
  cmpTemp: document.getElementById('cmp-temp'),
  cmpAc: document.getElementById('cmp-ac'),
  cmpGreen: document.getElementById('cmp-green'),
  cmpIncome: document.getElementById('cmp-income'),
  barTemp: document.getElementById('bar-temp'),
  barAc: document.getElementById('bar-ac'),
  barGreen: document.getElementById('bar-green'),
  barIncome: document.getElementById('bar-income'),
  related: document.getElementById('related'),
  placeList: document.getElementById('place-list'),
  placesSub: document.getElementById('places-sub'),
  factors: document.getElementById('factors'),
  planResult: document.getElementById('plan-result'),
  planTitle: document.getElementById('plan-title'),
  planBlurb: document.getElementById('plan-blurb'),
  planMath: document.getElementById('plan-math'),
  planSteps: document.getElementById('plan-steps'),
  buddyName: document.getElementById('buddy-name'),
  buddyPlace: document.getElementById('buddy-place'),
  buddyInput: document.getElementById('buddy-input'),
  exh: document.getElementById('exh-signs'),
  stroke: document.getElementById('stroke-signs'),
  sources: document.getElementById('source-list'),
  legend: document.getElementById('legend'),
  mapTip: document.getElementById('map-tip'),
  print: document.getElementById('print-card'),
};

function buildDial() {
  const r = 46;
  const c = 60;
  const start = -Math.PI * 0.75;
  const end = Math.PI * 0.75;
  const segs = 5;
  els.dialArcs.replaceChildren();
  for (let i = 0; i < segs; i += 1) {
    const a0 = start + ((end - start) * i) / segs + 0.04;
    const a1 = start + ((end - start) * (i + 1)) / segs - 0.04;
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', describeArc(c, c, r, a0, a1));
    path.setAttribute('stroke', HVI_COLORS[i + 1]);
    path.setAttribute('opacity', '0.35');
    path.dataset.hvi = String(i + 1);
    els.dialArcs.appendChild(path);
  }
}

function describeArc(cx, cy, r, a0, a1) {
  const p0 = [cx + r * Math.cos(a0), cy + r * Math.sin(a0)];
  const p1 = [cx + r * Math.cos(a1), cy + r * Math.sin(a1)];
  const large = a1 - a0 > Math.PI ? 1 : 0;
  return `M ${p0[0].toFixed(2)} ${p0[1].toFixed(2)} A ${r} ${r} 0 ${large} 1 ${p1[0].toFixed(2)} ${p1[1].toFixed(2)}`;
}

function setBead(hvi) {
  const r = 46;
  const start = -Math.PI * 0.75;
  const end = Math.PI * 0.75;
  const t = (Number(hvi) - 1) / 4;
  const ang = start + (end - start) * t;
  const reduced = reducedMotion();
  const x = 60 + r * Math.cos(ang);
  const y = 60 + r * Math.sin(ang);
  els.dialBead.setAttribute('fill', hviColor(hvi));
  if (reduced) {
    els.dialBead.setAttribute('cx', x);
    els.dialBead.setAttribute('cy', y);
  } else {
    const fromX = Number(els.dialBead.getAttribute('cx'));
    const fromY = Number(els.dialBead.getAttribute('cy'));
    const startAt = performance.now();
    const dur = 620;
    function frame(now) {
      const p = Math.min(1, (now - startAt) / dur);
      const e = 1 - (1 - p) ** 3;
      els.dialBead.setAttribute('cx', fromX + (x - fromX) * e);
      els.dialBead.setAttribute('cy', fromY + (y - fromY) * e);
      if (p < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }
  for (const path of els.dialArcs.querySelectorAll('path')) {
    path.setAttribute('opacity', path.dataset.hvi === String(hvi) ? '1' : '0.35');
    path.setAttribute('stroke-width', path.dataset.hvi === String(hvi) ? '11' : '9');
  }
}

function renderNeighborhood() {
  const { zip, nta } = state;
  const origin = originPoint();
  els.kicker.textContent = `${nta.borough} · ZIP ${zip ? zip.zcta : nta.zips[0] || ''}`.replace(/ · ZIP $/, '');
  els.title.textContent = nta.name;
  els.sub.textContent = zip
    ? `${zip.name} (ZIP ${zip.zcta}) and the official neighborhood score for ${nta.name}.`
    : `Official neighborhood Heat Vulnerability Index for ${nta.name}.`;
  els.hviNumber.textContent = String(nta.hvi);
  els.hviTitle.textContent = HVI_LABELS[nta.hvi];
  els.hviBlurb.textContent = `${nta.name} scores ${nta.hvi} out of 5 on the city’s Heat Vulnerability Index — ${HVI_LABELS[nta.hvi].toLowerCase()}. The index combines summer surface temperature, green space, home air conditioning, income, and other neighborhood factors. A lower score does not mean no risk.`;
  if (zip && zip.hvi !== nta.hvi) {
    els.hviNote.hidden = false;
    els.hviNote.textContent = `ZIP ${zip.zcta} as a whole is official HVI ${zip.hvi}. ${nta.name} is ${nta.hvi}. ZIP and neighborhood boundaries are not the same, so both official numbers are shown.`;
  } else {
    els.hviNote.hidden = true;
    els.hviNote.textContent = '';
  }
  document.documentElement.style.setProperty('--accent', hviColor(nta.hvi));
  setBead(nta.hvi);
  const city = data.citywide;
  const reduced = reducedMotion();
  animateNumber(els.valTemp, nta.surfaceTemp, (v) => `${v.toFixed(1)}°F`, reduced);
  animateNumber(els.valAc, nta.acPct, (v) => `${v.toFixed(1)}%`, reduced);
  animateNumber(els.valGreen, nta.greenPct, (v) => `${v.toFixed(1)}%`, reduced);
  animateNumber(els.valIncome, nta.medianIncome, (v) => `$${Math.round(v).toLocaleString('en-US')}`, reduced);
  els.cmpTemp.textContent = comparePhrase(nta.surfaceTemp, city.medianSurfaceTemp, false, '°F');
  els.cmpAc.textContent = comparePhrase(nta.acPct, city.medianAcPct, true, '%');
  els.cmpGreen.textContent = comparePhrase(nta.greenPct, city.medianGreenPct, true, '%');
  els.cmpIncome.textContent = comparePhrase(nta.medianIncome, city.medianIncome, true, '$');
  const tempSpan = 10;
  els.barTemp.style.width = `${((nta.surfaceTemp - 80.8) / tempSpan) * 100}%`;
  els.barTemp.style.background = hviColor(nta.hvi);
  els.barAc.style.width = `${nta.acPct}%`;
  els.barAc.style.background = 'linear-gradient(90deg, #4aa, var(--cool))';
  els.barGreen.style.width = `${Math.min(100, (nta.greenPct / 50) * 100)}%`;
  els.barGreen.style.background = '#5dba7a';
  els.barIncome.style.width = `${Math.min(100, (nta.medianIncome / 140000) * 100)}%`;
  els.barIncome.style.background = '#e2c35a';

  els.related.replaceChildren();
  if (zip) {
    for (const id of zip.ntaCodes) {
      const other = ntasById.get(id);
      if (!other || other.hvi == null) continue;
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `chip${other.id === nta.id ? ' active' : ''}`;
      chip.textContent = `${other.name} · ${other.hvi}`;
      chip.addEventListener('click', () => {
        tick();
        selectPlace({ zip, nta: other });
      });
      els.related.appendChild(chip);
    }
  }
  renderPlaces();
  renderPlan();
  mapView.setSelected(nta.id);
  mapView.setOrigin(origin);
  if (nta.hvi >= 4) warnTone();
  else whoosh();
}

function currentPlaces() {
  const origin = originPoint();
  const filter = state.placeFilter;
  const kinds = filter === 'library' || filter === 'recreation' || filter === 'pool' ? [filter] : null;
  return nearbyPlaces(origin, data.places, {
    kinds,
    limit: 8,
    openNow: filter === 'open',
    accessibleOnly: filter === 'accessible',
    includeClosed: false,
  });
}

function renderPlaces() {
  const origin = originPoint();
  const rows = currentPlaces();
  els.placesSub.textContent = `Air-conditioned libraries and recreation centers, plus official city pools, nearest to ${origin.label || state.nta.name}. Official cooling centers are added during a heat emergency — call 311.`;
  els.placeList.replaceChildren();
  if (!rows.length) {
    const empty = document.createElement('p');
    empty.className = 'subhead';
    empty.textContent = 'No matching places in this filter. Try “All” or another neighborhood.';
    els.placeList.appendChild(empty);
    mapView.setPlaces([]);
    return;
  }
  for (const place of rows) {
    const card = document.createElement('a');
    card.className = 'place-card';
    card.href = mapsUrl(place);
    card.target = '_blank';
    card.rel = 'noopener';
    const badge = document.createElement('div');
    badge.className = `badge${place.open === true ? ' open' : place.open === false ? ' closed' : ''}`;
    const dot = document.createElement('span');
    dot.className = 'dot';
    badge.append(dot, document.createTextNode(place.open === true ? 'Open now' : place.open === false ? 'Closed now' : place.kind === 'pool' ? (place.indoor ? 'Indoor pool' : 'Outdoor pool') : 'Recreation center'));
    if (place.kind === 'library' && place.open == null) badge.append(document.createTextNode('Library'));
    const title = document.createElement('h3');
    title.textContent = place.name;
    const meta = document.createElement('p');
    meta.className = 'place-meta';
    const bits = [
      place.milesLabel,
      place.walkMin ? `${place.walkMin} min walk` : null,
      place.address ? `${place.address}${place.zip ? `, ${place.zip}` : ''}` : place.borough,
      place.accessibility,
    ].filter(Boolean);
    meta.textContent = bits.join(' · ');
    const hours = document.createElement('p');
    hours.textContent = place.hoursLabel || place.seasonal || '';
    card.append(badge, title, meta, hours);
    els.placeList.appendChild(card);
  }
  mapView.setPlaces(rows);
}

function mapsUrl(place) {
  const q = encodeURIComponent(`${place.name} ${place.address || ''} ${place.zip || 'New York'}`.trim());
  return `https://www.google.com/maps/search/?api=1&query=${q}`;
}

function renderFactors() {
  els.factors.replaceChildren();
  for (const factor of FACTORS) {
    const label = document.createElement('label');
    label.className = 'factor';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.value = factor.id;
    input.checked = state.factors.has(factor.id);
    input.addEventListener('change', () => {
      if (input.checked) state.factors.add(factor.id);
      else state.factors.delete(factor.id);
      tick();
      renderPlan();
    });
    const wrap = document.createElement('span');
    const title = document.createElement('strong');
    title.textContent = factor.label;
    const hint = document.createElement('small');
    hint.textContent = factor.hint;
    wrap.append(title, hint);
    label.append(input, wrap);
    els.factors.appendChild(label);
  }
  els.exh.replaceChildren();
  for (const sign of HEAT_EXHAUSTION_SIGNS) {
    const li = document.createElement('li');
    li.textContent = sign;
    els.exh.appendChild(li);
  }
  els.stroke.replaceChildren();
  for (const sign of HEAT_STROKE_SIGNS) {
    const li = document.createElement('li');
    li.textContent = sign;
    els.stroke.appendChild(li);
  }
}

function renderPlan() {
  const score = scorePlan(state.nta.hvi, [...state.factors]);
  const nearest = nearestCoolPlace(originPoint(), data.places);
  const place = nearest
    ? {
      name: nearest.name,
      when: [nearest.hoursLabel, nearest.milesLabel, nearest.walkMin ? `${nearest.walkMin}-minute walk` : '']
        .filter(Boolean)
        .join(', '),
    }
    : null;
  const steps = buildSteps(score, place);
  els.planResult.classList.remove('tier-aware', 'tier-plan', 'tier-high', 'tier-highest');
  els.planResult.classList.add(`tier-${score.tier}`);
  els.planTitle.textContent = score.title;
  els.planBlurb.textContent = score.blurb;
  els.planMath.textContent = `Official neighborhood index ${score.hvi} of 5, plus ${score.points} personal planning ${score.points === 1 ? 'point' : 'points'}. Combined care score ${score.combined}.`;
  els.planSteps.replaceChildren();
  for (const step of steps) {
    const li = document.createElement('li');
    li.textContent = step;
    els.planSteps.appendChild(li);
  }
  const name = els.buddyInput.value.trim();
  els.buddyName.textContent = name || 'me';
  els.buddyPlace.textContent = nearest
    ? `Nearest cool indoor place: ${nearest.name}${nearest.address ? `, ${nearest.address}` : ''}. About ${nearest.walkMin} minutes on foot (${nearest.milesLabel}).`
    : 'Look up a nearby library or recreation center in HeatHaven before the next hot day.';
}

function selectPlace({ zip = state.zip, nta, origin = null }) {
  state.zip = zip;
  state.nta = nta;
  state.origin = origin;
  if (zip && els.q.value.trim() === '') els.q.value = `${zip.name} ${zip.zcta}`;
  renderNeighborhood();
  chime();
}

function renderSuggestions(query) {
  const hits = searchPlaces(query, { zips: data.zips, ntas: scoredNtas }, 8);
  els.suggest.replaceChildren();
  if (!hits.length) {
    els.suggest.hidden = true;
    els.q.setAttribute('aria-expanded', 'false');
    return;
  }
  hits.forEach((hit, i) => {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.role = 'option';
    btn.setAttribute('aria-selected', i === 0 ? 'true' : 'false');
    const extra = hit.type === 'zip' ? `HVI ${hit.zip.hvi}` : `HVI ${hit.nta.hvi}`;
    btn.textContent = `${hit.label} · ${extra}`;
    btn.addEventListener('click', () => chooseHit(hit));
    li.appendChild(btn);
    els.suggest.appendChild(li);
  });
  els.suggest.hidden = false;
  els.q.setAttribute('aria-expanded', 'true');
}

function blurSearch() {
  els.suggest.hidden = true;
  els.q.setAttribute('aria-expanded', 'false');
  els.q.setSelectionRange(0, 0);
  els.q.blur();
  window.getSelection()?.removeAllRanges();
}

function chooseHit(hit) {
  els.suggest.hidden = true;
  els.q.setAttribute('aria-expanded', 'false');
  if (hit.type === 'zip') {
    els.q.value = `${hit.zip.name} ${hit.zip.zcta}`;
    selectPlace({ zip: hit.zip, nta: pickNtaForZip(hit.zip), origin: { lat: hit.zip.lat, lon: hit.zip.lon, label: hit.zip.name } });
  } else {
    const zip = hit.nta.zips.map((z) => zipsById.get(z)).find(Boolean) || state.zip;
    els.q.value = hit.nta.name;
    selectPlace({
      zip,
      nta: hit.nta,
      origin: { lat: hit.nta.lat, lon: hit.nta.lon, label: hit.nta.name },
    });
  }
  blurSearch();
}

function syncMute() {
  const muted = isMuted();
  els.mute.setAttribute('aria-pressed', muted ? 'true' : 'false');
  els.mute.textContent = muted ? 'Sound off' : 'Sound on';
}

async function loadWeather() {
  const origin = originPoint();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const pointsUrl = `https://api.weather.gov/points/${origin.lat.toFixed(4)},${origin.lon.toFixed(4)}`;
    const pts = await fetch(pointsUrl, { headers: { Accept: 'application/geo+json' }, signal: ctrl.signal });
    if (!pts.ok) throw new Error('points');
    const body = await pts.json();
    const forecastUrl = body.properties?.forecast;
    const alertsUrl = `https://api.weather.gov/alerts/active?point=${origin.lat.toFixed(4)},${origin.lon.toFixed(4)}`;
    const [forecastRes, alertsRes] = await Promise.all([
      forecastUrl ? fetch(forecastUrl, { headers: { Accept: 'application/geo+json' }, signal: ctrl.signal }) : null,
      fetch(alertsUrl, { headers: { Accept: 'application/geo+json' }, signal: ctrl.signal }),
    ]);
    let tempLabel = '';
    if (forecastRes && forecastRes.ok) {
      const forecast = await forecastRes.json();
      const period = forecast.properties?.periods?.[0];
      if (period) tempLabel = `${period.temperature}°F · ${period.shortForecast}`;
    }
    let hot = false;
    if (alertsRes && alertsRes.ok) {
      const alerts = await alertsRes.json();
      const heat = (alerts.features || []).find((f) => /heat|excessive heat|heat advisory/i.test(`${f.properties?.event || ''} ${f.properties?.headline || ''}`));
      if (heat) {
        hot = true;
        tempLabel = tempLabel ? `${tempLabel} · ${heat.properties.event}` : heat.properties.event;
      }
    }
    els.weather.textContent = tempLabel || 'Live forecast unavailable right now';
    els.weather.classList.toggle('hot', hot);
    els.weather.classList.toggle('ok', Boolean(tempLabel) && !hot);
    state.weather = { tempLabel, hot };
  } catch {
    els.weather.textContent = 'Live forecast unavailable — heat can still be dangerous on milder days';
    els.weather.classList.remove('hot', 'ok');
  } finally {
    clearTimeout(timer);
  }
}

function startAtmosphere() {
  const canvas = document.getElementById('atmosphere');
  const ctx = canvas.getContext('2d');
  let width = 0;
  let height = 0;
  const particles = Array.from({ length: 80 }, () => ({
    x: Math.random(),
    y: Math.random(),
    r: 0.6 + Math.random() * 1.8,
    s: 0.08 + Math.random() * 0.25,
    a: 0.08 + Math.random() * 0.18,
  }));
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function frame(t) {
    ctx.clearRect(0, 0, width, height);
    if (!reducedMotion()) {
      const gx = width * 0.82;
      const gy = height * 0.08;
      const g = ctx.createRadialGradient(gx, gy, 10, gx, gy, 280);
      g.addColorStop(0, 'rgba(255, 170, 70, 0.16)');
      g.addColorStop(1, 'rgba(255, 170, 70, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(gx, gy, 280, 0, Math.PI * 2);
      ctx.fill();
      for (const p of particles) {
        p.y -= p.s * 0.0025;
        p.x += Math.sin((t / 800 + p.y) * 2) * 0.0003;
        if (p.y < -0.02) {
          p.y = 1.02;
          p.x = Math.random();
        }
        ctx.beginPath();
        ctx.fillStyle = `rgba(255, 170, 90, ${p.a})`;
        ctx.arc(p.x * width, p.y * height, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    requestAnimationFrame(frame);
  }
  resize();
  window.addEventListener('resize', resize);
  requestAnimationFrame(frame);
}

function locateUser() {
  if (!navigator.geolocation) {
    els.geo.textContent = 'Location is not available';
    return;
  }
  els.geo.textContent = 'Finding you…';
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const lat = pos.coords.latitude;
      const lon = pos.coords.longitude;
      const inside = scoredNtas.find((n) => pointInPolygons(lon, lat, n.polygons));
      const nta = inside || scoredNtas.slice().sort((a, b) => {
        const da = (a.lat - lat) ** 2 + (a.lon - lon) ** 2;
        const db = (b.lat - lat) ** 2 + (b.lon - lon) ** 2;
        return da - db;
      })[0];
      const zip = (nta.zips || []).map((z) => zipsById.get(z)).find(Boolean) || state.zip;
      els.geo.textContent = 'Use my location';
      els.q.value = nta.name;
      selectPlace({ zip, nta, origin: { lat, lon, label: 'Your location' } });
    },
    () => {
      els.geo.textContent = 'Location denied — search a ZIP';
    },
    { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 },
  );
}

buildDial();
els.legend.replaceChildren();
for (const n of [1, 2, 3, 4, 5]) {
  const item = document.createElement('span');
  const swatch = document.createElement('i');
  swatch.style.background = HVI_COLORS[n];
  item.append(swatch, document.createTextNode(`${n} ${HVI_LABELS[n]}`));
  els.legend.appendChild(item);
}
const parkItem = document.createElement('span');
const parkSwatch = document.createElement('i');
parkSwatch.style.background = '#2e3e30';
parkItem.append(parkSwatch, document.createTextNode('Parks & airports'));
els.legend.appendChild(parkItem);

els.sources.replaceChildren();
for (const src of data.sources) {
  const li = document.createElement('li');
  const a = document.createElement('a');
  a.href = src.url;
  a.target = '_blank';
  a.rel = 'noopener';
  a.textContent = src.name;
  li.append(a, document.createTextNode(` — ${src.agency}`));
  els.sources.appendChild(li);
}

const mapView = createMap(document.getElementById('map'), {
  ntas: data.ntas,
  onHover(nta, event) {
    if (!nta) {
      els.mapTip.hidden = true;
      return;
    }
    els.mapTip.hidden = false;
    els.mapTip.textContent = nta.hvi == null ? nta.name : `${nta.name} · HVI ${nta.hvi} · ${HVI_LABELS[nta.hvi]}`;
    if (event) {
      const rect = document.querySelector('.map-frame').getBoundingClientRect();
      els.mapTip.style.left = `${event.clientX - rect.left}px`;
      els.mapTip.style.top = `${event.clientY - rect.top}px`;
    }
  },
  onSelect(nta) {
    hoverTick();
    const zip = (nta.zips || []).map((z) => zipsById.get(z)).find(Boolean) || state.zip;
    els.q.value = nta.name;
    selectPlace({ zip, nta, origin: { lat: nta.lat, lon: nta.lon, label: nta.name } });
  },
});

els.q.addEventListener('input', () => renderSuggestions(els.q.value));
els.q.addEventListener('focus', () => {
  if (els.q.value.trim()) renderSuggestions(els.q.value);
});
els.q.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    els.suggest.hidden = true;
    return;
  }
  if (event.key === 'Enter') {
    event.preventDefault();
    const first = els.suggest.querySelector('button');
    if (first) first.click();
    else {
      const hits = searchPlaces(els.q.value, { zips: data.zips, ntas: scoredNtas }, 1);
      if (hits[0]) chooseHit(hits[0]);
    }
  }
});
document.addEventListener('click', (event) => {
  if (!event.target.closest('.search-wrap')) els.suggest.hidden = true;
});

document.querySelectorAll('.filters button').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.filters button').forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
    state.placeFilter = btn.dataset.filter;
    tick();
    renderPlaces();
  });
});

els.geo.addEventListener('click', () => {
  unlockAudio();
  locateUser();
});
els.mute.addEventListener('click', () => {
  unlockAudio();
  toggleMuted();
  syncMute();
});
els.buddyInput.addEventListener('input', () => renderPlan());
els.print.addEventListener('click', () => window.print());
document.addEventListener('keydown', (event) => {
  if ((event.key === 'm' || event.key === 'M') && event.target.tagName !== 'INPUT' && event.target.tagName !== 'TEXTAREA') {
    unlockAudio();
    toggleMuted();
    syncMute();
  }
  if (event.key === '/' && event.target !== els.q && event.target.tagName !== 'INPUT') {
    event.preventDefault();
    els.q.focus();
  }
});
document.addEventListener('pointerdown', unlockAudio, { once: true });

if (isMuted()) setMuted(true);
syncMute();
renderFactors();
startAtmosphere();
state.origin = { lat: state.zip.lat, lon: state.zip.lon, label: state.zip.name };
els.q.value = `${state.zip.name} ${state.zip.zcta}`;
renderNeighborhood();
loadWeather();
