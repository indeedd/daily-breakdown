// Recent: one 3am-to-3am day (today by default) with the Deep work / Wind down / Distraction toggle.
// Layout follows SPEC-v2 section 2 and the decisions that override it. This file holds the screen's own styles too
// (CSS at the bottom), so the whole screen is one file.
import {state, today, dayFor, hasDetail, prevDay, nextDay, nowMinute, totalFor, upTo, dayChange, workMin, workChange, weekOf, weekTotals, weekSites,
  phoneMin, sleepSegs, sleepPending, SYNC_NOTE, freshness, avgFor, avgChange, monthCompare, from, weeks, SITES, WATCH, siteColor, attemptStats, LEADS, TARGET} from './data.js';
import {dur, hoursDec, dayTitle, weekday, dayLetter, addDays, iso, isWeekday, monthName, monthShort, D, esc, change, clockLong, dayMinuteClock, LABEL, HRS, hourLab} from './format.js';
import {hourChart, hourNow, heatGrid, barList, weekChart, plotWidth} from './charts.js';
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
    avg7: 185, avg30: 160, chg7: 25, chg30: 9, month: {avgDay: 185, prevAvgDay: 165, avgWeek: 1296, prevAvgWeek: 1158},
    weeks: [2.4, 2.6, 2.2, 2.9, 2.1, 2.5, 3.0, 2.8, 3.3, 1.9, 3.4, 3.1, 3.2],
    now:  {total: 85, diff: -115, byHour: {9: 45, 10: 5, 13: 30, 14: 5},
           blocks: [['09:15', '10:05', 'Sheets, Docs', 50, 'Distraction site'], ['13:30', '14:05', 'VS Code', 35, 'Break / away']]},
    full: {total: 230, diff: 170, byHour: {9: 48, 10: 52, 11: 25, 13: 40, 14: 35, 15: 30},
           blocks: [['09:12', '10:32', 'Sheets, Docs', 80, 'Distraction site'], ['10:40', '11:25', 'VS Code', 45, 'Break / away'], ['13:05', '13:45', 'Notes, Mail drafts', 40, 'Distraction site'],
                    ['14:00', '14:35', 'Sheets', 35, 'Break / away'], ['15:10', '15:40', 'Docs', 30, 'Call or meeting']]},
  },
  wind: {
    avg7: 150, avg30: 135, chg7: -12, chg30: 6, month: null,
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
  // The 7-day label sits above its marker and the 30-day one below. Each says the average and how it moved against
  // the window before it (lower is better here). Which side of the marker it reads on is a first guess: fitCallouts()
  // measures it once it is on the page and flips or shrinks it so it stays inside the card.
  const marker = (n, text, below) => {
    const a = avgChange(date, n); if (a.avg == null) return '';
    const p = f(pos(a.avg)), side = p <= 50 ? 'l' : 'r', arrow = below ? '▴' : '▾', c = delta(change(a.diff, false));
    return `<div class="mk" style="left:${p}%"></div><div class="ml ${side}${below ? ' below' : ''}" data-x="${p}" data-side="${side}" style="--x:${p}%"><i class="s">${arrow} </i>${text} <b>${dur(a.avg)}</b>${c ? ' ' + c : ''}<i class="e"> ${arrow}</i></div>`;
  };
  const n = TARGET / 60;
  return card(`<div class="row top1"><div class="big" style="color:${tone}">${dur(total)}</div><div class="sp"></div>
      <div class="tagcol"><span class="tag" style="background:${tone}">${over ? 'OVER' : 'UNDER'}</span><span class="tgt">Target: ${n} hour${n === 1 ? '' : 's'}</span></div></div>
    <div class="gauge"><div class="track"><span style="width:${f(pos(total))}%"></span></div>${marker(7, LABEL.avg7, false)}${marker(30, LABEL.avg30, true)}</div>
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
  const x = nowAt(clockMin(date), w);
  return card(lab('Last 7 days') + bars + `<div class="g7">${heatGrid({rows, axis: false, w})}${avgRow(rows, w)}${x == null ? '' : `<div class="nowline" data-w="${f(w)}" style="left:${x}%"><span>now</span></div>`}</div>`);
}
// "Now" is the phone's clock; "the last update" is the numbers' own time (nowMinute in data.js), and the "by now"
// comparisons keep to that one, so they stay fair while the numbers are behind.
// Minutes since 3am on the phone's clock, for the day the numbers call today: 1440 when the phone is already past
// that day (the numbers are a day behind), null when it is before it. null for every other day.
function clockMin(date){
  if (date !== today()) return null;
  const day = new Date(Date.now() - 3 * 3600e3), d = iso(day);
  return d === date ? day.getHours() * 60 + day.getMinutes() : d > date ? 1440 : null;
}
// The "now" line on today's Last 7 days: where minute m is along the grid's 3am-to-2am columns (30px of labels,
// then 24 equal hours), as a share of the width w. null = no line.
const nowAt = (m, w) => m == null || m >= 1440 ? null : f((30 + m / 1440 * (w - 30)) / w * 100);
// Moves both "now" lines and the "not counted yet" stripes as the minutes pass (and at 3am, when today stops being
// today, takes the lines away).
function placeNow(){
  if (typeof document === 'undefined' || !document.querySelector('.rc')) return;
  const m = clockMin(today());
  document.querySelectorAll('.rc .nowline').forEach(e => { const x = nowAt(m, +e.dataset.w); e.hidden = x == null; if (x != null) e.style.left = x + '%'; });
  document.querySelectorAll('.rc svg[data-upd]').forEach(e => { const d = e.dataset, n = hourNow({upd: +d.upd, clock: m, slot: +d.slot, top: +d.top, ph: +d.ph});
    e.querySelector('.hn-back').innerHTML = n.back; e.querySelector('.hn-front').innerHTML = n.front; });
}
// Picks the side of its marker each average label reads on: the side it was given if it fits in the card, else the
// other, else the same again at 11px, else pushed in from the card's edge.
function fitCallouts(root){
  root.querySelectorAll('.ml').forEach(e => {
    const G = e.parentElement.clientWidth; if (!G) return;
    const x = +e.dataset.x / 100 * G, pref = e.dataset.side, other = pref === 'l' ? 'r' : 'l';
    e.classList.remove('sm'); e.style.left = e.style.right = '';
    const fits = s => s === 'l' ? x - 4 + e.offsetWidth <= G : x + 6 - e.offsetWidth >= 0;
    const set = s => { e.classList.remove('l', 'r'); e.classList.add(s); };
    for (const small of [false, true]) {
      e.classList.toggle('sm', small);
      for (const s of [pref, other]) { set(s); if (fits(s)) return; }
    }
    set(pref); e.style.right = 'auto'; e.style.left = Math.max(0, Math.min(G - e.offsetWidth, x - 4)) + 'px';
  });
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
      + hourChart({mins: d.hours, attempts: d.attempts, sleep: sleepSegs(date), weekday: isWeekday(date), nowMin: nowMinute(date), clock: clockMin(date), w: W()}) + syncNote(date))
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
// {sample, total, diff (this day minus the day before, null = cannot say), vs, byNow, hours[24], avg7, avg30, chg7, chg30 (each average minus the window before it), month, weeks, items, ...}
function model(cat, date){
  const src = state.data[cat], min = nowMinute(date), vs = addDays(date, -1), base = {vs, byNow: min != null};
  if (!src) {
    const S = SAMPLE[cat], s = min != null ? S.now : S.full, t = D(today()), last = addDays(today(), -1);
    const lm = new Date(t.getFullYear(), t.getMonth() - 1, 1), pm = new Date(t.getFullYear(), t.getMonth() - 2, 1);
    return {...base, sample: true, total: s.total, diff: s.diff, hours: HRS.map(h => s.byHour[h] || 0), avg7: S.avg7, avg30: S.avg30, chg7: S.chg7, chg30: S.chg30,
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
  return {...base, sample: false, total, diff: then == null ? null : total - then, hours, avg7: avgFor(date, 7, get), avg30: avgFor(date, 30, get), chg7: avgChange(date, 7, get).diff, chg30: avgChange(date, 30, get).diff,
    month: monthCompare(date, get),
    weeks: last ? weekBars(daily, last) : [],
    items: (Array.isArray(day.blocks) ? day.blocks : Array.isArray(day.stretches) ? day.stretches : []).filter(b => b && b.start && b.end)
      .map(b => ({start: b.start, end: b.end, what: Array.isArray(b.apps) ? b.apps.join(', ') : b.apps || b.place || '', len: num(b.min) ? b.min : 0, ended: b.ended || ''})),
    excluded: obj(day.excluded) || {}, battery: num(day.body_battery) ? day.body_battery : null, stress: num(day.stress) ? day.stress : null};
}
// Headline card: the total, on a finished day how it compares with the 7-day average, a short line, then the
// averages, each with how it moved against the window before it (more is better here: up green, down red).
function headline(m, line){
  const c = m.byNow || m.avg7 == null ? null : change(m.total - m.avg7, true);
  return card(`<div class="row base"><div class="big" style="color:var(--theme)">${dur(m.total)}</div><div class="sp"></div>${c ? `<span class="vsavg">${delta(c, '', true)}</span>` : ''}</div>
    <div class="sub first">${m.byNow ? 'so far · ' : ''}${line}</div>
    ${m.avg7 == null && m.avg30 == null ? '' : `<div class="sub avgs">${[[LABEL.avg7, m.avg7, m.chg7], [LABEL.avg30, m.avg30, m.chg30]].filter(a => a[1] != null).map(a => `<span>${a[0]} ${dur(a[1])}${a[2] == null ? '' : ' ' + delta(change(a[2], true))}</span>`).join('<i>·</i>')}</div>`}`);
}
const hoursCard = (m, date, band) => card(lab('Hour by hour') + hourChart({mins: m.hours, color: 'var(--bar)', sleep: sleepSegs(date), marks: false, band, nowMin: nowMinute(date), clock: clockMin(date), w: W()}) + syncNote(date));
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
// The category toggle.
// anim = draw the thumb where it was last time, so mount() can slide it to the chosen word.
function toggle(date, cat, anim){
  const i = CATS.indexOf(cat), theme = themeOf(date, cat), from = anim && last && (last.i !== i || last.theme !== theme) ? last : {i, theme};
  return `<div class="seg" role="tablist" aria-label="Category"><div class="thumb" data-i="${i}" data-theme="${theme}" style="transform:translateX(calc(${from.i} * (100% + 2px)));background-color:var(--${from.theme})"></div>`
    + CATS.map(k => `<a role="tab" aria-selected="${k === cat}" href="${href('recent', date === today() ? null : date, k)}">${NAMES[k]}</a>`).join('') + '</div>';
}
// What goes beside the date. Today: a gold "Today" pill, then when the numbers were last updated (red once they
// are old). Yesterday: the word, in grey. Older days: nothing.
const updated = () => { const fr = freshness(); return `<span${fr.old ? ' class="old"' : ''}>${fr.old ? fr.when : clockLong(fr.at)}</span>`; };
// One day's page: the header that sticks (date line and toggle), the change line and the panel. cur = it is the
// page being shown (the pages either side of it are drawn the same way, but still: no sliding thumb, no fade-in).
function page(date, cat, cur){
  const isToday = date === today();
  const known = isToday || hasDetail(date);
  const d = dayFor(date) && hasDetail(date) ? dayFor(date) : {date, total: 0, hours: Array(24).fill(0), sites: {}, attempts: []};
  const total = totalFor(date) ?? 0, over = total > TARGET;
  const m = cat === 'distraction' ? null : model(cat, date);
  const theme = themeOf(date, cat), moved = cur && !!last && last.i !== CATS.indexOf(cat);

  const beside = isToday ? '<em>Today</em>' + updated() : date === addDays(today(), -1) ? '<span>Yesterday</span>' : '';
  // The change line, under the chosen word only.
  const ch = cat === 'distraction' ? dayChange(date) : m.diff == null ? null : {now: m.diff, then: 0, vs: m.vs, byNow: m.byNow};
  const c = known && ch ? change(ch.now - ch.then, cat !== 'distraction') : null;
  // .pin sticks to the top of the screen once the page has scrolled up to it; the empty .pin-at just before it
  // marks where it started, so frost() can tell how far past that point the page is.
  const head = `${state.error ? `<div class="err">${esc(state.error)} Showing the last saved data.</div>` : ''}
    <div class="pin-at"></div>
    <div class="pin" style="--p:${frosted}"><div class="pin-d"><b>${dayTitle(date)}</b>${beside}</div>${toggle(date, cat, cur)}</div>
    <div class="chg">${CATS.map(k => `<div${k === cat && moved ? ' class="in late"' : ''}>${k === cat && c ? delta(c, vsDay(ch)) : ''}</div>`).join('')}</div>`;

  const body = !known ? card('No detail', 'note')
    : cat === 'distraction' ? distraction(date, d, total, over) : cat === 'deep' ? deep(date, m) : wind(date, m);
  return `<div class="rc" data-cat="${theme}">${head}
    <div class="panel${moved ? ' in' : ''}"><div class="ph"><span>${NAMES[cat]}</span>${m && m.sample && known ? '<span class="samp">Sample numbers</span>' : ''}</div>${body}</div></div>`;
}
// The screen is three pages side by side: the day being shown, the newer day on its left and the older day on its
// right (see swipe.js). Swiping, the arrow keys (left = newer, right = older) and two buttons that only show when
// reached with the keyboard all move between them. Back stops at the oldest day with hourly detail, forward at today.
//
// The date line and the toggle are one header that sticks (position: sticky) under the status bar while the rest
// scrolls beneath it. It has no background until it is pinned; then a frosted background, bottom border and shadow
// come in over the first 20px of scrolling past that point, following the scroll (or all at once if the phone
// asks for reduced motion). Its size never changes, so nothing jumps. Each page has its own, so it slides with the page.
let shown = null, pg = null, refocus = null, frosted = 0;
const FADE = 20;
function frost(){
  const pin = document.querySelector('.pg-pane:not([data-side]) .pin'); if (!pin) return;
  const past = (parseFloat(getComputedStyle(pin).top) || 0) - pin.previousElementSibling.getBoundingClientRect().top;
  const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const p = still ? +(past > 0) : Math.max(0, Math.min(1, past / FADE));
  if (p === frosted && pin.style.getPropertyValue('--p') === String(p)) return;
  frosted = p; document.querySelectorAll('.rc .pin').forEach(e => e.style.setProperty('--p', p));
}
if (typeof addEventListener === 'function') {
  addEventListener('scroll', frost, {passive: true});
  addEventListener('resize', () => { frost(); fitCallouts(document); placeNow(); });
  document.addEventListener('visibilitychange', placeNow);
  setTimeout(() => { placeNow(); setInterval(placeNow, 60000); }, 60000 - Date.now() % 60000);   // on the minute, every minute
}
export function render(route){
  const {date, cat} = route, older = prevDay(date), newer = nextDay(date);
  shown = {date, older, newer};
  const pane = (d, side) => !d ? '' : `<div class="pg-pane"${side ? ` data-side="${side}" aria-hidden="true" inert` : ''}>${page(d, cat, !side)}</div>`;
  const btn = (to, side, what) => `<button class="pg-btn" data-go="${side}"${to ? '' : ' disabled'}>${what}</button>`;
  return `<h1 class="rc-h1">Recent</h1><div class="pg-btns">${btn(older, 'older', 'Previous day')}${btn(newer, 'newer', 'Next day')}</div>
    <div class="pg"><div class="pg-track">${pane(date)}${pane(newer, 'newer')}${pane(older, 'older')}</div></div>`;
}
// After each draw: make the pages swipeable, set the header's background for where the page is, and slide the
// thumb from where it was to the chosen word.
export function mount(view){
  const wrap = view.querySelector('.pg');
  pg = pager(wrap, side => {
    const to = shown[side], t = wrap.querySelector(`.pg-pane[data-side="${side}"] .thumb`);
    if (t) last = {i: +t.dataset.i, theme: t.dataset.theme};     // the page sliding in already shows its own colour
    go(href('recent', to === today() ? null : to));              // the category is remembered, so it need not be in the address
  });
  view.querySelectorAll('.pg-btn').forEach(b => { b.onclick = () => { if (pg.slide(b.dataset.go)) refocus = b.dataset.go; }; });
  if (refocus) { const b = view.querySelector(`.pg-btn[data-go="${refocus}"]:not([disabled])`) || view.querySelector('.pg-btn:not([disabled])'); refocus = null; if (b) b.focus(); }
  frost(); fitCallouts(view);
  const t = view.querySelector('.pg-pane:not([data-side]) .thumb'); if (!t) return;
  const i = +t.dataset.i, theme = t.dataset.theme;
  if (last && (last.i !== i || last.theme !== theme)) { t.getBoundingClientRect(); t.style.transform = `translateX(calc(${i} * (100% + 2px)))`; t.style.backgroundColor = `var(--${theme})`; }
  last = {i, theme};
}
// Arrow keys: left = the newer day, right = the older day (the way the pages lie).
export function key(k){ if (pg && (k === 'ArrowLeft' || k === 'ArrowRight')) pg.slide(k === 'ArrowLeft' ? 'newer' : 'older'); }

// ---------- styles (this screen only; colours come from the tokens in index.html, plus the few icon colours here) ----------
const CSS = `
.rc{--ico-tiktok:#25c7c2;--ico-instagram:#f58a1f}
.rc-h1{margin:0 0 12px;line-height:1.2}
.rc .pin{position:sticky;top:env(safe-area-inset-top,0px);z-index:3;margin:0 -16px;padding:8px 16px 10px;display:flex;flex-direction:column;gap:8px}
.rc .pin::before{content:"";position:absolute;z-index:-1;left:0;right:0;bottom:0;top:calc(-1 * env(safe-area-inset-top,0px));background:var(--frost);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);border-bottom:1px solid var(--line);box-shadow:0 4px 14px var(--shade);opacity:var(--p,0);pointer-events:none}
.rc .pin-d{display:flex;align-items:center;justify-content:center;gap:8px;white-space:nowrap}
.rc .pin-d em{font-style:normal;font-size:12px;font-weight:600;line-height:16px;padding:2px 8px;border-radius:20px;background:var(--today-bg);color:var(--today-ink)}
.rc .pin-d b{font-size:15px;font-weight:700}
.rc .pin-d>span{font-size:12px;color:var(--mut)}
.rc .pin-d .old{color:var(--red);font-weight:600}
.rc .row.top1{align-items:flex-start}
.rc .tagcol{display:flex;flex-direction:column;align-items:center;gap:5px;margin-top:4px}
.rc .tagcol .tag{font-size:14px;line-height:1.2;padding:8px 14px}
.rc .tgt{font-size:11px;line-height:1.2;color:var(--faint);white-space:nowrap}
.rc .note.none{margin:4px 0}
.rc .err{margin:0 0 4px}
.rc .seg{position:relative;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:2px;background:var(--rail);border-radius:30px;padding:4px}
.rc .seg a{position:relative;z-index:1;min-height:52px;display:flex;align-items:center;justify-content:center;border-radius:26px;font-size:13px;font-weight:600;color:var(--rail-ink);text-decoration:none;transition:color .25s ease}
.rc .seg a[aria-selected=true]{color:var(--card)}
.rc .thumb{position:absolute;left:4px;top:4px;bottom:4px;width:calc((100% - 12px) / 3);border-radius:26px;box-shadow:0 1px 3px rgba(0,0,0,.2);transition:transform .25s ease,background-color .25s ease}
.rc .chg{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:2px;padding:0 4px;margin-top:-4px;min-height:17px}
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
.rc .ml{position:absolute;top:0;left:calc(var(--x) - 4px);font-size:12px;line-height:18px;color:var(--mut);white-space:nowrap}
.rc .ml.r{left:auto;right:calc(100% - var(--x) - 6px)}
.rc .ml.sm{font-size:11px}
.rc .ml.below{top:48px}
.rc .ml b{color:var(--ink)}
.rc .ml i{font-style:normal}
.rc .ml.l .e,.rc .ml.r .s{display:none}
.rc .avgs{display:flex;flex-wrap:wrap;column-gap:6px}
.rc .avgs span{white-space:nowrap}
.rc .avgs i{font-style:normal}
.rc .g7{position:relative}
.rc .g7>svg{display:block}
.rc .nowline{position:absolute;top:0;bottom:16px;width:2px;margin-left:-1px;pointer-events:none;background:radial-gradient(circle,var(--now) 1px,transparent 1.25px) 0 0/2px 5px repeat-y}
.rc .nowline span{position:absolute;top:-13px;left:50%;transform:translateX(-50%);font-size:10px;line-height:12px;color:var(--now)}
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
`;
if (typeof document !== 'undefined' && !document.getElementById('recent-css')) {
  const s = document.createElement('style'); s.id = 'recent-css'; s.textContent = CSS; document.head.appendChild(s);
}
