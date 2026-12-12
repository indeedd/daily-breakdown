// Everything about the data: where it is read from, the copy kept on this phone, what shape it has, and the small
// sums every screen needs. Reads from your Google Apps Script (read address + READ_KEY saved on this phone only).
import {D, iso, addDays, monthName, monthShort, isWeekday, dateRange} from './format.js';

export const VER = 7;   // shown in Settings so you can tell which copy the phone is running; keep in step with V in sw.js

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
//   month     NEW {name, avg_day, avg_week, prev_name, prev_avg_day, prev_avg_week}
//   phone     NEW {X: {date: min}, TikTok: {date: min}}   from the phone; shown on its own, never added to totals
//   deep, wind  NEW, not built yet; null = the screen shows sample numbers or an empty state
// Not used: target (fixed at TARGET below), now, week (the app works weeks out itself).
export const TARGET = 60;   // minutes of Distraction a day

const num = v => typeof v === 'number' && isFinite(v);
const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : null;
export function normalize(j){
  const month = obj(j.month);
  return {
    ...j,
    days: (j.days || []).map(d => ({...d, hours: d.hours || [], sites: d.sites || {}, attempts: d.attempts || [], work_min: num(d.work_min) ? d.work_min : null})),
    daily: obj(j.daily) || {},
    sleep: Array.isArray(j.sleep) ? j.sleep.filter(s => s && s.start && s.end && !s.nap) : null,
    sleep_last_night: typeof j.sleep_last_night === 'boolean' ? j.sleep_last_night : null,
    month: month && month.name && num(month.avg_day) ? month : null,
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
export const state = {data: null, loading: false, error: null};
const subs = [];
export const onChange = fn => { subs.push(fn); };
const emit = () => subs.forEach(fn => fn());

let loadSeq = 0, loadCtl = null;
// Shows the copy saved on the phone straight away, then fetches a new one. Resolves true if new data arrived.
export async function load(){
  if (!hasConnection()) { emit(); return false; }
  const cached = store.get('data');
  if (cached && !state.data) { try { state.data = normalize(JSON.parse(cached)); } catch(e){} }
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
  if (j) { state.data = normalize(j); store.set('data', JSON.stringify(j)); }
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
  if (!d) return null;
  if (min != null) return y && hasHours(y) ? {now: d.total, then: upTo(y.hours, min), vs, byNow: true} : null;
  const then = totalFor(vs);
  return then == null ? null : {now: totalFor(date), then, vs, byNow: false};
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

// "Week" always means the last 7 full days: ending on the day being viewed, or on yesterday when viewing today.
export function weekOf(date){
  const end = date >= today() ? addDays(today(), -1) : date, start = addDays(end, -6);
  return {start, end, label: dateRange(start, end), dates: Array.from({length: 7}, (_, i) => addDays(start, i))};
}
// That week's totals, from the long history: each day (total null = not known, on = within target), how many
// days were on target, the 7-day total, and the total of the 7 days before it (null when none of those are known).
export function weekTotals(date){
  const w = weekOf(date), days = w.dates.map(d => { const total = totalFor(d); return {date: d, total, on: total == null ? null : total <= TARGET}; });
  const before = Array.from({length: 7}, (_, i) => totalFor(addDays(w.start, -7 + i)));
  return {...w, days, onTarget: days.filter(d => d.on).length, total: sum(days.map(d => d.total || 0)), prior: before.some(v => v != null) ? sum(before.map(v => v || 0)) : null};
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
// Average minutes a day over the n days ending on the last day in the history (missing days count as 0).
export function avgDaily(n){
  const daily = state.data.daily, last = lastDaily(); if (!last) return null;
  let s = 0; for (let i = 0; i < n; i++) s += daily[addDays(last, -i)] || 0;
  return s / n;
}
// Last full month against the month before, in minutes: a day's average and a week's. Uses data.month when the
// PC sends it; otherwise works it out from the history (a month needs 20+ days of data to count). null = cannot say.
export function monthCompare(){
  const m = state.data.month;
  if (m) { const pd = num(m.prev_avg_day) ? m.prev_avg_day : null;
    return {name: m.name, avgDay: m.avg_day, avgWeek: num(m.avg_week) ? m.avg_week : m.avg_day * 7,
      prevName: m.prev_name || null, prevAvgDay: pd, prevAvgWeek: num(m.prev_avg_week) ? m.prev_avg_week : pd == null ? null : pd * 7}; }
  const daily = state.data.daily, last = lastDaily(); if (!last) return null;
  const mean = d => { const n = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); let s = 0, have = 0;
    for (let i = 1; i <= n; i++) { const k = iso(new Date(d.getFullYear(), d.getMonth(), i)); if (k in daily) { s += daily[k]; have++; } }
    return have >= 20 ? s / n : null; };
  const ld = D(last), lm = new Date(ld.getFullYear(), ld.getMonth() - 1, 1), pm = new Date(ld.getFullYear(), ld.getMonth() - 2, 1);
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
