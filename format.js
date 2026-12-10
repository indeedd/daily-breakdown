// How dates, lengths of time and clock times are written, as set out in the v2 spec. No data, no drawing.

// A day runs 3am to 3am. Column i of any 24-hour chart is clock hour HRS[i].
export const DAY_START = 3;
export const HRS = [3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,0,1,2];

// Fixed wording for the averages, so every screen says the same thing.
export const LABEL = {avg7: '7-day avg', avg30: '30-day avg', avgDay: 'Avg Day', avgWeek: 'Avg Week'};

export const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

// ---------- dates (always 'YYYY-MM-DD' strings between modules) ----------
export const D = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
export const addDays = (s, n) => { const d = D(s); d.setDate(d.getDate() + n); return iso(d); };
export const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && iso(D(s)) === s;
export const isWeekday = s => D(s).getDay() % 6 !== 0;

export const dayTitle = s => D(s).toLocaleDateString('en-US', {weekday: 'short', month: 'short', day: 'numeric'});   // Wed, Dec 9
export const weekday = s => D(s).toLocaleDateString('en-US', {weekday: 'short'});                                   // Wed
export const dayLetter = s => weekday(s)[0];                                                                        // W
export const monthName = d => (typeof d === 'string' ? D(d) : d).toLocaleDateString('en-US', {month: 'long'});      // October
export const monthShort = d => (typeof d === 'string' ? D(d) : d).toLocaleDateString('en-US', {month: 'short'});    // Oct
// Dec 2–8, or Nov 28 – Dec 4 when the two ends are in different months.
export const dateRange = (a, b) => {
  const x = D(a), y = D(b);
  return x.getMonth() === y.getMonth() ? `${monthShort(x)} ${x.getDate()}–${y.getDate()}` : `${monthShort(x)} ${x.getDate()} – ${monthShort(y)} ${y.getDate()}`;
};

// ---------- lengths of time (always minutes in, text out) ----------
// Under an hour: 48m. An hour or more: 2h 05m. Never 0.8h.
export const dur = v => { v = Math.round(v || 0); return v >= 60 ? Math.floor(v / 60) + 'h ' + String(v % 60).padStart(2, '0') + 'm' : v + 'm'; };
// Weekly totals only (minutes in, like everything else): 15.2h.
export const hoursDec = v => ((v || 0) / 60).toFixed(1) + 'h';

// ---------- clock times ----------
export const hourLab = h => (h % 12 || 12) + (h < 12 ? 'a' : 'p');                          // 3a, 12p (chart axes)
// Minutes after midnight -> 6:38a (chart notes such as "avg wake 6:38a").
export const clockShort = m => { m = ((Math.round(m) % 1440) + 1440) % 1440; const h = Math.floor(m / 60); return (h % 12 || 12) + ':' + String(m % 60).padStart(2, '0') + (h < 12 ? 'a' : 'p'); };
// Minutes after 3am (how the data counts a day) -> 6:38a.
export const dayMinuteClock = m => clockShort(m + DAY_START * 60);
// A real moment -> 2:56 PM (the "updated" line).
export const clockLong = t => new Date(t).toLocaleTimeString('en-US', {hour: 'numeric', minute: '2-digit'});

// ---------- changes ----------
// diff = this minus that. moreIsBetter is true for Deep work and Wind down, false for Distraction.
// Gives the arrow, the amount as text and whether it counts as good.
// Gives null when there is nothing to show: no change (as written, so 0.4m is no change), or nothing to compare with.
export const change = (diff, moreIsBetter, fmt = dur) => {
  if (diff == null || isNaN(diff) || fmt(Math.abs(diff)) === fmt(0)) return null;
  return {arrow: diff > 0 ? '▲' : '▼', text: fmt(Math.abs(diff)), good: (diff > 0) === !!moreIsBetter};
};
// Tick labels for a chart's hours axis: 0, 2h, 4h; 30m when a tick falls between hours.
export const hoursTick = h => h === 0 ? '0' : Number.isInteger(h) ? h + 'h' : dur(h * 60);
