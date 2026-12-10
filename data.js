// Everything about the data: where it is read from, the copy kept on this phone, what shape it has, and the small
// sums every screen needs. Reads from your Google Apps Script (read address + READ_KEY saved on this phone only).
import {D, iso, addDays, monthName, monthShort} from './format.js';

export const VER = 5;   // shown in Settings so you can tell which copy the phone is running; keep in step with V in sw.js

export const store = {get(k){try{return localStorage.getItem(k)}catch(e){return null}}, set(k,v){try{localStorage.setItem(k,v)}catch(e){}}};

// ---------- the data contract ----------
// What the PC script puts in app_data.json. Fields marked NEW come from SPEC-v2 section 5 and may be missing:
// normalize() turns a missing or malformed one into null, and every screen must cope with null.
//
//   updated   time the PC last built the file
//   target    minutes of Distraction allowed a day
//   stale     optional note from the PC when its own sources are old
//   days[]    newest first, about the last 10:  {date, partial, total, hours[24] (3am first), sites{name: min},
//             attempts[{h, outcome: 'through' | other, lead}],  work_min NEW (9am-6pm minutes)}
//   daily     {date: minutes} for the long history
//   now       NEW {date, minute_of_day}   minute_of_day counts from 3am
//   sleep     NEW [{start, end}]          local 'YYYY-MM-DDTHH:MM', last 10 nights
//   week      NEW {start, end, total, prior_total, sites{}}
//   month     NEW {name, avg_day, avg_week_h, prev_name, prev_avg_day, prev_avg_week_h}
//   phone     NEW, phase 2  {X: {date: min}, TikTok: {date: min}}
//   deep, wind  NEW, phase 2; null = the screen shows sample numbers or an empty state
const num = v => typeof v === 'number' && isFinite(v);
const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : null;
export function normalize(j){
  const now = obj(j.now), week = obj(j.week), month = obj(j.month);
  return {
    ...j,
    days: (j.days || []).map(d => ({...d, hours: d.hours || [], sites: d.sites || {}, attempts: d.attempts || [], work_min: num(d.work_min) ? d.work_min : null})),
    daily: obj(j.daily) || {},
    now: now && typeof now.date === 'string' && num(now.minute_of_day) ? now : null,
    sleep: Array.isArray(j.sleep) ? j.sleep.filter(s => s && s.start && s.end) : null,
    week: week && num(week.total) ? week : null,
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
const dates = () => state.data.days.map(d => d.date).sort();

// The 3am-to-3am day we are in now.
export const today = () => { const d = state.data; return d.now ? d.now.date : (d.days.find(x => x.partial) || d.days[0]).date; };
export const dayFor = date => state.data.days.find(d => d.date === date) || null;
export const fullDays = () => state.data.days.filter(d => !d.partial && d.date !== today());   // newest first
// The nearest day with detail before / after this one. null when there is none (and nothing comes after today).
export const prevDay = date => dates().filter(x => x < date).pop() || null;
export const nextDay = date => date >= today() ? null : (dates().find(x => x > date) || today());
// Minutes since 3am right now, but only when asked about today (null for finished days and for old data files).
export const nowMinute = date => { const n = state.data.now; return n && n.date === date ? n.minute_of_day : null; };

// Sleep inside one 3am-to-3am day, as [from, to] minutes after 3am. null = the data has no sleep at all.
export function sleepSegs(date){
  const sl = state.data.sleep; if (!sl) return null;
  const t0 = D(date); t0.setHours(3);
  const at = s => { const [d, t] = s.split('T'), [h, m] = (t || '0:0').split(':').map(Number); const x = D(d); x.setHours(h, m); return (x - t0) / 60000; };
  return sl.map(s => [Math.max(at(s.start), 0), Math.min(at(s.end), 1440)]).filter(([a, b]) => b > a).sort((p, q) => p[0] - q[0]);
}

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
// Last full month against the month before. Uses data.month when the PC sends it; otherwise works it out from
// the history (a month needs 20+ days of data to count). null when there is not enough to say.
export function monthCompare(){
  const m = state.data.month;
  if (m) return {name: m.name, avgDay: m.avg_day, avgWeekH: num(m.avg_week_h) ? m.avg_week_h : m.avg_day * 7 / 60,
    prevName: m.prev_name || null, prevAvgDay: num(m.prev_avg_day) ? m.prev_avg_day : null,
    prevAvgWeekH: num(m.prev_avg_week_h) ? m.prev_avg_week_h : num(m.prev_avg_day) ? m.prev_avg_day * 7 / 60 : null};
  const daily = state.data.daily, last = lastDaily(); if (!last) return null;
  const mean = d => { const n = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); let s = 0, have = 0;
    for (let i = 1; i <= n; i++) { const k = iso(new Date(d.getFullYear(), d.getMonth(), i)); if (k in daily) { s += daily[k]; have++; } }
    return have >= 20 ? s / n : null; };
  const ld = D(last), lm = new Date(ld.getFullYear(), ld.getMonth() - 1, 1), pm = new Date(ld.getFullYear(), ld.getMonth() - 2, 1);
  const a = mean(lm), b = mean(pm);
  return a == null ? null : {name: monthName(lm), avgDay: a, avgWeekH: a * 7 / 60, prevName: b == null ? null : monthName(pm), prevAvgDay: b, prevAvgWeekH: b == null ? null : b * 7 / 60};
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
