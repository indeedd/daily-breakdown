// Recent: one 3am-to-3am day (today by default) with the Deep work / Wind down / Distraction toggle.
// Layout follows SPEC-v2 section 2 and the decisions that override it. This file holds the screen's own styles too
// (CSS at the bottom), so the whole screen is one file.
import {state, today, dayFor, hasDetail, prevDay, nextDay, nowMinute, totalFor, upTo, dayChange, workMin, workChange, weekOf, weekTotals, weekSites,
  phoneMin, sleepSegs, sleepPending, SYNC_NOTE, freshness, avgFor, monthCompare, from, weeks, SITES, WATCH, siteColor, attemptStats, LEADS, TARGET} from './data.js';
import {dur, hoursDec, dayTitle, weekday, dayLetter, addDays, isWeekday, monthName, monthShort, D, esc, change, clockLong, dayMinuteClock, LABEL, HRS, hourLab} from './format.js';
import {hourChart, heatGrid, barList, weekChart, plotWidth} from './charts.js';
import {href, go, CATS} from './router.js';
import {pager} from './swipe.js';

// ---------- Deep work and Wind down: what the app expects ----------
// Neither is built on the PC yet. Until data.deep / data.wind arrive, each view shows the made-up SAMPLE below
// under a "Sample numbers" pill. When they arrive, this is the shape read (all lengths in minutes, hours[24] from 3am):
//   deep: {daily: {date: min},                                  every finished day, for the averages, the months and the 26 weeks
//          days:  {date: {total, hours[24], blocks: [{start: 'HH:MM', end: 'HH:MM', apps: 'Sheets, Docs', min, ended: 'Distraction site'}]}}}
//   wind: {daily: {date: min},
//          days:  {date: {total, hours[24], stretches: [{start, end, place, min}],
//                         excluded: {Travel: min, Chores: min, 'Work off-screen': min}, body_battery: 6, stress: 24}}}
// Anything missing is left out of the screen; nothing here assumes a field is present.
const SAMPLE = {
  deep: {
    avg7: 185, avg30: 160, month: {avgDay: 185, prevAvgDay: 165, avgWeek: 1296, prevAvgWeek: 1158},
    weeks: [2.4, 2.6, 2.2, 2.9, 2.1, 2.5, 3.0, 2.8, 3.3, 1.9, 3.4, 3.1, 3.2],
    now:  {total: 85, diff: -115, byHour: {9: 45, 10: 5, 13: 30, 14: 5},
           blocks: [['09:15', '10:05', 'Sheets, Docs', 50, 'Distraction site'], ['13:30', '14:05', 'VS Code', 35, 'Break / away']]},
    full: {total: 230, diff: 170, byHour: {9: 48, 10: 52, 11: 25, 13: 40, 14: 35, 15: 30},
           blocks: [['09:12', '10:32', 'Sheets, Docs', 80, 'Distraction site'], ['10:40', '11:25', 'VS Code', 45, 'Break / away'], ['13:05', '13:45', 'Notes, Mail drafts', 40, 'Distraction site'],
                    ['14:00', '14:35', 'Sheets', 35, 'Break / away'], ['15:10', '15:40', 'Docs', 30, 'Call or meeting']]},
  },
  wind: {
    avg7: 150, avg30: 135, month: null,
    weeks: [1.8, 2.1, 1.6, 2.0, 1.4, 1.7, 2.2, 1.9, 1.5, 2.6, 2.4, 2.3, 2.5],
    now:  {total: 25, diff: -55, byHour: {12: 25}, stretches: [['12:20', '12:45', 'Home', 25]], excluded: {Travel: 30}, battery: 6, stress: 24},
    full: {total: 125, diff: -35, byHour: {7: 30, 8: 10, 12: 30, 13: 10, 18: 40, 19: 5},
           stretches: [['07:30', '08:10', 'Home', 40], ['12:30', '13:10', 'Home', 40], ['18:20', '19:05', 'Home', 45]],
           excluded: {Travel: 70, Chores: 35, 'Work off-screen': 20}, battery: 14, stress: 21},
  },
};
const NAMES = {deep: 'Deep work', wind: 'Wind down', distraction: 'Distraction'};
const EXCLUDED = [['Travel', 'moving'], ['Chores', 'tagged'], ['Work off-screen', 'calendar']];

const num = v => typeof v === 'number' && isFinite(v);
const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : null;
const sum = a => a.reduce((x, y) => x + y, 0);
const f = n => +n.toFixed(2);
const W = () => plotWidth() - 4;   // cards here sit inside the tinted panel, so their insides are 4px narrower than elsewhere

// ---------- small pieces ----------
// "▼ 41m vs Tue by now". c comes from change() (null = nothing to show). Green / red, or inside a Deep work or
// Wind down card the category's own colour / grey (theme = true).
const delta = (c, vs = '', theme = false) => !c ? '' :
  `<b style="color:var(${theme ? (c.good ? '--theme' : '--mut') : (c.good ? '--green' : '--red')})">${c.arrow} ${c.text}</b>${vs ? ` <span>${esc(vs)}</span>` : ''}`;
const vsDay = ch => 'vs ' + weekday(ch.vs) + (ch.byNow ? ' by now' : '');
const lab = (t, right = '') => `<div class="lab${right ? ' row2' : ''}"><span>${t}</span>${right}</div>`;
const card = (inner, cls = '') => `<div class="card${cls ? ' ' + cls : ''}">${inner}</div>`;
const syncNote = date => sleepPending(date) ? `<div class="sync"><i></i>${SYNC_NOTE}</div>` : '';
const SUN = '<svg aria-hidden="true" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke-width="2.5" stroke-linecap="round" style="stroke:var(--wake)"><circle cx="12" cy="12" r="4" style="fill:var(--wake)"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/></svg>';
const MOON = '<svg aria-hidden="true" width="11" height="11" viewBox="0 0 24 24"><path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z" style="fill:var(--asleep)"/></svg>';
const CAL = '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/></svg>';
// '09:15', '10:05' -> 9:15–10:05am; 11:40am–12:20pm when the two ends differ.
function span(a, b){
  const p = s => { const [h, m] = String(s).split(':').map(Number); return {t: (h % 12 || 12) + ':' + String(m || 0).padStart(2, '0'), ap: h % 24 < 12 ? 'am' : 'pm'}; };
  const x = p(a), y = p(b);
  return x.t + (x.ap === y.ap ? '' : x.ap) + '–' + y.t + y.ap;
}
// Last month against the one before:  Avg Day | month | Avg Week.  m as monthCompare() gives it.
function monthRow(m, moreIsBetter, theme){
  if (!m) return '';
  const d = (now, was) => was == null ? '' : delta(change(now - was, moreIsBetter), m.prevName ? 'vs ' + m.prevName : '', theme);
  return `<div class="mrow"><div><i>${LABEL.avgDay}</i><b>${dur(m.avgDay)}</b><div class="dl">${d(m.avgDay, m.prevAvgDay)}</div></div>
    <div class="mon">${CAL}<span>${esc(m.name)}</span></div>
    <div><i>${LABEL.avgWeek}</i><b>${hoursDec(m.avgWeek)}</b><div class="dl">${d(m.avgWeek, m.prevAvgWeek)}</div></div></div>`;
}

// ---------- Distraction ----------
// Big total, the 0-4h bar with the two average markers, and last month against the month before. The averages and
// the months are as of the day being viewed (see windowFor in data.js), so a past day always shows the same ones.
function mainCard(date, total, over){
  const tone = `var(${over ? '--red' : '--green'})`, pos = v => Math.min(v / 240 * 100, 100);
  // The 7-day label sits above and reads rightwards from its marker; the 30-day one sits below and reads leftwards.
  // Either flips to the other side when it would run off the card.
  const marker = (v, text, below) => {
    if (v == null) return '';
    const p = f(pos(v)), left = below ? p < 45 : p <= 55, t = `${text} <b>${dur(v)}</b>`, a = below ? '▴' : '▾';
    return `<div class="mk" style="left:${p}%"></div><div class="ml${below ? ' below' : ''}" style="${left ? `left:calc(${p}% - 4px)` : `right:calc(${f(100 - p)}% - 6px)`}">${left ? a + ' ' + t : t + ' ' + a}</div>`;
  };
  const n = TARGET / 60;
  return card(`<div class="row top1"><div class="big" style="color:${tone}">${dur(total)}</div><div class="sp"></div>
      <div class="tagcol"><span class="tag" style="background:${tone}">${over ? 'OVER' : 'UNDER'}</span><span class="tgt">Target: ${n} hour${n === 1 ? '' : 's'}</span></div></div>
    <div class="gauge"><div class="track"><span style="width:${f(pos(total))}%"></span></div>${marker(avgFor(date, 7), LABEL.avg7, false)}${marker(avgFor(date, 30), LABEL.avg30, true)}</div>
    ${monthRow(monthCompare(date), false, false)}`);
}
// The four numbers: work hours, days on target, last 7 days, attempts stopped.
function metrics(date, d){
  const isToday = date === today(), wm = workMin(date), wc = workChange(date), wt = weekTotals(date), at = attemptStats(d.attempts);
  const cell = (value, red, sub, extra = '') => `<div><b${red ? ' style="color:var(--red)"' : ''}>${value}</b>${sub ? `<span>${sub}</span>` : ''}${extra}</div>`;
  const dl = (c, vs) => c ? `<div class="dl">${delta(c, vs)}</div>` : '';
  const dots = `<div class="dots">${wt.days.map(x => `<div><i style="background:var(${x.on == null ? '--line' : x.on ? '--green' : '--red'})"></i><span>${dayLetter(x.date)}</span></div>`).join('')}</div>`;
  return card(
    cell(wm == null ? '—' : dur(wm), wm > 30, '9am–6pm', wc ? dl(change(wc.now - wc.then, false), vsDay(wc)) : '')
    + cell(wt.onTarget == null ? '—' : `${wt.onTarget}/7`, false, '', dots)
    + cell(wt.total == null ? '—' : hoursDec(wt.total), wt.total > 420, 'last 7 days', wt.prior == null ? '' : dl(change(wt.total - wt.prior, false), 'vs prior 7'))
    + cell(`${at.stopped} of ${at.n}`, false, 'attempts stopped'), 'metrics');
}
// Day bars, the 7 x 24 grid, then the "avg" row with the average wake and fall-asleep times, for the 7-day window.
// Both need a day's hourly detail: a day without it keeps its row and its label, but the row is left empty.
function last7(date){
  const wk = weekOf(date), w = W();
  const bars = barList(wk.dates.map(x => { const t = hasDetail(x) ? totalFor(x) : null, over = t > TARGET;
    return t == null ? {label: weekday(x), value: '', pct: 0, track: 'transparent'}
      : {label: weekday(x), value: dur(t), pct: t / 300 * 100, color: 'var(--blue)', track: `var(${over ? '--redsoft' : '--greensoft'})`, valueColor: `var(${over ? '--red' : '--green'})`}; }), 'd7');
  const rows = wk.dates.map(x => hasDetail(x) ? {label: weekday(x), mins: dayFor(x).hours, sleep: sleepSegs(x)} : {label: weekday(x), mins: [], sleep: null, blank: true});
  return card(lab('Last 7 days') + bars + heatGrid({rows, axis: false, w}) + avgRow(rows, w));
}
// Drawn in the heat grid's columns (30px of labels, then 24 equal columns): black bars for the average minutes each
// hour, 40px at the busiest hour, and dashed lines at the average time you woke (amber) and fell asleep (navy).
function avgRow(rows, w){
  const lw = 30, slot = (w - lw) / 24, h = 56, have = rows.filter(r => r.mins.length);
  const avg = HRS.map((_, i) => sum(have.map(r => r.mins[i] || 0)) / (have.length || 1)), mx = Math.max(...avg);
  let s = `<text x="0" y="${h - 2}" font-size="10" style="fill:var(--mut)">avg</text>`;
  avg.forEach((v, i) => { if (v > 0) { const bh = Math.max(1, v / mx * 40); s += `<rect x="${f(lw + i * slot)}" y="${f(h - bh)}" width="${f(slot - 1)}" height="${f(bh)}" style="fill:var(--ink)"/>`; } });
  // Minutes after 3am. Falling asleep after 3am belongs to the night before, so it counts as later than 3am, not earlier.
  const segs = rows.flatMap(r => r.sleep || []), mean = a => a.length ? sum(a) / a.length : null;
  const wake = mean(segs.filter(([, b]) => b > 0 && b < 1440).map(([, b]) => b));
  const asleep = mean(segs.filter(([a]) => a > 0 && a < 1440).map(([a]) => a < 720 ? a + 1440 : a));
  const marks = [[wake, 'avg wake ', '--wake', '--wake-ink'], [asleep, 'avg asleep ', '--asleep', '--asleep']].filter(m => m[0] != null).map(([m, text, line, ink]) => {
    const x = lw + (m % 1440) / 1440 * (w - lw), t = text + dayMinuteClock(m), tw = t.length * 4.7, right = x + 4 + tw <= w;
    return {x, t, line, ink, from: right ? x + 4 : x - 4 - tw, to: right ? x + 4 + tw : x - 4, right, y: 9};
  });
  if (marks.length === 2 && marks[0].from < marks[1].to && marks[1].from < marks[0].to) marks[1].y = 20;   // the two notes would collide
  marks.forEach(m => { s += `<line x1="${f(m.x)}" x2="${f(m.x)}" y1="0" y2="${h}" stroke-width="1.5" stroke-dasharray="3 2" style="stroke:var(${m.line})"/>`
    + `<text x="${f(m.right ? m.x + 4 : m.x - 4)}" y="${m.y}" font-size="9"${m.right ? '' : ' text-anchor="end"'} style="fill:var(${m.ink})">${m.t}</text>`; });
  HRS.forEach((hr, i) => { if (i % 3 === 0) s += `<text x="${f(lw + i * slot)}" y="${h + 11}" font-size="10" style="fill:var(--mut)">${hourLab(hr)}</text>`; });
  return `<svg width="100%" viewBox="0 0 ${f(w)} ${h + 15}" style="display:block;margin-top:4px">${s}</svg>`;
}
// The sites' small dot shapes (the email's), plus made-up ones for X and Games.
const ICON = {
  X: '<svg width="12" height="12" viewBox="0 0 12 12"><path d="M2 2l8 8M10 2l-8 8" fill="none" stroke-width="2.4" stroke-linecap="round" style="stroke:var(--site-x)"/></svg>',
  TikTok: '<i class="ic tt"></i>', YouTube: '<i class="ic yt"></i>', 'HBO Max': '<i class="ic hbo"></i><i class="ic hbo"></i>', Instagram: '<i class="ic ig"></i>',
  Games: '<i class="ic gm1"></i><i class="ic gm2"></i>', Other: '<i class="ic ot"></i><i class="ic ot"></i><i class="ic ot"></i>',
};
// One list of sites in the fixed order. Only sites with minutes in that period are listed: nothing is pinned and
// nothing shows at zero, X and TikTok included (when they are there, they get the red block; see .watch in the CSS).
// Phone minutes for X / TikTok get rows of their own underneath, by the same rule, and are never added in.
// phone = {X, TikTok} or null.
function siteList(sites, phone){
  const v = {}; Object.entries(sites).forEach(([n, x]) => { const k = SITES.includes(n) ? n : 'Other'; v[k] = (v[k] || 0) + (x || 0); });
  const shown = SITES.filter(n => v[n] >= .5), onPhone = phone ? WATCH.filter(n => phone[n] >= .5) : [];
  const mx = Math.max(1, ...shown.map(n => v[n]), ...onPhone.map(n => phone[n]));
  const row = (n, x) => ({icon: ICON[n], label: n, value: dur(x), pct: Math.max(1, x / mx * 100), color: siteColor(n), watch: WATCH.includes(n)});
  return (shown.length ? barList(shown.map(n => row(n, v[n])), 'sites') : '<div class="note none">None</div>')
    + (onPhone.length ? `<div class="mini phone">Phone</div>` + barList(onPhone.map(n => row(n, phone[n])), 'sites') : '');
}
function sitesCard(date, d){
  const isToday = date === today(), ws = weekSites(date);
  const each = ws.dates.map(phoneMin), weekPhone = each[0] && Object.fromEntries(WATCH.map(n => [n, each.some(p => p[n] != null) ? sum(each.map(p => p[n] || 0)) : null]));
  return card(`<div class="mini">${isToday ? 'Today' : date === addDays(today(), -1) ? 'Yesterday' : dayTitle(date)}</div>${siteList(d.sites, phoneMin(date))}
    <div class="mini wk">Last 7 days · ${ws.label}</div>${siteList(ws.sites, weekPhone)}`);
}
function leadsCard(atts){
  const c = {}; atts.forEach(a => { c[a.lead] = (c[a.lead] || 0) + 1; });
  const rows = LEADS.filter(([k]) => c[k]);
  if (!rows.length) return card(lab('Right before an attempt') + '<div class="note">No attempts</div>');
  const mx = Math.max(...rows.map(([k]) => c[k])), top = rows.find(([k]) => c[k] === mx)[0];
  return card(lab('Right before an attempt') + barList(rows.map(([k]) => ({label: k, value: String(c[k]), pct: c[k] / mx * 100, color: `var(${k === top ? '--red' : '--mut'})`})), 'lead'));
}
function distraction(date, d, total, over){
  return mainCard(date, total, over) + metrics(date, d)
    + card(lab('Hour by hour', state.data.sleep ? `<span class="key">${SUN}woke ${MOON}asleep</span>` : '')
      + hourChart({mins: d.hours, attempts: d.attempts, sleep: sleepSegs(date), weekday: isWeekday(date), nowMin: nowMinute(date), w: W()}) + syncNote(date))
    + last7(date) + sitesCard(date, d) + leadsCard(d.attempts)
    + card(lab('Hours a day, week by week') + weekChart({weeks: weeks(26), target: TARGET / 60, w: W()}));
}

// ---------- Deep work and Wind down ----------
// The last n weeks ending on `last`, oldest first: v = hours a day (null before the numbers start).
function weekBars(daily, last, n = 26){
  const first = Object.keys(daily).sort()[0];
  return Array.from({length: n}, (_, k) => { const end = addDays(last, -7 * (n - 1 - k)), start = addDays(end, -6);
    let t = 0; for (let j = 0; j < 7; j++) t += daily[addDays(start, j)] || 0;
    return {v: !first || start <= first ? null : t / 7 / 60, label: D(end).getDate() <= 7 ? monthShort(end) : ''}; });
}
// One category's numbers for one day, real or sample, in one shape:
// {sample, total, diff (this day minus the day before, null = cannot say), vs, byNow, hours[24], avg7, avg30, month, weeks, items, ...}
function model(cat, date){
  const src = state.data[cat], min = nowMinute(date), vs = addDays(date, -1), base = {vs, byNow: min != null};
  if (!src) {
    const S = SAMPLE[cat], s = min != null ? S.now : S.full, t = D(today()), last = addDays(today(), -1);
    const lm = new Date(t.getFullYear(), t.getMonth() - 1, 1), pm = new Date(t.getFullYear(), t.getMonth() - 2, 1);
    return {...base, sample: true, total: s.total, diff: s.diff, hours: HRS.map(h => s.byHour[h] || 0), avg7: S.avg7, avg30: S.avg30,
      month: S.month && {...S.month, name: monthName(lm), prevName: monthName(pm)},
      weeks: weekBars({}, last).map((k, i) => ({...k, v: i < 13 ? null : S.weeks[i - 13]})),
      items: (s.blocks || s.stretches).map(([start, end, what, len, ended]) => ({start, end, what, len, ended})),
      excluded: s.excluded || {}, battery: s.battery, stress: s.stress};
  }
  const days = obj(src.days) || {}, day = obj(days[date]) || {}, prev = obj(days[vs]), daily = obj(src.daily) || {};
  const ok = h => Array.isArray(h) && h.length === 24, hours = ok(day.hours) ? day.hours : Array(24).fill(0);
  const total = num(day.total) ? day.total : num(daily[date]) ? daily[date] : sum(hours);
  const then = min != null ? (prev && ok(prev.hours) ? upTo(prev.hours, min) : null) : num(daily[vs]) ? daily[vs] : prev && num(prev.total) ? prev.total : null;
  // Averages and months by the same windows as Distraction, as of the day being viewed, from this category's own daily totals.
  const last = Object.keys(daily).sort().pop(), get = from(daily);
  return {...base, sample: false, total, diff: then == null ? null : total - then, hours, avg7: avgFor(date, 7, get), avg30: avgFor(date, 30, get),
    month: monthCompare(date, get),
    weeks: last ? weekBars(daily, last) : [],
    items: (Array.isArray(day.blocks) ? day.blocks : Array.isArray(day.stretches) ? day.stretches : []).filter(b => b && b.start && b.end)
      .map(b => ({start: b.start, end: b.end, what: Array.isArray(b.apps) ? b.apps.join(', ') : b.apps || b.place || '', len: num(b.min) ? b.min : 0, ended: b.ended || ''})),
    excluded: obj(day.excluded) || {}, battery: num(day.body_battery) ? day.body_battery : null, stress: num(day.stress) ? day.stress : null};
}
// Headline card: the total, on a finished day how it compares with the 7-day average, a short line, the averages.
function headline(m, line){
  const c = m.byNow || m.avg7 == null ? null : change(m.total - m.avg7, true);
  return card(`<div class="row base"><div class="big" style="color:var(--theme)">${dur(m.total)}</div><div class="sp"></div>${c ? `<span class="vsavg">${delta(c, '', true)}</span>` : ''}</div>
    <div class="sub first">${m.byNow ? 'so far · ' : ''}${line}</div>
    ${m.avg7 == null && m.avg30 == null ? '' : `<div class="sub">${[[LABEL.avg7, m.avg7], [LABEL.avg30, m.avg30]].filter(a => a[1] != null).map(a => a[0] + ' ' + dur(a[1])).join(' · ')}</div>`}`);
}
const hoursCard = (m, date, band) => card(lab('Hour by hour') + hourChart({mins: m.hours, color: 'var(--bar)', sleep: sleepSegs(date), marks: false, band, nowMin: nowMinute(date), w: W()}) + syncNote(date));
const listCard = (title, items, none) => card(lab(title) + (items.length ? `<div class="lst">${items.map(b => `<div><b>${esc(span(b.start, b.end))}</b><span>${esc(b.what)}</span><em>${dur(b.len)}</em></div>`).join('')}</div>` : `<div class="note">${none}</div>`));
const weeksCard = m => m.weeks.length ? card(lab('Hours a day, week by week') + weekChart({weeks: m.weeks, color: 'var(--bar)', w: W()})) : '';

function deep(date, m){
  const n = m.items.length, longest = Math.max(0, ...m.items.map(b => b.len));
  const c = {}; m.items.forEach(b => { if (b.ended) c[b.ended] = (c[b.ended] || 0) + 1; });
  const ends = Object.entries(c).sort((a, b) => b[1] - a[1]), mx = ends.length ? ends[0][1] : 1;
  return headline(m, `${n} block${n === 1 ? '' : 's'} of 25m+${n ? ' · longest ' + dur(longest) : ''}`)
    + hoursCard(m, date, isWeekday(date) ? {from: 9, to: 18, color: 'var(--tint)'} : null)
    + listCard('Focus blocks', m.items, 'No blocks')
    + (ends.length ? card(lab('What ended each block') + barList(ends.map(([k, v]) => ({label: k, value: String(v), pct: v / mx * 100, color: `var(${/distract/i.test(k) ? '--red' : '--mut'})`})), 'ends')) : '')
    + (m.month ? card(monthRow(m.month, true, true), 'monthonly') : '')
    + weeksCard(m);
}
function wind(date, m){
  const ex = EXCLUDED.filter(([k]) => m.excluded[k] >= .5), mx = Math.max(1, ...ex.map(([k]) => m.excluded[k]));
  return headline(m, 'awake, off screens')
    + hoursCard(m, date, {from: 17, to: 23, color: 'var(--tint)'})
    + listCard('Rest stretches', m.items, 'No stretches')
    + (ex.length ? card(lab('Off screens, not counted') + barList(ex.map(([k, how]) => ({label: k, sub: how, value: dur(m.excluded[k]), pct: m.excluded[k] / mx * 100, color: 'var(--wind-mute)'})), 'excl')) : '')
    + (m.battery == null && m.stress == null ? '' : card(lab('Recovery during rest') + `<div class="row rec">${m.battery == null ? '' : `<div class="stat"><b>${m.battery > 0 ? '+' : ''}${Math.round(m.battery)}</b><i>body battery</i></div>`}${m.stress == null ? '' : `<div class="stat"><b>${Math.round(m.stress)}</b><i>avg stress</i></div>`}</div>`))
    + weeksCard(m);
}

// ---------- the screen ----------
// route = {name: 'recent', date: 'YYYY-MM-DD' (always set, never after today), cat: 'deep' | 'wind' | 'distraction' (always set; remembered between visits)}
let last = null;   // where the toggle's thumb was when the screen was last drawn: {i, theme}
// The colour theme of a day's page: the category, or for Distraction whether the day is over or under the target.
const themeOf = (date, cat) => cat !== 'distraction' ? cat : (totalFor(date) ?? 0) > TARGET ? 'over' : 'under';
// The category toggle. It is drawn twice, in the page and in the pinned bar, and both work the same way.
// anim = draw the thumb where it was last time, so mount() can slide it to the chosen word.
function toggle(date, cat, anim){
  const i = CATS.indexOf(cat), theme = themeOf(date, cat), from = anim && last && (last.i !== i || last.theme !== theme) ? last : {i, theme};
  return `<div class="seg" role="tablist" aria-label="Category"><div class="thumb" data-i="${i}" data-theme="${theme}" style="transform:translateX(calc(${from.i} * (100% + 2px)));background-color:var(--${from.theme})"></div>`
    + CATS.map(k => `<a role="tab" aria-selected="${k === cat}" href="${href('recent', date === today() ? null : date, k)}">${NAMES[k]}</a>`).join('') + '</div>';
}
// What goes beside the date: when the numbers were last updated (red once they are old), "Yesterday", or nothing.
const updated = () => { const fr = freshness(); return `<span${fr.old ? ' class="old"' : ''}>${fr.old ? fr.when : clockLong(fr.at)}</span>`; };
// One day's page: date header, toggle, change line and the panel. cur = it is the page being shown (the pages
// either side of it are drawn the same way, but still: no sliding thumb, no fade-in).
function page(date, cat, cur){
  const isToday = date === today(), fr = freshness();
  const known = isToday || hasDetail(date);
  const d = dayFor(date) && hasDetail(date) ? dayFor(date) : {date, total: 0, hours: Array(24).fill(0), sites: {}, attempts: []};
  const total = totalFor(date) ?? 0, over = total > TARGET;
  const m = cat === 'distraction' ? null : model(cat, date);
  const theme = themeOf(date, cat), moved = cur && !!last && last.i !== CATS.indexOf(cat);

  const sub = isToday ? `Today so far · <span${fr.old ? ' class="old"' : ''}>updated ${fr.old ? fr.when : clockLong(fr.at)}</span>` : date === addDays(today(), -1) ? 'Yesterday' : '';
  // The change line, under the chosen word only.
  const ch = cat === 'distraction' ? dayChange(date) : m.diff == null ? null : {now: m.diff, then: 0, vs: m.vs, byNow: m.byNow};
  const c = known && ch ? change(ch.now - ch.then, cat !== 'distraction') : null;
  const head = `<div class="top">
    <div class="dayhead"><div class="t">${dayTitle(date)}<div class="sub">${sub}</div></div></div>
    ${state.error ? `<div class="err">${esc(state.error)} Showing the last saved data.</div>` : ''}
    ${toggle(date, cat, cur)}
    <div class="chg">${CATS.map(k => `<div${k === cat && moved ? ' class="in late"' : ''}>${k === cat && c ? delta(c, vsDay(ch)) : ''}</div>`).join('')}</div></div>`;

  const body = !known ? card('No detail', 'note')
    : cat === 'distraction' ? distraction(date, d, total, over) : cat === 'deep' ? deep(date, m) : wind(date, m);
  return `<div class="rc" data-cat="${theme}">${head}
    <div class="panel${moved ? ' in' : ''}"><div class="ph"><span>${NAMES[cat]}</span>${m && m.sample && known ? '<span class="samp">Sample numbers</span>' : ''}</div>${body}</div></div>`;
}
// The screen is three pages side by side: the day being shown, the newer day on its left and the older day on its
// right (see swipe.js). Swiping, the arrow keys (left = newer, right = older) and two buttons that only show when
// reached with the keyboard all move between them. Back stops at the oldest day with hourly detail, forward at today.
//
// Once the date header and toggle have scrolled away, a bar pinned to the top shows the date on one line and the
// same toggle at full size. It sits outside the pages, so it stays put while they slide.
let shown = null, pg = null, refocus = null, stuck = false;
function sync(){
  const bar = document.querySelector('.stk'), seg = document.querySelector('.pg-pane:not([data-side]) .seg');
  if (!bar || !seg) return;
  stuck = seg.getBoundingClientRect().bottom <= 8;
  bar.classList.toggle('on', stuck); bar.inert = !stuck; bar.setAttribute('aria-hidden', String(!stuck));
}
if (typeof addEventListener === 'function') { addEventListener('scroll', sync, {passive: true}); addEventListener('resize', sync); }
export function render(route){
  const {date, cat} = route, older = prevDay(date), newer = nextDay(date);
  const beside = date === today() ? 'Today · ' + updated() : date === addDays(today(), -1) ? 'Yesterday' : '';
  const bar = `<div class="stk rc${stuck ? ' on' : ''}"${stuck ? '' : ' inert aria-hidden="true"'}><div class="stk-in">
    <div class="stk-d"><b>${dayTitle(date)}</b>${beside ? `<span>${beside}</span>` : ''}</div>${toggle(date, cat, true)}</div></div>`;
  shown = {date, older, newer};
  const pane = (d, side) => !d ? '' : `<div class="pg-pane"${side ? ` data-side="${side}" aria-hidden="true" inert` : ''}>${page(d, cat, !side)}</div>`;
  const btn = (to, side, what) => `<button class="pg-btn" data-go="${side}"${to ? '' : ' disabled'}>${what}</button>`;
  return `<h1 class="rc-h1">Recent</h1><div class="pg-btns">${btn(older, 'older', 'Previous day')}${btn(newer, 'newer', 'Next day')}</div>
    <div class="pg"><div class="pg-track">${pane(date)}${pane(newer, 'newer')}${pane(older, 'older')}</div></div>${bar}`;
}
// After each draw: make the pages swipeable, show or hide the pinned bar, and slide both thumbs from where they
// were to the chosen word.
export function mount(view){
  const wrap = view.querySelector('.pg');
  pg = pager(wrap, side => {
    const to = shown[side], t = wrap.querySelector(`.pg-pane[data-side="${side}"] .thumb`);
    if (t) last = {i: +t.dataset.i, theme: t.dataset.theme};     // the page sliding in already shows its own colour
    go(href('recent', to === today() ? null : to));              // the category is remembered, so it need not be in the address
  });
  view.querySelectorAll('.pg-btn').forEach(b => { b.onclick = () => { if (pg.slide(b.dataset.go)) refocus = b.dataset.go; }; });
  if (refocus) { const b = view.querySelector(`.pg-btn[data-go="${refocus}"]:not([disabled])`) || view.querySelector('.pg-btn:not([disabled])'); refocus = null; if (b) b.focus(); }
  sync();
  const thumbs = [...view.querySelectorAll('.pg-pane:not([data-side]) .thumb, .stk .thumb')]; if (!thumbs.length) return;
  const i = +thumbs[0].dataset.i, theme = thumbs[0].dataset.theme;
  if (last && (last.i !== i || last.theme !== theme)) thumbs.forEach(t => { t.getBoundingClientRect(); t.style.transform = `translateX(calc(${i} * (100% + 2px)))`; t.style.backgroundColor = `var(--${theme})`; });
  last = {i, theme};
}
// Arrow keys: left = the newer day, right = the older day (the way the pages lie).
export function key(k){ if (pg && (k === 'ArrowLeft' || k === 'ArrowRight')) pg.slide(k === 'ArrowLeft' ? 'newer' : 'older'); }

// ---------- styles (this screen only; colours come from the tokens in index.html, plus the few icon colours here) ----------
const CSS = `
.rc{--ico-tiktok:#25c7c2;--ico-instagram:#f58a1f}
.rc-h1{margin:0 0 12px;line-height:1.2}
.rc .top{display:flex;flex-direction:column;gap:12px}
.rc .dayhead{margin:0;min-height:44px}
.rc .row.top1{align-items:flex-start}
.rc .tagcol{display:flex;flex-direction:column;align-items:center;gap:5px;margin-top:4px}
.rc .tagcol .tag{font-size:14px;line-height:1.2;padding:8px 14px}
.rc .tgt{font-size:11px;line-height:1.2;color:var(--faint);white-space:nowrap}
.rc .note.none{margin:4px 0}
.rc .dayhead .old{color:var(--red);font-weight:600}
.rc .err{margin:0}
.rc .seg{position:relative;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:2px;background:var(--rail);border-radius:30px;padding:4px}
.rc .seg a{position:relative;z-index:1;min-height:52px;display:flex;align-items:center;justify-content:center;border-radius:26px;font-size:13px;font-weight:600;color:var(--rail-ink);text-decoration:none;transition:color .25s ease}
.rc .seg a[aria-selected=true]{color:var(--card)}
.rc .thumb{position:absolute;left:4px;top:4px;bottom:4px;width:calc((100% - 12px) / 3);border-radius:26px;box-shadow:0 1px 3px rgba(0,0,0,.2);transition:transform .25s ease,background-color .25s ease}
.rc .chg{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:2px;padding:0 4px;margin-top:-6px;min-height:17px}
.rc .chg>div{display:flex;justify-content:center;gap:4px;white-space:nowrap;font-size:12px;font-weight:700}
.rc .chg span,.rc .dl span{font-weight:400;color:var(--mut)}
.rc .panel{margin:14px -8px 0;background:var(--tint);border-radius:22px;padding:10px;display:flex;flex-direction:column;gap:10px}
.rc .panel .card{margin:0}
.rc .ph{display:flex;align-items:center;justify-content:space-between;padding:2px 6px 0;font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--theme)}
.rc .samp{font-size:11px;font-weight:400;letter-spacing:0;text-transform:none;padding:2px 8px;border-radius:20px;background:var(--card)}
.rc .in{animation:rc-in .4s ease-out both}
.rc .in.late{animation-delay:.1s}
@keyframes rc-in{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){.rc .thumb,.rc .seg a{transition:none}.rc .in{animation:none}}
.rc .lab.row2{display:flex;align-items:center;justify-content:space-between}
.rc .key{display:flex;align-items:center;gap:4px;font-size:11px;letter-spacing:0;text-transform:none}
.rc .key svg+svg{margin-left:6px}
.rc .card>svg{display:block}
.rc .card.note{margin:0;text-align:center}
.rc .sync{display:inline-flex;align-items:center;gap:6px;margin-top:8px;padding:3px 9px;border-radius:20px;background:var(--soft);color:var(--mut);font-size:11px}
.rc .sync i{width:6px;height:6px;border-radius:50%;background:var(--wake)}
.rc .gauge{position:relative;height:66px;margin-top:12px}
.rc .track{position:absolute;left:0;right:0;top:24px;height:16px;background:var(--soft);border-radius:4px;overflow:hidden}
.rc .track span{display:block;height:100%;background:var(--blue);border-radius:4px}
.rc .mk{position:absolute;top:20px;height:24px;width:2px;background:var(--ink)}
.rc .ml{position:absolute;top:0;font-size:12px;line-height:18px;color:var(--mut);white-space:nowrap}
.rc .ml.below{top:48px}
.rc .ml b{color:var(--ink)}
.rc .mrow{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:8px;margin-top:14px;padding-top:12px;border-top:1px solid var(--soft);text-align:center}
.rc .monthonly .mrow{margin-top:0;padding-top:0;border-top:0}
.rc .mrow i{display:block;font-style:normal;font-size:11px;color:var(--mut)}
.rc .mrow b{font-size:18px;line-height:1.25}
.rc .mrow>div>b{display:block}
.rc .dl{font-size:11px}
.rc .dl b{font-size:11px;display:inline}
.rc .mon{display:flex;flex-direction:column;align-items:center;gap:2px;color:var(--mut)}
.rc .mon span{font-size:12px;font-weight:600;color:var(--ink)}
.rc .metrics{padding:12px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.rc .metrics>div{background:var(--bg);border-radius:10px;padding:12px;text-align:center;display:flex;flex-direction:column;justify-content:center;align-items:center}
.rc .metrics>div>b{display:block;font-size:22px;line-height:1.2}
.rc .metrics>div>span{font-size:11px;color:var(--mut)}
.rc .metrics .dl{margin-top:2px;white-space:nowrap}
.rc .dots{align-self:stretch;display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:2px;margin-top:4px}
.rc .dots div{display:flex;flex-direction:column;align-items:center;gap:1px}
.rc .dots i{width:9px;height:9px;border-radius:50%}
.rc .dots span{font-size:9px;color:var(--mut)}
.rc .d7{margin-bottom:12px}
.rc .d7 .r{gap:6px;padding:3px 0}
.rc .d7 .n{width:30px;font-size:11px;color:var(--mut)}
.rc .d7 .v{width:52px;font-size:12px}
.rc .mini{font-size:10px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:var(--mut);margin-bottom:2px}
.rc .mini.wk{margin-top:12px;padding-top:10px;border-top:1px solid var(--soft)}
.rc .mini.phone{margin-top:8px;font-weight:400}
.rc .sites .r{gap:8px;padding:5px 6px;margin:1px -6px;border-radius:8px}
.rc .sites .r.watch{background:var(--watch-bg)}
.rc .lead .n{width:84px}
.stk{position:fixed;left:0;right:0;top:0;z-index:5;padding:calc(env(safe-area-inset-top) + 8px) 16px 10px;background:var(--frost);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);border-bottom:1px solid var(--line);box-shadow:0 4px 14px var(--shade);opacity:0;visibility:hidden;transition:opacity .15s ease,visibility 0s .15s}
.stk.on{opacity:1;visibility:visible;transition:opacity .15s ease}
.stk-in{max-width:528px;margin:0 auto;display:flex;flex-direction:column;gap:8px}
.stk-d{display:flex;align-items:baseline;justify-content:center;gap:8px;white-space:nowrap}
.stk-d b{font-size:15px;font-weight:700}
.stk-d>span{font-size:12px;color:var(--mut)}
.stk-d .old{color:var(--red);font-weight:600}
@media (prefers-reduced-motion:reduce){.stk,.stk.on{transition:none}}
.rc .sites .i{width:22px;display:flex;align-items:center;gap:2px}
.rc .sites .n{width:62px;font-size:11px;color:var(--mut)}
.rc .ic{display:inline-block;box-sizing:border-box;border-radius:50%}
.rc .ic.tt{width:12px;height:12px;background:var(--ico-tiktok);border:3px solid var(--site-tiktok)}
.rc .ic.yt{width:13px;height:13px;background:var(--card);border:4px solid var(--site-youtube)}
.rc .ic.ig{width:13px;height:13px;background:var(--ico-instagram);border:4px solid var(--site-instagram)}
.rc .ic.hbo{width:8px;height:8px;background:var(--site-hbo)}
.rc .ic.gm1{width:9px;height:9px;background:var(--card);border:3px solid var(--site-games)}
.rc .ic.gm2{width:9px;height:9px;background:var(--site-games)}
.rc .ic.ot{width:4px;height:4px;background:var(--site-other)}
.rc .lead .v,.rc .ends .v{width:28px}
.rc .ends .n{width:110px}
.rc .excl .n{width:118px}
.rc .excl .d{font-size:11px;color:var(--mut)}
.rc .excl .v{width:52px}
.rc .row.base{align-items:baseline}
.rc .vsavg{font-size:13px}
.rc .vsavg b{font-weight:600}
.rc .sub.first{margin-top:6px}
.rc .lst{margin-top:-4px}
.rc .lst>div{display:flex;align-items:center;gap:10px;padding:9px 0;border-top:1px solid var(--soft);font-size:13px}
.rc .lst b{width:112px;font-weight:600;white-space:nowrap}
.rc .lst span{flex:1;min-width:0;color:var(--mut);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rc .lst em{font-style:normal;font-weight:700;color:var(--theme)}
.rc .rec .stat b{color:var(--theme)}
`;
if (typeof document !== 'undefined' && !document.getElementById('recent-css')) {
  const s = document.createElement('style'); s.id = 'recent-css'; s.textContent = CSS; document.head.appendChild(s);
}
