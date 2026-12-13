// Everything about the data: where it is read from, the copy kept on this phone, what shape it has, and the small
// sums every screen needs. Reads from your Google Apps Script (read address + READ_KEY saved on this phone only).
import {D, iso, addDays, monthName, monthShort, isWeekday, dateRange} from './format.js';

export const VER = 14;   // shown in Settings so you can tell which copy the phone is running; keep in step with V in sw.js

export const store = {get(k){try{return localStorage.getItem(k)}catch(e){return null}}, set(k,v){try{localStorage.setItem(k,v)}catch(e){}}};

// ---------- the data contract ----------
// What the PC script puts in app_data.json. Every length of time is in minutes. Fields marked NEW come with v2 and
// may be missing: normalize() turns a missing or malformed one into null, and every screen must cope with null.
//
//   updated   when the PC built the file, in the PC's own time. This is "now" for the app: today is the 3am-to-3am
//             day it falls in, "by now" comparisons stop at it, and later hours are drawn as not yet happened.
//   stale     optional note from the PC when its own sources are old
//   days[]    newest first, today (partial) plus up to 14 full days with hourly detail:
//             {date, partial, total, hours[24] (3am first), sites{name: min}, attempts[{h, outcome, lead}], work_min NEW}
//   daily     {date: minutes} for every finished day (the long history; weekly sums come from here)
//   sleep     NEW [{start, end}]   local 'YYYY-MM-DDTHH:MM', last 10 nights, main sleep only (an entry with
//             nap: true is ignored: naps get no shading and no sun / moon)
//   sleep_last_night  NEW true | false   false = last night's sleep has not arrived from Garmin yet
//   phone     NEW {X: {date: min}, TikTok: {date: min}}   from the phone; shown on its own, never added to totals
//   deep, wind  NEW, not built yet; null = the screen shows sample numbers or an empty state
// Not used: target (fixed at TARGET below), now, week and month (the app works weeks and months out itself from
// daily, as of the day being viewed).
export const TARGET = 60;   // minutes of Distraction a day

const num = v => typeof v === 'number' && isFinite(v);
const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : null;
export function normalize(j){
  return {
    ...j,
    days: (j.days || []).map(d => ({...d, hours: d.hours || [], sites: d.sites || {}, attempts: d.attempts || [], work_min: num(d.work_min) ? d.work_min : null})),
    daily: obj(j.daily) || {},
    sleep: Array.isArray(j.sleep) ? j.sleep.filter(s => s && s.start && s.end && !s.nap) : null,
    sleep_last_night: typeof j.sleep_last_night === 'boolean' ? j.sleep_last_night : null,
    phone: obj(j.phone), deep: obj(j.deep), wind: obj(j.wind),
  };
}

// Sites, in the one order used everywhere. X and TikTok are the watch items: always listed, even at 0.
export const SITES = ['X', 'TikTok', 'YouTube', 'HBO Max', 'Instagram', 'Games', 'Other'];
export const WATCH = ['X', 'TikTok'];
const SITE_VAR = {X: '--site-x', TikTok: '--site-tiktok', YouTube: '--site-youtube', 'HBO Max': '--site-hbo', Instagram: '--site-instagram', Games: '--site-games', Other: '--site-other'};
export const siteColor = n => `var(${SITE_VAR[n] || SITE_VAR.Other})`;
// What you were doing right before an attempt: [key in the data, plain description].
// An attempt either went through or was stopped: anything that is not 'through' counts as stopped.
export const isStopped = a => a.outcome !== 'through';
export const attemptStats = atts => ({n: atts.length, stopped: atts.filter(isStopped).length});
export const LEADS = [['Sat down','idle 30+ min, then straight to a site'],['Short break','idle 5–30 min first'],['Work task','in a work page or app'],
  ['Email/texts','in mail or messages'],['Search','a Google search'],['Other','other browsing']];

// ---------- connection ----------
// Whatever was pasted (the full address, a /dev or /a/your-domain/ address, extra text around it, or just the
// Deployment ID), turn it into the plain https://script.google.com/macros/s/ID/exec address.
export function cleanUrl(s){
  s = String(s || '').trim();
  const id = s.match(/AKfy[\w-]{20,}/);
  if (id) return 'https://script.google.com/macros/s/' + id[0] + '/exec';
  const h = s.match(/https?:\/\/\S+/);
  return (h ? h[0] : s).replace(/[?#].*$/, '');
}
// The key on its own, even if the whole line was pasted:  const READ_KEY = 'abc';
export function cleanKey(s){
  s = String(s || '').trim();
  const q = s.match(/['"‘’“”]([^'"‘’“”]+)['"‘’“”]/);
  return (q ? q[1] : s).trim();
}
export const readUrl = () => cleanUrl(store.get('url')) + '?read=1&r=' + encodeURIComponent(store.get('key') || '');
export const hasConnection = () => !!(cleanUrl(store.get('url')) && store.get('key'));

// ---------- loading ----------
// state.data is the normalized data (null until something has loaded). Screens read it; only load() writes it.
// state.rev goes up each time the data really changes, so the app can tell "same numbers again" from "new numbers".
export const state = {data: null, rev: 0, loading: false, error: null};
const subs = [];
export const onChange = fn => { subs.push(fn); };
const emit = () => subs.forEach(fn => fn());

let loadSeq = 0, loadCtl = null;
// Shows the copy saved on the phone straight away, then fetches a new one. Resolves true if new data arrived.
export async function load(){
  if (!hasConnection()) { emit(); return false; }
  const cached = store.get('data');
  if (cached && !state.data) { try { state.data = normalize(JSON.parse(cached)); state.rev++; } catch(e){} }
  const me = ++loadSeq;                       // only the newest attempt may report back
  if (loadCtl) loadCtl.abort();
  const ctl = loadCtl = new AbortController(), timer = setTimeout(() => ctl.abort(), 30000);
  state.loading = true; state.error = null; emit();
  let j = null, err = null;
  try {
    // A plain GET with nothing extra, so the phone never has to ask Google's permission first (Apps Script cannot answer that).
    // The t= part makes each request new, in place of a no-cache setting.
    const r = await fetch(readUrl() + '&t=' + Date.now(), {redirect:'follow', credentials:'omit', signal: ctl.signal});
    const txt = await r.text();
    try { j = JSON.parse(txt); }
    catch (e) {
      if (/denied/.test(txt)) throw new Error('Your script answered, but not with app data. Check the Apps Script was published as a New version after adding the read code.');
      if (/accounts\.google|signin|ServiceLogin/i.test(txt)) throw new Error('Google asked for a sign-in. In Apps Script, the deployment must be "Who has access: Anyone".');
      throw new Error('Unexpected reply (HTTP ' + r.status + '): ' + txt.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 120));
    }
    if (j.error) throw new Error(j.error === 'denied' ? 'The READ_KEY was not accepted. It must match the READ_KEY line in your Apps Script exactly.' : j.error);
    if (!j.days || !j.days.length) throw new Error('Connected, but there is no data yet. Run test_email.bat on the PC.');
  } catch(e) {
    j = null;
    err = e.name === 'AbortError' ? 'No answer from your script after 30 seconds. Check the address ends in /exec.' : (e.message || 'Could not reach your script.');
    if (/Failed to fetch|Load failed|NetworkError|access control/i.test(err)) err = 'The phone could not read from your script (' + err + '). Tap "Open the address in the browser" below to see what the script really answers.';
  } finally { clearTimeout(timer); }
  if (me !== loadSeq) return false;           // a newer attempt has started; let that one speak
  state.loading = false; state.error = err;
  if (j) { const txt = JSON.stringify(j);     // the same reply as the saved copy changes nothing on the screen
    if (!state.data || txt !== store.get('data')) { state.data = normalize(j); state.rev++; store.set('data', txt); } }
  emit();
  return !!j;
}

// ---------- questions screens ask (all need state.data) ----------
const sum = a => a.reduce((x, y) => x + y, 0);
const hasHours = d => d.hours.length === 24;
const dates = () => state.data.days.filter(hasHours).map(d => d.date).sort();

// "Now" is when the PC built the file: the 3am-to-3am day it falls in, and minutes since 3am that day.
// Read from the text of `updated`, so it is the PC's clock even if the phone is in another time zone.
function stamp(){
  const u = String(state.data.updated || ''), m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/.exec(u);
  let date, min;
  if (m && !/Z$/i.test(u)) { date = m[1]; min = +m[2] * 60 + +m[3]; }
  else { const t = new Date(u); if (isNaN(t)) return null; date = iso(t); min = t.getHours() * 60 + t.getMinutes(); }
  return min >= 180 ? {date, minute: min - 180} : {date: addDays(date, -1), minute: min + 1260};
}
export const today = () => { const s = stamp(), d = state.data.days; return s ? s.date : (d.find(x => x.partial) || d[0]).date; };
export const dayFor = date => state.data.days.find(d => d.date === date) || null;
// A day has detail when its 24 hourly numbers are there. Only those days can be opened on Recent.
export const hasDetail = date => { const d = dayFor(date); return !!d && hasHours(d); };
export const fullDays = () => state.data.days.filter(d => !d.partial && d.date !== today());   // newest first
// The nearest day with detail before / after this one. null when there is none: back stops at the oldest day
// with hourly detail, forward stops at today.
export const prevDay = date => dates().filter(x => x < date).pop() || null;
export const nextDay = date => date >= today() ? null : (dates().find(x => x > date) || today());
// Minutes since 3am at the last update, but only when asked about today (null for finished days).
export const nowMinute = date => { const s = stamp(); return s && s.date === date ? s.minute : null; };
// A day's total: from the long history (every finished day is there), else from its detail (today). null = not known.
export const totalFor = date => { const v = state.data.daily[date], d = dayFor(date); return num(v) ? v : d && num(d.total) ? d.total : null; };

// Minutes up to a moment in the day, from 24 hourly numbers. The hour in progress counts in proportion:
// 20 minutes into an hour that held 30 minutes counts 10. from/to limit it to some columns (to is not included).
export function upTo(hours, minute, from = 0, to = 24){
  const full = Math.floor(minute / 60), frac = (minute - full * 60) / 60;
  let s = 0; for (let i = from; i < to; i++) s += i < full ? hours[i] || 0 : i === full ? (hours[i] || 0) * frac : 0;
  return s;
}
// This day against the day before, for the change line: {now, then, vs (the other day's date), byNow}.
// Today is compared with yesterday up to the same time of day (byNow true); a finished day with the whole day before.
// null when the other day's numbers are missing.
export function dayChange(date){
  const d = dayFor(date), vs = addDays(date, -1), y = dayFor(vs), min = nowMinute(date);
  if (min != null) return d && y && hasHours(y) ? {now: d.total, then: upTo(y.hours, min), vs, byNow: true} : null;
  const now = totalFor(date), then = totalFor(vs);          // a finished day: daily totals only, so it never changes
  return now == null || then == null ? null : {now, then, vs, byNow: false};
}
// Work hours, 9am-6pm (columns 6 to 14), weekdays only. null on a Saturday or Sunday (the card shows "—") and
// when the day has no detail. minute = count only up to that moment (for "by now").
export function workMin(date, minute = null){
  const d = dayFor(date); if (!d || !isWeekday(date)) return null;
  if (minute != null) return hasHours(d) ? upTo(d.hours, minute, 6, 15) : null;
  return d.work_min != null ? d.work_min : hasHours(d) ? sum(d.hours.slice(6, 15)) : null;
}
// Work hours this day against the weekday-or-not day before, same rules as dayChange.
export function workChange(date){
  const vs = addDays(date, -1), min = nowMinute(date), now = min != null ? workMin(date, min) : workMin(date), then = min != null ? workMin(vs, min) : workMin(vs);
  return now == null || then == null ? null : {now, then, vs, byNow: min != null};
}

// ---------- windows: every "last N days" number, as of the day being viewed ----------
// One rule for all of them. A window of N days ENDS ON the day being viewed, that day included; when viewing today
// it ends on yesterday, because today is not finished. So a past day's numbers are fixed for good: nothing about
// them depends on what day it is now. Recent and History both get their windows here.
export function windowFor(date, n){
  const end = date >= today() ? addDays(today(), -1) : date, start = addDays(end, -(n - 1));
  return {start, end, label: dateRange(start, end), dates: Array.from({length: n}, (_, i) => addDays(start, i))};
}
// A {date: minutes} list as a function of the date (null = no number that day), for the helpers below.
export const from = daily => d => num(daily[d]) ? daily[d] : null;
// The numbers in that window: each day (total null = not known), how many are known, their sum and their average.
// Short history: with fewer than half the days known, enough is false and avg is null (the screen hides the value);
// otherwise the average is over the days that exist. get = where a day's minutes come from (Distraction by default).
export function windowStats(date, n, get = totalFor){
  const w = windowFor(date, n), days = w.dates.map(d => ({date: d, total: get(d)})), known = days.filter(d => d.total != null);
  const total = sum(known.map(d => d.total)), enough = known.length * 2 >= n;
  return {...w, days, have: known.length, enough, sum: total, avg: enough ? total / known.length : null};
}
// Average minutes a day over the N-day window (null = too little history to say).
export const avgFor = (date, n, get = totalFor) => windowStats(date, n, get).avg;
// The n-day average as of `date` against the n days just before that window. diff = null when either window is too
// short to say (fewer than half its days known).
export function avgChange(date, n, get = totalFor){
  const w = windowStats(date, n, get), p = windowStats(addDays(w.start, -1), n, get);
  return {avg: w.avg, prev: p.avg, diff: w.avg == null || p.avg == null ? null : w.avg - p.avg};
}
// "Week" always means the 7-day window.
export const weekOf = date => windowFor(date, 7);
// That week's totals: each day (on = within target, null = not known), how many days were on target, the 7-day
// total, and the total of the 7 days before it. Each is null when its window has too little history.
export function weekTotals(date){
  const w = windowStats(date, 7), p = windowStats(addDays(w.start, -1), 7);
  const days = w.days.map(d => ({...d, on: d.total == null ? null : d.total <= TARGET}));
  return {...w, days, onTarget: w.enough ? days.filter(d => d.on).length : null, total: w.enough ? w.sum : null, prior: w.enough && p.enough ? p.sum : null};
}
// That week's minutes by site, added up from the days that have detail (found = how many of the 7 did).
export function weekSites(date){
  const w = weekOf(date), sites = {}; let found = 0;
  w.dates.forEach(d => { const x = dayFor(d); if (!x) return; found++; Object.entries(x.sites).forEach(([n, v]) => { sites[n] = (sites[n] || 0) + v; }); });
  return {...w, sites, found};
}
// Phone minutes for a day, kept apart from everything else: {X, TikTok}, each null when not known. null = no phone data.
export function phoneMin(date){
  const p = state.data.phone; if (!p) return null;
  const get = n => { const v = obj(p[n]) ? p[n][date] : null; return num(v) ? v : null; };
  return {X: get('X'), TikTok: get('TikTok')};
}

// Main sleep inside one 3am-to-3am day, as [from, to] minutes after 3am. null = the data has no sleep at all.
export function sleepSegs(date){
  const sl = state.data.sleep; if (!sl) return null;
  const t0 = D(date); t0.setHours(3);
  const at = s => { const [d, t] = s.split('T'), [h, m] = (t || '0:0').split(':').map(Number); const x = D(d); x.setHours(h, m); return (x - t0) / 60000; };
  return sl.map(s => [Math.max(at(s.start), 0), Math.min(at(s.end), 1440)]).filter(([a, b]) => b > a).sort((p, q) => p[0] - q[0]);
}
// True when the hour chart for this day should carry the SYNC_NOTE: last night's sleep has not arrived, and
// last night touches this day (you fell asleep in yesterday's day and woke in today's).
export const SYNC_NOTE = 'Garmin needs sync';
export const sleepPending = date => state.data.sleep_last_night === false && date >= addDays(today(), -1);

// How old the data is. Old (red) after 3 hours.
export function freshness(){
  const t = new Date(state.data.updated);
  return {at: t, old: (Date.now() - t) / 36e5 > 3, when: t.toLocaleString('en-US', {weekday: 'short', hour: 'numeric', minute: '2-digit'})};
}

// Long history, from data.daily.
const lastDaily = () => Object.keys(state.data.daily).sort().pop() || null;
export const hasHistory = () => !!lastDaily();
// The last full month before the viewed day's month, against the month before that, in minutes: a day's average
// and a week's (7 of those days). Worked out from the daily totals, by the same short-history rule: a month counts
// when at least half its days are known, averaged over the days that exist. null = cannot say.
export function monthCompare(date, get = totalFor){
  const d = D(date >= today() ? today() : date), lm = new Date(d.getFullYear(), d.getMonth() - 1, 1), pm = new Date(d.getFullYear(), d.getMonth() - 2, 1);
  const mean = m => { const n = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate(); let s = 0, have = 0;
    for (let i = 1; i <= n; i++) { const v = get(iso(new Date(m.getFullYear(), m.getMonth(), i))); if (v != null) { s += v; have++; } }
    return have * 2 >= n ? s / have : null; };
  const a = mean(lm), b = mean(pm);
  return a == null ? null : {name: monthName(lm), avgDay: a, avgWeek: a * 7, prevName: b == null ? null : monthName(pm), prevAvgDay: b, prevAvgWeek: b == null ? null : b * 7};
}
// The last n weeks, oldest first, each 7 days ending on the same weekday as the last day in the history.
// v = hours a day that week (null before the history starts); label = month name on the first week of a month.
export function weeks(n = 26){
  const daily = state.data.daily, keys = Object.keys(daily).sort(), last = keys[keys.length - 1]; if (!last) return [];
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const end = addDays(last, -7 * i), start = addDays(end, -6);
    let t = 0; for (let j = 0; j < 7; j++) t += daily[addDays(start, j)] || 0;
    out.push({end, v: start <= keys[0] ? null : t / 7 / 60, label: D(end).getDate() <= 7 ? monthShort(end) : ''});
  }
  return out;
}
