// The charts, as plain functions: numbers and options in, a piece of HTML/SVG out. They know nothing about where the
// numbers came from. Colours are CSS variables (see index.html), so light and dark mode follow on their own.
import {HRS, hourLab, esc, dur} from './format.js';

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
//   sleep       [[from, to]] minutes after 3am, shaded to the minute; null = unknown, nothing shaded
//   marks       draw the sun / moon above the hour you woke / fell asleep
//   weekday     tint 9am-6pm as work hours
//   nowMin      minutes since 3am, today only: later hours are drawn as not yet happened
export function hourChart({mins = [], color = 'var(--red)', attempts = [], sleep = null, marks = true, weekday = false, nowMin = null, w = plotWidth()}){
  const mk = marks ? marksOf(sleep) : [], top = mk.length ? 16 : 4, ph = 80, slot = w / 24, bw = Math.max(slot - 3, 3);
  const nowCol = nowMin == null ? 24 : Math.floor(nowMin / 60);
  let s = '';
  HRS.forEach((hr, i) => {
    const x = i * slot, bg = i > nowCol ? '--future' : weekday && hr >= 9 && hr < 18 ? '--work' : '--soft';
    s += `<rect x="${f(x+.5)}" y="${top}" width="${f(slot-1)}" height="${ph}" style="fill:var(${bg})"/>`;
    sleptIn(sleep, i).forEach(([a, b]) => { s += `<rect x="${f(x + .5 + a*(slot-1))}" y="${top}" width="${f((b-a)*(slot-1))}" height="${ph}" style="fill:var(--sleep)"/>`; });
    const v = Math.min(mins[i] || 0, 60), bh = v / 60 * ph;
    if (v >= .5) s += `<rect x="${f(x + (slot-bw)/2)}" y="${f(top+ph-bh)}" width="${f(bw)}" height="${f(bh)}" rx="2" style="fill:${color}"/>`;
    attempts.filter(a => a.h === hr).sort((a, b) => (a.outcome === 'through') - (b.outcome === 'through')).slice(0, 4).forEach((a, k) => {
      const through = a.outcome === 'through';
      s += `<circle cx="${f(x + slot/2)}" cy="${top + 7 + k*10}" r="3.4" stroke-width="1.6" style="fill:var(${through ? '--red' : '--card'});stroke:var(${through ? '--card' : '--green'})"><title>${through ? 'Went through' : 'Stopped'}</title></circle>`;
    });
    if (i % 3 === 0) s += `<text x="${f(x+1)}" y="${top+ph+12}" font-size="10" style="fill:var(--mut)">${hourLab(hr)}</text>`;
  });
  mk.forEach(m => { s += mark(m.kind, m.col * slot + slot/2, 7, 11); });
  return `<svg width="100%" viewBox="0 0 ${f(w)} ${top+ph+16}">${s}</svg>`;
}

// Several days as rows of 24 cells: the darker the cell, the more minutes that hour.
//   rows   [{label, mins[24], sleep}]  (sleep as in hourChart; empty cells are shaded for it, with the sun / moon
//          in the cell you woke / fell asleep in)
//   color  cell colour
// The "avg" row and the average wake / asleep lines of the Last 7 days card are not here; they belong to that card.
export function heatGrid({rows = [], color = 'var(--red)', w = plotWidth()}){
  const lw = 30, slot = (w - lw) / 24, rh = Math.min(Math.round(slot), 18), gap = 2;
  let s = '';
  rows.forEach((r, k) => {
    const y = k * (rh + gap), mk = marksOf(r.sleep);
    s += `<text x="0" y="${f(y + rh/2 + 4)}" font-size="11" style="fill:var(--mut)">${esc(r.label)}</text>`;
    for (let i = 0; i < 24; i++) {
      const x = lw + i * slot, v = Math.min(r.mins[i] || 0, 60);
      s += `<rect x="${f(x)}" y="${y}" width="${f(slot-1)}" height="${rh}" rx="2" style="fill:var(--soft)"/>`;
      if (v >= .5) s += `<rect x="${f(x)}" y="${y}" width="${f(slot-1)}" height="${rh}" rx="2" style="fill:${color};fill-opacity:${f(.15 + .85 * v / 60)}"><title>${dur(v)}</title></rect>`;
      else sleptIn(r.sleep, i).forEach(([a, b]) => { s += `<rect x="${f(x + a*(slot-1))}" y="${y}" width="${f((b-a)*(slot-1))}" height="${rh}" style="fill:var(--sleep)"/>`; });
    }
    mk.forEach(m => { s += mark(m.kind, lw + m.col * slot + (slot-1)/2, y + rh/2, Math.min(rh, slot) - 5, true); });
  });
  const h = rows.length * (rh + gap);
  HRS.forEach((hr, i) => { if (i % 3 === 0) s += `<text x="${f(lw + i*slot)}" y="${h + 11}" font-size="10" style="fill:var(--mut)">${hourLab(hr)}</text>`; });
  return `<svg width="100%" viewBox="0 0 ${f(w)} ${h + 15}">${s}</svg>`;
}

// One labelled bar:  label | bar | value.  Used for sites, days of the week and "right before an attempt".
//   label, sub   text on the left (sub is a small second line)
//   pct          how full the bar is, 0-100
//   color        fill; track = the bar's background; valueColor = colour of the value text
//   href         makes the whole row a link; sel = shown as the chosen row; watch = bold red name (X, TikTok)
export function barRow({label, sub = '', value = '', pct = 0, color = 'var(--mut)', track = '', valueColor = '', href = '', sel = false, watch = false}){
  const tag = href ? 'a' : 'div';
  return `<${tag} class="r${sel ? ' sel' : ''}${watch ? ' watch' : ''}"${href ? ` href="${esc(href)}"` : ''}><div class="n">${esc(label)}${sub ? `<div class="d">${esc(sub)}</div>` : ''}</div>`
    + `<div class="b"${track ? ` style="background:${track}"` : ''}><span style="width:${f(Math.max(0, Math.min(pct, 100)))}%;background:${color}"></span></div>`
    + `<div class="v"${valueColor ? ` style="color:${valueColor}"` : ''}>${esc(value)}</div></${tag}>`;
}
// A stack of bar rows. cls adds a layout: 'week' (tappable days) or 'lead' (wide labels).
export const barList = (rows, cls = '') => `<div class="bars${cls ? ' ' + cls : ''}">${rows.map(barRow).join('')}</div>`;

// Hours a day, week by week (26 bars by default), with a dashed target line.
//   weeks    [{v: hours a day or null for "no data yet", label: text under the bar or ''}], oldest first
//   target   hours; null = no line.  targetLabel = text on the line
//   max      top of the scale, in hours
//   color    one colour, or a function of v (default: red over target, green under)
export function weekChart({weeks = [], target = 1, targetLabel = '', max = 4, color = null, w = plotWidth()}){
  const ph = 90, top = 10, h = top + ph + 20, slot = w / (weeks.length || 1);
  const col = typeof color === 'function' ? color : color ? () => color : v => v > target ? 'var(--red)' : 'var(--green)';
  let s = '';
  weeks.forEach((k, i) => {
    const x = i * slot;
    if (k.v == null) s += `<rect x="${f(x+1)}" y="${top}" width="${f(slot-2)}" height="${ph}" style="fill:var(--soft)"/>`;
    else { const bh = Math.min(k.v, max) / max * ph; s += `<rect x="${f(x+1)}" y="${f(top+ph-bh)}" width="${f(slot-2)}" height="${f(bh)}" rx="1.5" style="fill:${col(k.v)}"/>`; }
    if (k.label) s += `<text x="${f(x)}" y="${h-4}" font-size="10" style="fill:var(--mut)">${esc(k.label)}</text>`;
  });
  if (target != null) { const ty = f(top + ph - Math.min(target, max) / max * ph);
    s += `<line x1="0" x2="${f(w)}" y1="${ty}" y2="${ty}" stroke-dasharray="3 3" opacity=".5" style="stroke:var(--ink)"/>` + (targetLabel ? `<text x="2" y="${ty-3}" font-size="9" style="fill:var(--mut)">${esc(targetLabel)}</text>` : ''); }
  return `<svg width="100%" viewBox="0 0 ${f(w)} ${h}">${s}</svg>`;
}
