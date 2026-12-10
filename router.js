// Which screen is showing lives in the address, after the #, so links are plain <a href> and Back works.
//   #/recent                          Recent, today
//   #/recent/2026-12-08               Recent, that day
//   #/recent/2026-12-08/distraction   ...with a category chosen (deep | wind | distraction)
//   #/recent/wind                     today, with a category chosen
//   #/history   #/history/2026-11     History, this month or that month
//   #/settings
import {isDate} from './format.js';
import {store} from './data.js';

export const CATS = ['deep', 'wind', 'distraction'];   // the toggle's order; the first is the default

// The chosen category sticks: an address that names one saves it on the phone, and an address that does not
// (the tab bar, day arrows, a restart) gets the saved one. So links only need a category when they change it.
const saveCat = c => { if (store.get('cat') !== c) store.set('cat', c); return c; };
export const savedCat = () => { const c = store.get('cat'); return CATS.includes(c) ? c : CATS[0]; };

// Text after the # -> {name, date, cat, month}. Anything unknown is Recent, today. date null means today.
// cat is always set on Recent (from the address, else the saved one, else Deep work).
export function parse(hash){
  const [name, a, b] = String(hash || '').replace(/^#\/?/, '').split('/');
  if (name === 'settings') return {name};
  if (name === 'history') return {name, month: /^\d{4}-(0[1-9]|1[0-2])$/.test(a || '') ? a : null};
  const date = isDate(a) ? a : null, cat = CATS.includes(b) ? b : CATS.includes(a) ? a : null;
  return {name: 'recent', date, cat: cat ? saveCat(cat) : savedCat()};
}
// The address for a screen:  href('recent'), href('recent', '2026-12-08'), href('recent', date, 'wind'), href('history', '2026-11').
export const href = (name, a, b) => '#/' + [name, a, b].filter(Boolean).join('/');
// Go there. replace = do not leave the current screen in the Back list.
export const go = (to, replace) => { if (replace) location.replace(to); else location.hash = to; };
