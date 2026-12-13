// The charts, as plain functions: numbers and options in, a piece of HTML/SVG out. They know nothing about where the
// numbers came from. Colours are CSS variables (see index.html), never written in here.
import {HRS, hourLab, esc, dur, hoursTick} from './format.js';

// Width available inside a card, for charts that draw their own text (so the text is not stretched).
export const plotWidth = () => { const m = typeof document !== 'undefined' && document.querySelector('main'); return Math.max(240, Math.min((m ? m.clientWidth : 390) - 64, 496)); };

const f = n => +n.toFixed(2);
const SUN = 'M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1', MOON = 'M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z';
// Sun (woke up) or moon (fell asleep), centred on cx,cy and size px wide.
function mark(kind, cx, cy, size, backing){
  const k = size / 24, g = `<g transform="translate(${f(cx - size/2)} ${f(cy - size/2)}) scale(${f(k)})">`;
  return (backing ? `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(size/2 + 1.5)}" style="fill:var(--card)"/>` : '') + (kind === 'wake'
    ? `${g}<title>Woke up</title><circle cx="12" cy="12" r="4" style="fill:var(--wake)"/><path d="${SUN}" fill="none" stroke-width="2.5" stroke-linecap="round" style="stroke:var(--wake)"/></g>`
    : `${g}<title>Fell asleep</title><path d="${MOON}" style="fill:var(--asleep)"/></g>`);
}
// From sleep stretches ([from, to] minutes after 3am) to the columns you woke / fell asleep in. A stretch that
// runs off either end of the day started or ended in another day, so it gets no mark here.
const marksOf = sleep => (sleep || []).flatMap(([a, b]) => [a > 0 && a < 1440 ? {kind: 'asleep', col: Math.floor(a / 60)} : null, b > 0 && b < 1440 ? {kind: 'wake', col: Math.min(23, Math.floor(b / 60))} : null]).filter(Boolean);
// The part of column i that was slept through, as [from, to] fractions of the hour.
const sleptIn = (sleep, i) => (sleep || []).map(([a, b]) => [Math.max(a, i * 60), Math.min(b, i * 60 + 60)]).filter(([a, b]) => b > a).map(([a, b]) => [(a - i * 60) / 60, (b - i * 60) / 60]);

// One day, hour by hour: 24 columns from 3am.
//   mins[24]    minutes in each hour (drawn up to 60)
//   color       bar colour (red for Distraction, the category's bar colour otherwise)
//   attempts    [{h: clock hour, outcome}]; dots inside the plot, stacked from the top, at most 4 an hour
//               (red = went through; anything else is stopped)
//   sleep       [[from, to]] minutes after 3am, shaded to the minute; null = unknown, nothing shaded
//   marks       draw the sun / moon above the hour you woke / fell asleep
//   weekday     tint 9am-6pm as work hours
//   band        tint other hours instead: {from, to (clock hours, to not included), color}. Overrides weekday.
//   nowMin      today only: minutes since 3am at the last update, where the counted numbers end
//   clock       today only: minutes since 3am on the phone's clock (1440 = already past this day, null = unknown).
//               See hourNow() for what the two draw. The chart carries what hourNow() needs, so the screen can
//               redraw just that part as the minutes pass.
export function hourChart({mins = [], color = 'var(--red)', attempts = [], sleep = null, marks = true, weekday = false, band = weekday ? {from: 9, to: 18, color: 'var(--work)'} : null, nowMin = null, clock = null, w = plotWidth()}){
  const mk = marks ? marksOf(sleep) : [], top = mk.length ? 16 : 4, ph = 80, slot = w / 24, bw = Math.max(slot - 3, 3);
  const live = nowMin == null ? null : hourNow({upd: nowMin, clock, slot, top, ph});
  let s = '';
  HRS.forEach((hr, i) => {
    const x = i * slot, bg = band && hr >= band.from && hr < band.to ? band.color : 'var(--soft)';
    s += `<rect x="${f(x+.5)}" y="${top}" width="${f(slot-1)}" height="${ph}" style="fill:${bg}"/>`;
    sleptIn(sleep, i).forEach(([a, b]) => { s += `<rect x="${f(x + .5 + a*(slot-1))}" y="${top}" width="${f((b-a)*(slot-1))}" height="${ph}" style="fill:var(--sleep)"/>`; });
  });
  if (live) s += `<defs><pattern id="hn-stripe" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="8" height="8" style="fill:var(--bg)"/><rect width="4" height="8" style="fill:var(--line)"/></pattern></defs><g class="hn-back">${live.back}</g>`;
  HRS.forEach((hr, i) => {
    const x = i * slot;
    const v = Math.min(mins[i] || 0, 60), bh = v / 60 * ph;
    if (v >= .5) s += `<rect x="${f(x + (slot-bw)/2)}" y="${f(top+ph-bh)}" width="${f(bw)}" height="${f(bh)}" rx="2" style="fill:${color}"/>`;
    attempts.filter(a => a.h === hr).sort((a, b) => (a.outcome === 'through') - (b.outcome === 'through')).slice(0, 4).forEach((a, k) => {
      const through = a.outcome === 'through';
      s += `<circle cx="${f(x + slot/2)}" cy="${top + 7 + k*10}" r="3.4" stroke-width="1.6" style="fill:var(${through ? '--red' : '--card'});stroke:var(${through ? '--card' : '--green'})"><title>${through ? 'Went through' : 'Stopped'}</title></circle>`;
    });
    if (i % 3 === 0) s += `<text x="${f(x+1)}" y="${top+ph+12}" font-size="10" style="fill:var(--mut)">${hourLab(hr)}</text>`;
  });
  mk.forEach(m => { s += mark(m.kind, m.col * slot + slot/2, 7, 11); });
  if (live) s += `<g class="hn-front">${live.front}</g>`;
  return `<svg width="100%" viewBox="0 0 ${f(w)} ${top+ph+16}"${live ? ` data-upd="${nowMin}" data-slot="${slot}" data-top="${top}" data-ph="${ph}"` : ''}>${s}</svg>`;
}
// Today's hour chart, the part that depends on the time. upd = minutes since 3am at the last update, clock = the
// same for the phone's clock (1440 = the phone is already past this day, null = unknown or behind this day).
//   back   goes behind the bars: grey diagonal stripes from the last update to now (time that has passed but is
//          not counted yet; none when the two are within a minute), then the plain "not yet happened" tint after now
//   front  goes on top: the dotted gold line at now
// Both are to the minute, column by column, so the 1px gaps between the hours stay.
export function hourNow({upd, clock, slot, top, ph}){
  const end = clock == null ? upd : Math.min(clock, 1440), from = Math.max(upd, end);
  const cols = (a, b, fill) => { let s = ''; if (b > a) for (let i = Math.floor(a / 60); i < 24 && i * 60 < b; i++) {
    const x0 = Math.max(a, i * 60) / 60 - i, x1 = Math.min(b, i * 60 + 60) / 60 - i;
    s += `<rect x="${f(i * slot + .5 + x0 * (slot - 1))}" y="${top}" width="${f((x1 - x0) * (slot - 1))}" height="${ph}" style="fill:${fill}"/>`; } return s; };
  const x = f(end / 60 * slot);
  return {back: (end - upd > 1 ? cols(upd, end, 'url(#hn-stripe)').replace(/<rect /g, '<rect class="wait" ') : '') + cols(from, 1440, 'var(--future)'),
    front: clock == null || clock >= 1440 ? '' : `<line class="now" x1="${x}" x2="${x}" y1="${top - 3}" y2="${top + ph}" stroke-width="2" stroke-linecap="round" stroke-dasharray="0 5" style="stroke:var(--now)"><title>Now</title></line>`};
}

// Several days as rows of 24 cells: the darker the cell, the more minutes that hour.
//   rows   [{label, mins[24], sleep}]  (sleep as in hourChart; empty cells are shaded for it, with the sun / moon
//          in the cell you woke / fell asleep in). A row with blank: true keeps its place and label but draws no
//          cells: a day with no hourly detail, which is not the same as a day with nothing in it.
//   color  cell colour
//   axis   false = leave out the hour labels underneath (for a card that draws more rows below, in the same columns:
//          labels take 30px on the left, then 24 equal columns)
// The "avg" row and the average wake / asleep lines of the Last 7 days card are not here; they belong to that card.
export function heatGrid({rows = [], color = 'var(--red)', axis = true, w = plotWidth()}){
  const lw = 30, slot = (w - lw) / 24, rh = Math.min(Math.round(slot), 18), gap = 2;
  let s = '';
  rows.forEach((r, k) => {
    const y = k * (rh + gap), mk = r.blank ? [] : marksOf(r.sleep);
    s += `<text x="0" y="${f(y + rh/2 + 4)}" font-size="11" style="fill:var(--mut)">${esc(r.label)}</text>`;
    if (r.blank) return;
    for (let i = 0; i < 24; i++) {
      const x = lw + i * slot, v = Math.min(r.mins[i] || 0, 60);
      s += `<rect x="${f(x)}" y="${y}" width="${f(slot-1)}" height="${rh}" rx="2" style="fill:var(--soft)"/>`;
      if (v >= .5) s += `<rect x="${f(x)}" y="${y}" width="${f(slot-1)}" height="${rh}" rx="2" style="fill:${color};fill-opacity:${f(.15 + .85 * v / 60)}"><title>${dur(v)}</title></rect>`;
      else sleptIn(r.sleep, i).forEach(([a, b]) => { s += `<rect x="${f(x + a*(slot-1))}" y="${y}" width="${f((b-a)*(slot-1))}" height="${rh}" style="fill:var(--sleep)"/>`; });
    }
    mk.forEach(m => { s += mark(m.kind, lw + m.col * slot + (slot-1)/2, y + rh/2, Math.min(rh, slot) - 5, true); });
  });
  const h = rows.length * (rh + gap);
  if (!axis) return `<svg width="100%" viewBox="0 0 ${f(w)} ${h}" style="display:block">${s}</svg>`;
  HRS.forEach((hr, i) => { if (i % 3 === 0) s += `<text x="${f(lw + i*slot)}" y="${h + 11}" font-size="10" style="fill:var(--mut)">${hourLab(hr)}</text>`; });
  return `<svg width="100%" viewBox="0 0 ${f(w)} ${h + 15}">${s}</svg>`;
}

// One labelled bar:  label | bar | value.  Used for sites, days of the week and "right before an attempt".
//   label, sub   text on the left (sub is a small second line)
//   pct          how full the bar is, 0-100
//   color        fill; track = the bar's background; valueColor = colour of the value text
//   href         makes the whole row a link; sel = shown as the chosen row; watch = bold red name (X, TikTok)
//   icon         ready-made HTML drawn before the label (the sites' dot shapes); not escaped, so never data
export function barRow({label, sub = '', value = '', pct = 0, color = 'var(--mut)', track = '', valueColor = '', href = '', sel = false, watch = false, icon = ''}){
  const tag = href ? 'a' : 'div';
  return `<${tag} class="r${sel ? ' sel' : ''}${watch ? ' watch' : ''}"${href ? ` href="${esc(href)}"` : ''}>${icon ? `<div class="i" aria-hidden="true">${icon}</div>` : ''}<div class="n">${esc(label)}${sub ? `<div class="d">${esc(sub)}</div>` : ''}</div>`
    + `<div class="b"${track ? ` style="background:${track}"` : ''}><span style="width:${f(Math.max(0, Math.min(pct, 100)))}%;background:${color}"></span></div>`
    + `<div class="v"${valueColor ? ` style="color:${valueColor}"` : ''}>${esc(value)}</div></${tag}>`;
}
// A stack of bar rows. cls adds a layout: 'week' (tappable days) or 'lead' (wide labels).
export const barList = (rows, cls = '') => `<div class="bars${cls ? ' ' + cls : ''}">${rows.map(barRow).join('')}</div>`;

// Hours a day, week by week (26 bars), scaled to the biggest week, with the hours written down the left side.
//   weeks    [{v: hours a day or null for "no data yet", label: text under the bar or ''}], oldest first
//   target   hours, drawn as a dashed line; null = no line
//   color    one colour, or a function of v (default: red over target, green under)
export function weekChart({weeks = [], target = null, color = null, w = plotWidth()}){
  const ph = 90, top = 10, h = top + ph + 20, gut = 24, slot = (w - gut) / (weeks.length || 1);
  const col = typeof color === 'function' ? color : color ? () => color : v => target != null && v > target ? 'var(--red)' : 'var(--green)';
  // Top of the scale: the biggest week (or the target, if higher) rounded up to a step that gives at most 4 lines.
  const big = Math.max(target || 0, ...weeks.map(k => k.v || 0)), step = [.25, .5, 1, 2, 3, 4, 6, 8, 12, 24].find(x => big / x <= 4) || 24, max = Math.max(1, Math.ceil(big / step - 1e-9)) * step;
  const y = v => f(top + ph - v / max * ph);
  let s = '';
  for (let t = 0; t <= max + 1e-9; t += step) s += `<line x1="${gut}" x2="${f(w)}" y1="${y(t)}" y2="${y(t)}" style="stroke:var(--line)"/><text x="${gut - 5}" y="${f(+y(t) + 3)}" font-size="9" text-anchor="end" style="fill:var(--mut)">${hoursTick(t)}</text>`;
  weeks.forEach((k, i) => {
    const x = gut + i * slot;
    if (k.v == null) s += `<rect x="${f(x+1)}" y="${top}" width="${f(slot-2)}" height="${ph}" style="fill:var(--soft)"/>`;
    else s += `<rect x="${f(x+1)}" y="${y(k.v)}" width="${f(slot-2)}" height="${f(k.v / max * ph)}" rx="1.5" style="fill:${col(k.v)}"/>`;
    if (k.label) s += `<text x="${f(x)}" y="${h-4}" font-size="10" style="fill:var(--mut)">${esc(k.label)}</text>`;
  });
  if (target != null) s += `<line x1="${gut}" x2="${f(w)}" y1="${y(target)}" y2="${y(target)}" stroke-dasharray="3 3" opacity=".5" style="stroke:var(--ink)"/>`;
  return `<svg width="100%" viewBox="0 0 ${f(w)} ${h}">${s}</svg>`;
}
