// The v1 cards (Today, Days, Trends), kept so the app stays usable while the v2 screens are built.
// recent.js shows dayView() and history.js shows trendsView(). Delete this file when both have their real screens.
import {state, today, dayFor, fullDays, prevDay, nextDay, nowMinute, sleepSegs, freshness, hasHistory, avgDaily, monthCompare, weeks, siteColor, LEADS} from './data.js';
import {dur, dayTitle, isWeekday, esc, change, LABEL} from './format.js';
import {hourChart, barList, weekChart} from './charts.js';
import {href} from './router.js';

const tone = over => over ? 'var(--red)' : 'var(--green)';
function headline(total, target, label){
  const over = total > target;
  return `<div class="row"><div class="big" style="color:${tone(over)}">${dur(total)}</div><div class="sp"></div>
    <span class="tag" style="background:${tone(over)}">${over ? 'OVER' : 'UNDER'}</span></div>
    <div class="sub" style="margin-top:6px">${label} · target ${dur(target)}</div>`;
}
function attemptLine(atts){
  const n = atts.length, stopped = atts.filter(a => a.outcome !== 'through').length;
  return n ? `<span class="pill">${n} attempt${n > 1 ? 's' : ''}</span> <span class="pill ${stopped ? 'ok' : ''}">${stopped} stopped</span>` : '<span class="pill ok">No attempts</span>';
}
function siteBars(sites){
  const e = Object.entries(sites).filter(([, v]) => v >= 1).sort((a, b) => b[1] - a[1]);
  if (!e.length) return '<div class="note">Nothing.</div>';
  return barList(e.map(([n, v]) => ({label: n, value: dur(v), pct: v / e[0][1] * 100, color: siteColor(n)})));
}
function leadBars(atts){
  const c = {}; atts.forEach(a => c[a.lead] = (c[a.lead] || 0) + 1);
  const rows = LEADS.filter(([k]) => c[k]);
  if (!rows.length) return '<div class="note">No attempts.</div>';
  const mx = Math.max(...rows.map(([k]) => c[k])), top = rows.reduce((a, b) => c[b[0]] > c[a[0]] ? b : a)[0];
  return barList(rows.map(([k, d]) => ({label: k, sub: d, value: String(c[k]), pct: c[k] / mx * 100, color: k === top ? 'var(--red)' : 'var(--mut)'})), 'lead');
}
export function freshPill(){
  const fr = freshness();
  return `<span class="pill ${fr.old ? 'bad' : ''}">${fr.old ? 'PC data is old: ' : 'Updated '}${fr.when}</span>`;
}
function hours(d){
  // Real sleep times when the data has them; until then, the old fixed 11pm-6am shading.
  const sleep = sleepSegs(d.date);
  return hourChart({mins: d.hours, attempts: d.attempts, weekday: isWeekday(d.date), nowMin: nowMinute(d.date), sleep: sleep || [[0, 180], [1200, 1440]], marks: !!sleep});
}

// One day: today so far, or any earlier day.
export function dayView(date){
  const data = state.data, isToday = date === today(), d = dayFor(date), prev = prevDay(date), next = nextDay(date);
  const arrow = (to, ch, what) => to ? `<a href="${href('recent', to === today() ? null : to)}" aria-label="${what}">${ch}</a>` : `<span class="off" aria-hidden="true">${ch}</span>`;
  const head = `<h1>Recent</h1>
  <div class="dayhead">${arrow(prev, '‹', 'Previous day')}<div class="t">${dayTitle(date)}<div class="sub">${isToday ? 'Today so far' : '3am to 3am'}</div></div>${arrow(next, '›', 'Next day')}</div>
  ${state.error ? `<div class="err">${esc(state.error)} Showing the last saved data.</div>` : ''}`;
  if (!d) return head + `<div class="card note">${isToday ? 'Nothing recorded yet today.' : 'No detail saved for this day.'}</div><div style="margin-top:14px;text-align:center">${freshPill()}</div>`;
  const y = fullDays()[0];
  const wk = fullDays().slice(0, 7).reverse(), mx = Math.max(300, ...wk.map(x => x.total));
  return head + `
  <div class="card">${headline(d.total, data.target, isToday ? 'so far today' : 'distraction')}<div style="margin-top:10px">${attemptLine(d.attempts)}</div></div>
  <div class="card"><div class="lab">Hour by hour</div>${hours(d)}
    <div class="note"><span style="color:var(--red)">●</span> went through &nbsp; <span style="color:var(--green)">○</span> stopped</div></div>
  <div class="card"><div class="lab">By site</div>${siteBars(d.sites)}</div>
  ${isToday ? (y ? `<a class="card row" href="${href('recent', y.date)}"><div><div class="lab" style="margin:0">Yesterday</div><b style="font-size:20px;color:${tone(y.total > data.target)}">${dur(y.total)}</b></div><div class="sp"></div><span class="sub">See full day ›</span></a>` : '') : `
  <div class="card"><div class="lab">Right before an attempt</div>${leadBars(d.attempts)}</div>
  <div class="card"><div class="lab">Last 7 days · tap a day</div>${barList(wk.map(x => ({label: dayTitle(x.date), value: dur(x.total), pct: x.total / mx * 100, color: 'var(--blue)',
    track: x.total > data.target ? 'var(--redsoft)' : 'var(--greensoft)', valueColor: tone(x.total > data.target), href: href('recent', x.date), sel: x.date === date})), 'week')}</div>`}
  <div style="margin-top:14px;text-align:center">${freshPill()}</div>`;
}

// The long view: averages, last month against the one before, and 26 weeks.
export function trendsView(){
  if (!hasHistory()) return '<h1>History</h1><div class="card note">No history yet.</div>';
  const m = monthCompare(), target = state.data.target / 60;
  const delta = (now, was, fmt) => { if (was == null) return ''; const c = change(now - was, false, fmt);
    return `<div style="margin-top:6px;font-size:13px"><b style="color:${c.good == null ? 'var(--mut)' : tone(!c.good)}">${c.arrow} ${c.text}</b> <span class="sub">vs ${esc(m.prevName)}</span></div>`; };
  const h1 = v => v.toFixed(1) + 'h';
  return `<h1>History</h1>
  <div class="card row"><div class="stat"><b>${dur(avgDaily(7))}</b><i>${LABEL.avg7}</i></div><div class="stat"><b>${dur(avgDaily(30))}</b><i>${LABEL.avg30}</i></div></div>
  ${m ? `<div class="card row"><div class="stat"><div class="lab" style="margin:0">${LABEL.avgDay}</div><b>${dur(m.avgDay)}</b><i>${esc(m.name)}</i>${delta(m.avgDay, m.prevAvgDay, dur)}</div>
    <div class="stat"><div class="lab" style="margin:0">${LABEL.avgWeek}</div><b>${h1(m.avgWeekH)}</b><i>${esc(m.name)}</i>${delta(m.avgWeekH, m.prevAvgWeekH, h1)}</div></div>` : ''}
  <div class="card"><div class="lab">Hours a day, week by week</div>${weekChart({weeks: weeks(26), target, targetLabel: dur(state.data.target) + ' target'})}</div>`;
}
