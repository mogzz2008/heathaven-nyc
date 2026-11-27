import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { hoursSummary, isOpenAt, parseHours, parseTimeToMinutes } from '../src/hours.js';

const elmhurst = `Sunday: Closed
Monday: 10:00 am - 6:00 pm
Tuesday: 1:00 pm - 6:00 pm
Wednesday: 10:00 am - 6:00 pm
Thursday: 12:00 pm - 8:00 pm
Friday: 10:00 am - 6:00 pm
Saturday: 10:00 am - 5:00 pm`;

describe('parseTimeToMinutes', () => {
  it('parses 12-hour and 24-hour clock times', () => {
    assert.equal(parseTimeToMinutes('10:00 am'), 600);
    assert.equal(parseTimeToMinutes('12 pm'), 720);
    assert.equal(parseTimeToMinutes('12:00 am'), 0);
    assert.equal(parseTimeToMinutes('8 pm'), 1200);
    assert.equal(parseTimeToMinutes('17:30'), 1050);
    assert.equal(parseTimeToMinutes('9 am'), 540);
  });
});

describe('parseHours', () => {
  it('parses the official Elmhurst Library hours text', () => {
    const s = parseHours(elmhurst);
    assert.equal(s.sunday.closed, true);
    assert.deepEqual(s.monday, { closed: false, open: 600, close: 1080 });
    assert.deepEqual(s.tuesday, { closed: false, open: 780, close: 1080 });
    assert.deepEqual(s.thursday, { closed: false, open: 720, close: 1200 });
    assert.deepEqual(s.saturday, { closed: false, open: 600, close: 1020 });
  });

  it('parses Brooklyn Public Library style lines without a colon after the day', () => {
    const s = parseHours('Monday 9 am - 8 pm\nTuesday 9 am - 8 pm\nSunday 1 pm - 5 pm');
    assert.deepEqual(s.monday, { closed: false, open: 540, close: 1200 });
    assert.deepEqual(s.sunday, { closed: false, open: 780, close: 1020 });
  });
});

describe('isOpenAt', () => {
  const schedule = parseHours(elmhurst);
  it('is open mid-afternoon on Monday and closed on Sunday in New York time', () => {
    // Monday Nov 30, 2026 15:00 EST
    const monday = new Date('2026-11-30T20:00:00Z');
    assert.equal(isOpenAt(schedule, monday), true);
    const sunday = new Date('2026-11-29T18:00:00Z');
    assert.equal(isOpenAt(schedule, sunday), false);
    const mondayMorning = new Date('2026-11-30T13:30:00Z'); // 8:30 am EST
    assert.equal(isOpenAt(schedule, mondayMorning), false);
  });

  it('summarizes hours in plain language', () => {
    const monday = new Date('2026-11-30T20:00:00Z');
    const summary = hoursSummary(schedule, monday);
    assert.equal(summary.open, true);
    assert.match(summary.label, /Open now/);
  });
});
