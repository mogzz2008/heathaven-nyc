const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const DAY_INDEX = Object.fromEntries(DAY_NAMES.map((d, i) => [d, i]));

function pad(n) {
  return String(n).padStart(2, '0');
}

/** Parse a time like "10:00 am", "9 am", "1:00pm", "12 pm", "17:30" into minutes from midnight. */
export function parseTimeToMinutes(raw) {
  if (!raw) return null;
  const text = String(raw).trim().toLowerCase().replace(/\s+/g, ' ');
  const m = text.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/);
  if (!m) return null;
  let hour = Number(m[1]);
  const minute = m[2] != null ? Number(m[2]) : 0;
  const ap = m[3];
  if (!Number.isFinite(hour) || !Number.isFinite(minute) || minute > 59) return null;
  if (ap) {
    if (hour < 1 || hour > 12) return null;
    if (ap === 'am') hour = hour === 12 ? 0 : hour;
    else hour = hour === 12 ? 12 : hour + 12;
  } else if (hour > 23) {
    return null;
  }
  return hour * 60 + minute;
}

export function minutesToLabel(mins) {
  if (mins == null) return '';
  const wrapped = ((mins % 1440) + 1440) % 1440;
  let hour = Math.floor(wrapped / 60);
  const minute = wrapped % 60;
  const ap = hour >= 12 ? 'pm' : 'am';
  hour = hour % 12;
  if (hour === 0) hour = 12;
  return minute ? `${hour}:${pad(minute)} ${ap}` : `${hour} ${ap}`;
}

function emptySchedule() {
  return Object.fromEntries(DAY_NAMES.map((d) => [d, { closed: true }]));
}

function applyRange(schedule, day, open, close) {
  if (open == null || close == null) return;
  schedule[day] = { closed: false, open, close };
}

/**
 * Parse library / facility hours text published by NYC Open Data.
 * Returns { sunday: {closed} | {open, close}, ... } with times in minutes from midnight.
 */
export function parseHours(text) {
  if (!text || !String(text).trim()) return null;
  const schedule = emptySchedule();
  const cleaned = String(text)
    .replace(/\r/g, '')
    .replace(/\u2013|\u2014/g, '-')
    .replace(/[.]/g, '');
  const chunks = cleaned.split(/\n+/).flatMap((line) => {
    const trimmed = line.trim();
    if (!trimmed) return [];
    // Some rows put several days on one line separated by extra spaces or slashes.
    return [trimmed];
  });

  const dayPattern = '(sunday|monday|tuesday|wednesday|thursday|friday|saturday)';
  const timePattern = '(\\d{1,2}(?::\\d{2})?\\s*(?:am|pm)?)';
  const rangePattern = new RegExp(`${timePattern}\\s*[-–to]+\\s*${timePattern}`, 'i');
  const fullPattern = new RegExp(
    `^${dayPattern}\\s*[:,]?\\s*(closed|${timePattern}\\s*[-–to]+\\s*${timePattern})\\s*$`,
    'i',
  );

  let parsedAny = false;
  for (const line of chunks) {
    const match = line.trim().match(fullPattern);
    if (match) {
      const day = match[1].toLowerCase();
      if (/^closed$/i.test(match[2].trim())) {
        schedule[day] = { closed: true };
        parsedAny = true;
        continue;
      }
      const open = parseTimeToMinutes(match[3] || match[2].split(/[-–to]+/i)[0]);
      const close = parseTimeToMinutes(match[4] || match[2].split(/[-–to]+/i)[1]);
      if (open != null && close != null) {
        applyRange(schedule, day, open, close);
        parsedAny = true;
      }
      continue;
    }
    const loose = line.trim().match(new RegExp(`^${dayPattern}\\s+(.+)$`, 'i'));
    if (loose) {
      const day = loose[1].toLowerCase();
      const rest = loose[2].trim();
      if (/^closed$/i.test(rest)) {
        schedule[day] = { closed: true };
        parsedAny = true;
        continue;
      }
      const times = rest.match(rangePattern);
      if (times) {
        const open = parseTimeToMinutes(times[1]);
        const close = parseTimeToMinutes(times[2]);
        applyRange(schedule, day, open, close);
        parsedAny = true;
      }
    }
  }
  return parsedAny ? schedule : null;
}

export function weekdayInZone(date, timeZone = 'America/New_York') {
  const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone }).format(date);
  return weekday.toLowerCase();
}

export function minutesInZone(date, timeZone = 'America/New_York') {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const hour = Number(parts.find((p) => p.type === 'hour').value);
  const minute = Number(parts.find((p) => p.type === 'minute').value);
  return hour * 60 + minute;
}

/**
 * Whether a parsed schedule is open at a given instant.
 * Ranges that close after midnight (e.g. 10 am–2 am) are treated as crossing midnight.
 */
export function isOpenAt(schedule, date, timeZone = 'America/New_York') {
  if (!schedule) return null;
  const day = weekdayInZone(date, timeZone);
  const mins = minutesInZone(date, timeZone);
  const today = schedule[day];
  if (!today) return false;
  if (today.closed) {
    const prevName = DAY_NAMES[(DAY_INDEX[day] + 6) % 7];
    const prev = schedule[prevName];
    if (prev && !prev.closed && prev.close < prev.open && mins < prev.close) return true;
    return false;
  }
  if (today.close >= today.open) {
    return mins >= today.open && mins < today.close;
  }
  return mins >= today.open || mins < today.close;
}

export function hoursSummary(schedule, date, timeZone = 'America/New_York') {
  if (!schedule) return { label: 'Hours listed on the branch website', open: null };
  const day = weekdayInZone(date, timeZone);
  const today = schedule[day];
  const open = isOpenAt(schedule, date, timeZone);
  if (!today || today.closed) {
    return { label: open ? 'Open now (overnight hours)' : 'Closed today', open: Boolean(open) };
  }
  const range = `${minutesToLabel(today.open)} – ${minutesToLabel(today.close)}`;
  return { label: open ? `Open now · ${range}` : `Today ${range}`, open };
}
