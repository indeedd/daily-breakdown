// Sheet-style swiping between pages: the page follows the finger, the neighbouring page peeks in, and letting go
// either snaps across or springs back. Used for days on Recent and months on History.
//
// Newer is on the left, older on the right. So moving the finger left brings in the OLDER page (back in time) and
// moving it right brings in the NEWER one (toward today).
//
// The screen draws:   <div class="pg"><div class="pg-track">
//                       <div class="pg-pane">the page being shown</div>
//                       <div class="pg-pane" data-side="newer" aria-hidden="true" inert>…</div>    (left out at an end)
//                       <div class="pg-pane" data-side="older" aria-hidden="true" inert>…</div>
//                     </div></div>
// and calls pager(thatDiv, side => go to the page on that side). Layout is in index.html (.pg).
// True from the moment a page starts following a finger (or sliding by itself) until it has come to rest. The app
// holds back any redraw while this is true, and is told when it ends.
let active = false, ended = () => {};
export const swiping = () => active;
export const onSwipeEnd = fn => { ended = fn; };

const SLIDE = 'transform .3s cubic-bezier(.22,.8,.3,1)', SPRING = 'transform .38s cubic-bezier(.3,1.35,.5,1)', EASE_BACK = 'transform .3s cubic-bezier(.2,.8,.3,1)';

export function pager(wrap, onGo){
  const track = wrap.querySelector('.pg-track');
  const has = side => !!track.querySelector(`.pg-pane[data-side="${side}"]`);
  const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  let st = null, busy = false;
  const place = (x, how) => { track.style.transition = how || 'none'; track.style.transform = x ? `translateX(${x}px)` : ''; };
  const rest = () => { if (!active && !wrap.classList.contains('live')) return; wrap.classList.remove('live'); track.style.transition = ''; track.style.transform = ''; active = false; ended(); };
  // Past an end there is no page to show: the page moves less and less the further the finger goes.
  const rubber = (d, w) => Math.sign(d) * (1 - 1 / (Math.abs(d) * .55 / w + 1)) * w;

  // Finish the move: across to the page on that side, or (side null) back to where it was.
  function settle(side, fromEnd){
    if (!side) {
      if (!track.style.transform || still) return rest();
      track.addEventListener('transitionend', rest, {once: true}); setTimeout(rest, 500);   // the timer is in case the transition never reports back
      return place(0, fromEnd ? EASE_BACK : SPRING);
    }
    busy = true;
    const done = () => { if (!busy) return; busy = false; active = false; onGo(side); };
    if (still) return done();
    track.addEventListener('transitionend', done, {once: true}); setTimeout(done, 450);   // the timer is for a slide that had nowhere left to go
    place(side === 'newer' ? wrap.clientWidth : -wrap.clientWidth, SLIDE);
  }

  wrap.addEventListener('touchstart', e => {
    if (busy || e.touches.length !== 1) { st = null; return; }
    const t = e.touches[0]; st = {x: t.clientX, y: t.clientY, mode: null, off: 0, d: 0, pts: [[t.clientX, e.timeStamp]]};
  }, {passive: true});
  wrap.addEventListener('touchmove', e => {
    if (!st || busy) return;
    const t = e.touches[0], dx = t.clientX - st.x, dy = t.clientY - st.y;
    if (!st.mode) {                                    // wait to see which way the finger is going
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      st.mode = Math.abs(dx) > Math.abs(dy) * 1.2 ? 'x' : 'y';
      if (st.mode === 'x') { st.off = dx; wrap.classList.add('live'); active = true; }
    }
    if (st.mode !== 'x') return;                       // up and down is ordinary scrolling
    e.preventDefault();
    st.d = dx - st.off;
    place(has(st.d > 0 ? 'newer' : 'older') ? st.d : rubber(st.d, wrap.clientWidth));
    st.pts.push([t.clientX, e.timeStamp]); if (st.pts.length > 12) st.pts.shift();
  }, {passive: false});
  const end = e => {
    const s = st; st = null;
    if (!s || s.mode !== 'x' || busy) return;
    const side = s.d > 0 ? 'newer' : 'older', w = wrap.clientWidth, b = s.pts[s.pts.length - 1];
    // Speed in px per ms over the last 100ms of movement; none if the finger had stopped before lifting.
    const a = s.pts.find(p => b[1] - p[1] <= 100), v = e.timeStamp - b[1] > 100 || b[1] <= a[1] ? 0 : (b[0] - a[0]) / (b[1] - a[1]);
    const flick = Math.abs(v) > .3 && Math.sign(v) === Math.sign(s.d) && Math.abs(s.d) > 12;
    const back = Math.abs(v) > .3 && Math.sign(v) !== Math.sign(s.d);   // dragged across, then flicked back
    const go = e.type === 'touchend' && has(side) && !back && (Math.abs(s.d) > w * .25 || flick);
    settle(go ? side : null, !has(side));
  };
  wrap.addEventListener('touchend', end); wrap.addEventListener('touchcancel', end);

  return {
    // Slide to the page on that side without a finger (hidden buttons, arrow keys). Nothing happens at an end.
    slide(side){ if (busy || !has(side)) return false; wrap.classList.add('live'); active = true; track.getBoundingClientRect(); settle(side); return true; },
  };
}
