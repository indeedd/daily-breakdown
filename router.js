// Which screen is showing lives in the address, after the #, so links are plain <a href> and Back works.
//   #/recent                          Recent, today
//   #/recent/2026-12-08               Recent, that day
//   #/recent/2026-12-08/distraction   ...with a category chosen (deep | wind | distraction)
//   #/history   #/history/2026-11     History, this month or that month
//   #/settings
import {isDate} from './format.js';

export const CATS = ['deep', 'wind', 'distraction'];   // the toggle's order; the first is the default

// Text after the # -> {name, date, cat, month}. Anything unknown is Recent, today. date null means today.
export function parse(hash){
  const [name, a, b] = String(hash || '').replace(/^#\/?/, '').split('/');
  if (name === 'settings') return {name};
  if (name === 'history') return {name, month: /^\d{4}-(0[1-9]|1[0-2])$/.test(a || '') ? a : null};
  const date = isDate(a) ? a : null, cat = CATS.includes(b) ? b : CATS.includes(a) ? a : null;
  return {name: 'recent', date, cat};
}
// The address for a screen:  href('recent'), href('recent', '2026-12-08'), href('recent', date, 'wind'), href('history', '2026-11').
export const href = (name, a, b) => '#/' + [name, a, b].filter(Boolean).join('/');
// Go there. replace = do not leave the current screen in the Back list.
export const go = (to, replace) => { if (replace) location.replace(to); else location.hash = to; };
