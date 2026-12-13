// Checks the "as of the day being viewed" rule for every relative number (windowFor and friends in data.js).
// Run with:  node test/windows.test.mjs      All numbers here are made up.
import assert from 'node:assert/strict';
import {state, normalize, today, windowFor, windowStats, avgFor, avgChange, weekTotals, monthCompare, dayChange, from} from '../data.js';
import {addDays} from '../format.js';

// A made-up history: every day from Sep 1 up to (not including) `until`, with a total that depends only on the date.
const total = date => 20 + (Number(date.slice(8)) * 37 + Number(date.slice(5, 7)) * 11) % 200;
function data(updated, until, start = '2026-09-01'){
  const daily = {}; for (let d = start; d < until; d = addDays(d, 1)) daily[d] = total(d);
  const hours = Array(24).fill(0); hours[8] = 30; hours[11] = 20;                 // 30 min in the 11am hour, 20 in the 2pm hour
  const day = (date, partial) => ({date, partial, total: partial ? 12 : total(date), hours, sites: {}, attempts: []});
  return normalize({updated, daily, days: [day(until, true), ...Array.from({length: 8}, (_, i) => day(addDays(until, -1 - i), false)).filter(d => d.date >= start)]});
}
const mean = dates => dates.reduce((s, d) => s + total(d), 0) / dates.length;
const range = (end, n) => Array.from({length: n}, (_, i) => addDays(end, -i));
let n = 0; const check = (name, fn) => { fn(); n++; console.log('ok   ' + name); };

// Everything Recent shows for one viewed day that depends on other days.
const snapshot = d => JSON.stringify({a7: avgFor(d, 7), a30: avgFor(d, 30), week: weekTotals(d), month: monthCompare(d), change: dayChange(d)});

state.data = data('2026-12-12T14:00-05:00', '2026-12-12');
assert.equal(today(), '2026-12-12');

check('a past day: windows end ON that day, that day included', () => {
  assert.deepEqual([windowFor('2026-12-08', 7).start, windowFor('2026-12-08', 7).end], ['2026-12-02', '2026-12-08']);
  assert.deepEqual([windowFor('2026-12-08', 30).start, windowFor('2026-12-08', 30).end], ['2026-11-09', '2026-12-08']);
  assert.equal(windowFor('2026-12-08', 7).label, 'Dec 2–8');
});
check('today: windows end on YESTERDAY (today is partial)', () => {
  assert.deepEqual([windowFor('2026-12-12', 7).start, windowFor('2026-12-12', 7).end], ['2026-12-05', '2026-12-11']);
  assert.equal(windowFor('2026-12-12', 30).end, '2026-12-11');
});
check('7-day and 30-day averages are the averages of those windows', () => {
  assert.equal(avgFor('2026-12-08', 7), mean(range('2026-12-08', 7)));
  assert.equal(avgFor('2026-12-08', 30), mean(range('2026-12-08', 30)));
  assert.equal(avgFor('2026-12-12', 7), mean(range('2026-12-11', 7)));
  assert.equal(avgFor('2026-12-12', 30), mean(range('2026-12-11', 30)));
});
check('Dec 8 and today give different 7-day and 30-day averages', () => {
  assert.notEqual(avgFor('2026-12-08', 7), avgFor('2026-12-12', 7));
  assert.notEqual(avgFor('2026-12-08', 30), avgFor('2026-12-12', 30));
});
check('days on target, last-7 total and prior 7 share the 7-day window', () => {
  const w = weekTotals('2026-12-08'), days = range('2026-12-08', 7).reverse();
  assert.deepEqual(w.days.map(d => d.date), days);
  assert.equal(w.total, days.reduce((s, d) => s + total(d), 0));
  assert.equal(w.onTarget, days.filter(d => total(d) <= 60).length);
  assert.equal(w.prior, range('2026-12-01', 7).reduce((s, d) => s + total(d), 0));
});
check('month row: the last full month before the viewed day\'s month, against the one before it', () => {
  assert.deepEqual([monthCompare('2026-12-08').name, monthCompare('2026-12-08').prevName], ['November', 'October']);
  assert.deepEqual([monthCompare('2026-11-30').name, monthCompare('2026-11-30').prevName], ['October', 'September']);
  assert.deepEqual([monthCompare('2026-12-12').name, monthCompare('2026-12-12').prevName], ['November', 'October']);
  assert.equal(monthCompare('2026-12-08').avgDay, mean(range('2026-11-30', 30)));
  assert.equal(monthCompare('2026-12-08').avgWeek, mean(range('2026-11-30', 30)) * 7);
});
check('change line: a past day against the whole day before it; today against yesterday by now', () => {
  assert.deepEqual(dayChange('2026-12-08'), {now: total('2026-12-08'), then: total('2026-12-07'), vs: '2026-12-07', byNow: false});
  // Updated 2:00pm = 11 hours after 3am: all of the 11am hour (30) and none of the 2pm hour.
  assert.deepEqual(dayChange('2026-12-12'), {now: 12, then: 30, vs: '2026-12-11', byNow: true});
});

check('past-day values never change when `updated` moves forward', () => {
  const days = ['2026-12-08', '2026-12-05', '2026-11-30'], before = days.map(snapshot);
  state.data = data('2026-12-12T23:40-05:00', '2026-12-12');                    // later the same day
  assert.deepEqual(days.map(snapshot), before);
  state.data = data('2026-12-13T02:10-05:00', '2026-12-12');                    // after midnight: still the same 3am day
  assert.equal(today(), '2026-12-12'); assert.deepEqual(days.map(snapshot), before);
  state.data = data('2026-12-15T09:00-05:00', '2026-12-15');                    // three days on, with three more days of history
  assert.equal(today(), '2026-12-15'); assert.deepEqual(days.map(snapshot), before);
  assert.notEqual(avgFor('2026-12-15', 7), avgFor('2026-12-08', 7));
});

check('short history: under half the window hides the value, otherwise average over the days that exist', () => {
  state.data = data('2026-12-12T14:00-05:00', '2026-12-12', '2026-12-06');      // history starts Dec 6
  const w = windowStats('2026-12-08', 7);                                       // Dec 2-8: only Dec 6, 7, 8 are known
  assert.equal(w.have, 3); assert.equal(w.avg, null); assert.equal(avgFor('2026-12-08', 7), null);
  assert.deepEqual([weekTotals('2026-12-08').total, weekTotals('2026-12-08').onTarget, weekTotals('2026-12-08').prior], [null, null, null]);
  assert.equal(avgFor('2026-12-09', 7), mean(range('2026-12-09', 4)));          // Dec 3-9: 4 of 7 known, so the average of those 4
  assert.equal(weekTotals('2026-12-09').prior, null);                           // the 7 days before have nothing
  assert.equal(avgFor('2026-12-12', 30), null);                                 // 6 of 30
  assert.equal(monthCompare('2026-12-08'), null);                               // no November at all
  state.data = data('2026-12-12T14:00-05:00', '2026-12-12', '2026-11-16');      // 15 of November's 30 days
  assert.equal(monthCompare('2026-12-08').avgDay, mean(range('2026-11-30', 15)));
  assert.equal(monthCompare('2026-12-08').prevName, null);
});

check('the same windows work for another category\'s daily totals', () => {
  state.data = data('2026-12-12T14:00-05:00', '2026-12-12');
  const deep = {}; for (const d of range('2026-12-11', 40)) deep[d] = 100 + Number(d.slice(8));
  assert.equal(avgFor('2026-12-08', 7, from(deep)), range('2026-12-08', 7).reduce((s, d) => s + deep[d], 0) / 7);
  assert.equal(monthCompare('2026-12-08', from(deep)).name, 'November');
});

check('average change: each window against the same length just before it, as of the viewed day', () => {
  state.data = data('2026-12-12T14:00-05:00', '2026-12-12');
  assert.equal(avgChange('2026-12-08', 7).diff, mean(range('2026-12-08', 7)) - mean(range('2026-12-01', 7)));
  assert.equal(avgChange('2026-12-08', 30).diff, mean(range('2026-12-08', 30)) - mean(range('2026-11-08', 30)));
  assert.equal(avgChange('2026-12-12', 7).diff, mean(range('2026-12-11', 7)) - mean(range('2026-12-04', 7)));   // today: ends yesterday
  state.data = data('2026-12-12T14:00-05:00', '2026-12-12', '2026-12-02');      // history starts Dec 2
  assert.equal(avgChange('2026-12-11', 7).diff, null);                          // earlier window Nov 28-Dec 4: 3 of 7
  assert.notEqual(avgChange('2026-12-11', 7).avg, null);                        // the average itself still shows
  state.data = data('2026-12-12T14:00-05:00', '2026-12-12', '2026-12-01');      // one more day: 4 of 7, so the average of those 4
  assert.equal(avgChange('2026-12-11', 7).diff, mean(range('2026-12-11', 7)) - mean(range('2026-12-04', 4)));
});

console.log(`${n} checks passed`);
