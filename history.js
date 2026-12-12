// History (SPEC-v2 section 3): month calendar, averages table and three 26-week charts, one per category.
import {state, today, totalFor, hasDetail, avgDaily, monthCompare, weeks} from './data.js';
import {iso, dur, change, esc, hoursTick, dayTitle, monthName} from './format.js';
import {plotWidth} from './charts.js';
import {href} from './router.js';

// The three categories, in the order used everywhere. Each may carry where its numbers come from:
//   day(date)   minutes that day, null = not known      avg(n)    average minutes a day over the last n days
//   month()     {name, avgDay, prevName, prevAvgDay}     weeks()   26 weeks, as data.js weeks()
// Deep work and Wind down have none yet (DECISIONS 15), so their calendar slots, table cells and charts stay
// empty. When the PC sends that data, add the four functions here and the rest of the screen fills in.
// cap = minutes that fill a calendar bar; more = more is better (decides green or red on a change).
const CATS = [
  {key: 'deep', name: 'Deep work', cap: 300, more: true},
  {key: 'wind', name: 'Wind down', cap: 240, more: true},
  {key: 'distraction', name: 'Distraction', cap: 240, more: false, day: totalFor, avg: avgDaily, month: monthCompare, weeks: () => weeks(26)},
];

const ym = (y, m) => iso(new Date(y, m, 1)).slice(0, 7);   // m counts from 0 and may run past either end of the year
const f = n => +n.toFixed(2);
const DASH = '<span class="none">—</span>';

// ---------- calendar ----------
// Months run from the first one with any data to the current one.
function firstMonth(){
  const keys = Object.keys(state.data.daily).concat(state.data.days.map(d => d.date)).sort();
  return (keys[0] || today()).slice(0, 7);
}
function dayCell(date, now){
  const vals = CATS.map(c => c.day && date <= now ? c.day(date) : null), has = vals.some(v => v != null);
  const bars = has ? `<span class="cal-bars">${CATS.map((c, i) => vals[i] == null ? '<i></i>'
    : `<i class="${c.key}" style="height:${Math.max(2, Math.round(Math.min(vals[i], c.cap) / c.cap * 28))}px"></i>`).join('')}</span>` : '';
  const cls = `cal-day${has ? ' has' : ''}${date === now ? ' today' : ''}`, inner = `<span>${+date.slice(8)}</span>${bars}`;
  // Only a day with hourly detail opens on Recent; older days show their bars but cannot be tapped.
  if (!hasDetail(date) || date > now) return `<div class="${cls}">${inner}</div>`;
  const said = CATS.map((c, i) => vals[i] == null ? '' : `, ${c.name} ${dur(vals[i])}`).join('');
  return `<a class="${cls}" href="${href('recent', date === now ? null : date)}" aria-label="${esc(dayTitle(date) + said)}">${inner}</a>`;
}
function calendar(asked){
  const now = today(), cur = now.slice(0, 7), first = firstMonth();
  const month = !asked || asked > cur ? cur : asked < first ? first : asked;
  const [y, m] = month.split('-').map(Number), n = new Date(y, m, 0).getDate(), lead = new Date(y, m - 1, 1).getDay();
  const prev = month > first ? ym(y, m - 2) : null, next = month < cur ? ym(y, m) : null;
  const arrow = (to, ch, what) => to ? `<a href="${href('history', to === cur ? null : to)}" aria-label="${what}">${ch}</a>` : `<span class="off" aria-hidden="true">${ch}</span>`;
  let cells = '<div></div>'.repeat(lead);
  for (let d = 1; d <= n; d++) cells += dayCell(`${month}-${String(d).padStart(2, '0')}`, now);
  return `<div class="card cal">
    <div class="cal-head">${arrow(prev, '‹', 'Previous month')}<div class="t">${monthName(month + '-01')} ${y}</div>${arrow(next, '›', 'Next month')}</div>
    <div class="cal-grid">${['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(d => `<div class="cal-dow">${d}</div>`).join('')}${cells}</div>
    <div class="cal-key">${CATS.map(c => `<span><i class="${c.key}"></i>${c.name}</span>`).join('')}</div>
  </div>`;
}

// ---------- averages ----------
function averages(){
  const short = s => String(s).slice(0, 3);
  // The month column is headed by whichever category knows its months ("Nov vs Oct").
  const known = CATS.map(c => c.month ? c.month() : null), h = known.find(Boolean);
  const head = h ? short(h.name) + (h.prevName ? ' vs ' + short(h.prevName) : '') : 'Last month';
  const rows = CATS.map((c, i) => {
    const avg = n => { const v = c.avg ? c.avg(n) : null; return v == null ? DASH : `<b>${dur(v)}</b>`; };
    const m = known[i], ch = m && m.prevAvgDay != null ? change(m.avgDay - m.prevAvgDay, c.more) : null;
    const mon = m ? `<span><b>${dur(m.avgDay)}</b>${ch ? ` <span class="${ch.good ? 'good' : 'bad'}">${ch.arrow}${ch.text}</span>` : ''}</span>` : DASH;
    return `<span class="name ${c.key}">${c.name}</span>${avg(7)}${avg(30)}${mon}`;
  }).join('');
  return `<div class="card"><div class="lab">Avg a day</div>
    <div class="avg"><span></span><span class="h">7-day</span><span class="h">30-day</span><span class="h">${esc(head)}</span>${rows}</div></div>`;
}

// ---------- 26 weeks ----------
// One category's weekly bars, scaled to its own biggest week, with the hours written down the left.
// vals = hours a day for each week, oldest first (null = no data, drawn as a grey column). labels = month names
// to write underneath, given only for the last chart.
function weekBars(c, vals, labels, w){
  const ph = 54, top = 6, gut = 24, slot = (w - gut) / vals.length, h = top + ph + (labels ? 16 : 4);
  const big = Math.max(0, ...vals.map(v => v || 0)), any = vals.some(v => v != null);
  const step = [.25, .5, 1, 2, 3, 4, 6, 8, 12].find(x => big / x <= 3) || 12, max = Math.max(1, Math.ceil(big / step - 1e-9)) * step;
  const y = v => f(top + ph - v / max * ph);
  let s = '';
  if (any) for (let t = 0; t <= max + 1e-9; t += step) s += `<line x1="${gut}" x2="${f(w)}" y1="${y(t)}" y2="${y(t)}" style="stroke:var(--line)"/><text x="${gut - 5}" y="${f(+y(t) + 3)}" font-size="9" text-anchor="end" style="fill:var(--mut)">${hoursTick(t)}</text>`;
  vals.forEach((v, i) => {
    const x = gut + i * slot;
    if (v == null) s += `<rect x="${f(x + 1)}" y="${top}" width="${f(slot - 2)}" height="${ph}" style="fill:var(--soft)"/>`;
    else s += `<rect class="${c.key}" x="${f(x + 1)}" y="${y(v)}" width="${f(slot - 2)}" height="${f(v / max * ph)}" rx="1.5"/>`;
    if (labels && labels[i]) s += `<text x="${f(x)}" y="${h - 3}" font-size="10" style="fill:var(--mut)">${esc(labels[i])}</text>`;
  });
  const last = vals[vals.length - 1];
  return `<div class="wk"><div class="wk-top"><span class="name ${c.key}">${c.name}</span><span>${last == null ? '—' : `this week ${last.toFixed(1)}h a day`}</span></div>
    <svg width="100%" viewBox="0 0 ${f(w)} ${h}">${s}</svg></div>`;
}
function weekCharts(){
  const base = weeks(26); if (!base.length) return '';      // no long history yet: nothing to line the weeks up on
  const w = plotWidth(), labels = base.map(k => k.label);
  return `<div class="card"><div class="lab">Hours a day, week by week</div>${CATS.map((c, i) =>
    weekBars(c, c.weeks ? c.weeks().map(k => k.v) : base.map(() => null), i === CATS.length - 1 ? labels : null, w)).join('')}</div>`;
}

// route = {name: 'history', month: 'YYYY-MM' | null (null = the current month)}
export function render(route){
  return `<h1>History</h1>${calendar(route.month)}${averages()}${weekCharts()}`;
}
