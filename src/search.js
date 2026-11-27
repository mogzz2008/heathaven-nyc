function strip(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function tokenize(text) {
  return strip(text).split(/\s+/).filter(Boolean);
}

export function editDistance(a, b, max = 2) {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const prev = new Array(b.length + 1);
  const cur = new Array(b.length + 1);
  for (let j = 0; j <= b.length; j += 1) prev[j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    cur[0] = i;
    let rowMin = cur[0];
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(cur[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
      if (cur[j] < rowMin) rowMin = cur[j];
    }
    if (rowMin > max) return max + 1;
    for (let j = 0; j <= b.length; j += 1) prev[j] = cur[j];
  }
  return prev[b.length];
}

function tokenMatches(queryToken, targetToken) {
  if (!queryToken || !targetToken) return false;
  if (/^\d{5}$/.test(queryToken) || /^\d{5}$/.test(targetToken)) return queryToken === targetToken;
  if (targetToken.startsWith(queryToken) || queryToken.startsWith(targetToken)) return true;
  if (queryToken.length >= 3 && targetToken.includes(queryToken)) return true;
  const max = queryToken.length <= 4 ? 1 : 2;
  return editDistance(queryToken, targetToken, max) <= max;
}

function closenessBonus(query, name) {
  const q = strip(query);
  const n = strip(name);
  if (!q || !n) return 0;
  if (n === q) return 80;
  if (n.startsWith(q) || q.startsWith(n)) return 45;
  const whole = editDistance(q, n, 3);
  if (whole <= 2) return 55 - whole * 12;
  const last = tokenize(name).pop() || '';
  const part = editDistance(q, last, 2);
  if (part <= 1 && tokenize(name).length > 1) return 18;
  return 0;
}

/**
 * Rank ZIP codes and neighborhoods for a free-text query.
 * Exact 5-digit ZIP matches always rank first.
 */
export function searchPlaces(query, { zips, ntas }, limit = 8) {
  const raw = String(query || '').trim();
  if (!raw) return [];
  const zipHit = raw.match(/\b(\d{5})\b/);
  const tokens = tokenize(raw);
  const results = [];

  if (zipHit) {
    const zcta = zipHit[1];
    const zip = zips.find((z) => z.zcta === zcta);
    if (zip) {
      results.push({ type: 'zip', id: zip.zcta, label: `${zip.name} · ${zip.zcta}`, score: 1000, zip });
    }
  }

  for (const zip of zips) {
    if (zipHit && zip.zcta === zipHit[1]) continue;
    const hay = tokenize(`${zip.name} ${zip.zcta}`);
    let hits = 0;
    for (const t of tokens) {
      if (hay.some((h) => tokenMatches(t, h))) hits += 1;
    }
    if (hits === 0) continue;
    const score = hits * 10 + closenessBonus(raw, zip.name) + (zip.zcta.startsWith(raw) ? 20 : 0);
    results.push({ type: 'zip', id: zip.zcta, label: `${zip.name} · ${zip.zcta}`, score, zip });
  }

  for (const nta of ntas) {
    if (nta.hvi == null) continue;
    const hay = tokenize(`${nta.name} ${nta.borough} ${nta.id}`);
    let hits = 0;
    for (const t of tokens) {
      if (hay.some((h) => tokenMatches(t, h))) hits += 1;
    }
    if (hits === 0) continue;
    const score = hits * 10 + closenessBonus(raw, nta.name);
    results.push({
      type: 'nta',
      id: nta.id,
      label: `${nta.name} · ${nta.borough}`,
      score,
      nta,
    });
  }

  results.sort((a, b) => b.score - a.score || a.label.localeCompare(b.label));
  const seen = new Set();
  const unique = [];
  for (const row of results) {
    const key = `${row.type}:${row.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(row);
    if (unique.length >= limit) break;
  }
  return unique;
}

export { strip as normalizeText };
