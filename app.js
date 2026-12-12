// Daily Breakdown, v2 shell: reads the address, picks the screen, draws it, keeps the tab bar in step.
//   data.js     fetch, the copy saved on the phone, the data contract        format.js   how times and dates are written
//   charts.js   hour chart, heat grid, bar rows, 26-week chart               router.js   the #/screen/date address
//   recent.js, history.js, settings.js   one per tab                         swipe.js    sliding between days / months
import {state, load, onChange, today} from './data.js';
import {parse} from './router.js';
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
function render(){
  const r = route(), view = $('#view');
  $('#nav').classList.toggle('hide', !state.data);
  document.querySelectorAll('nav a').forEach(a => { const on = a.dataset.tab === r.name; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  view.innerHTML = screens[r.name].render(r);
  if (screens[r.name].mount) screens[r.name].mount(view, render);
}

let shown = null;
addEventListener('hashchange', () => { const name = route().name; if (name !== shown) scrollTo(0, 0); shown = name; render(); });
onChange(render);

// Arrow keys go to the screen that is showing (days on Recent, months on History), unless you are typing.
document.addEventListener('keydown', e => {
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName || '')) return;
  const s = screens[route().name]; if (s.key) s.key(e.key);
});

// Coming back to the app refreshes the data, but not while you are in Settings: that would start an attempt with the
// old saved details, lock the button and redraw the boxes under your fingers.
document.addEventListener('visibilitychange', () => { if (!document.hidden && route().name !== 'settings') load(); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
shown = route().name;
load();
