// Daily Breakdown, v2 shell: reads the address, picks the screen, draws it, keeps the tab bar in step.
//   data.js     fetch, the copy saved on the phone, the data contract        format.js   how times and dates are written
//   charts.js   hour chart, heat grid, bar rows, 26-week chart               router.js   the #/screen/date address
//   recent.js, history.js, settings.js   one per tab                         swipe.js    sliding between days / months
import {state, load, onChange, today, freshness} from './data.js';
import {parse} from './router.js';
import {swiping, onSwipeEnd} from './swipe.js';
import * as recent from './recent.js';
import * as history from './history.js';
import * as settings from './settings.js';

const screens = {recent, history, settings};
const $ = s => document.querySelector(s);

// The screen the address asks for, made safe: no data yet means Settings, and Recent never runs past today.
// On Recent, r.cat is the chosen category (it sticks across days, tabs and restarts; see router.js).
function route(){
  const r = parse(location.hash);
  if (!state.data) return {name: 'settings'};
  if (r.name === 'recent') r.date = r.date && r.date < today() ? r.date : today();
  return r;
}
// What is on the screen, and what it was drawn from. `shown` is the screen last drawn (set by render itself, so it
// is right from the very first draw); `drawn` sums up everything a screen's content depends on.
let shown = null, drawn = null, waiting = false;
const stamp = r => r.name === 'settings' ? null      // Settings also shows "Connecting…" and messages, so it always redraws
  : [location.hash, r.date || '', r.cat || '', state.rev, state.error || '', freshness().old].join('|');
// Draws the screen. Moving within a screen (another day, another category, newer data) keeps the page where it is
// scrolled to; only going to a different screen starts at the top.
function render(){
  if (swiping()) { waiting = true; return; }          // never redraw under a finger; onSwipeEnd picks it up
  waiting = false;
  const r = route(), view = $('#view'), same = r.name === shown, y = scrollY;
  $('#nav').classList.toggle('hide', !state.data);
  document.querySelectorAll('nav a').forEach(a => { const on = a.dataset.tab === r.name; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  view.innerHTML = screens[r.name].render(r);
  shown = r.name; drawn = stamp(r);
  if (!same) scrollTo(0, 0); else if (scrollY !== y) scrollTo(0, y);
  if (screens[r.name].mount) screens[r.name].mount(view, render);
}

// We place the scroll ourselves (above), so the browser must not also restore it on Back or reload.
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
addEventListener('hashchange', render);
// Data events (a refresh starting, finishing, failing): redraw only if what is on the screen would come out different.
onChange(() => { const r = route(); if (r.name === shown && drawn !== null && stamp(r) === drawn) return; render(); });
onSwipeEnd(() => { if (waiting) render(); });

// Arrow keys go to the screen that is showing (days on Recent, months on History), unless you are typing.
document.addEventListener('keydown', e => {
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName || '')) return;
  const s = screens[route().name]; if (s.key) s.key(e.key);
});

// Coming back to the app refreshes the data, but not while you are in Settings: that would start an attempt with the
// old saved details, lock the button and redraw the boxes under your fingers.
document.addEventListener('visibilitychange', () => { if (!document.hidden && route().name !== 'settings') load(); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
load();
