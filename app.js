// Daily Breakdown, v1. Reads your data from your Google Apps Script (read address + READ_KEY saved on this phone only).
'use strict';
const HRS = [3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,0,1,2];
const SITE_COL = {YouTube:'#e0201b', Instagram:'#d81e5b', 'HBO Max':'#6b3fa0', Games:'#1f8a4c', Other:'#8a8f98'};
const LEADS = [['Sat down','idle 30+ min, then straight to a site'],['Short break','idle 5–30 min first'],['Work task','in a work page or app'],
  ['Email/texts','in mail or messages'],['Search','a Google search'],['Other','other browsing']];
const $ = s => document.querySelector(s);
const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const store = {get(k){try{return localStorage.getItem(k)}catch(e){return null}}, set(k,v){try{localStorage.setItem(k,v)}catch(e){}}};
const hm = v => { v = Math.round(v||0); return v >= 60 ? Math.floor(v/60)+'h '+String(v%60).padStart(2,'0')+'m' : v+'m'; };
const lab = h => (h%12||12) + (h<12?'a':'p');
const D = s => { const [y,m,d] = s.split('-').map(Number); return new Date(y, m-1, d); };
const iso = d => d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const fmtDay = s => D(s).toLocaleDateString('en-US',{weekday:'short', month:'short', day:'numeric'});
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

let data = null, tab = store.get('tab') || 'today', dayIdx = 1;

// ---------- data ----------
async function load(){
  const url = store.get('url'), key = store.get('key');
  if (!url || !key) { tab = 'settings'; render(); return; }
  const cached = store.get('data');
  if (cached && !data) { try { data = JSON.parse(cached); render(); } catch(e){} }
  window._loading = true; window._loadErr = null; render();
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 30000);
  try {
    const r = await fetch(url + '?read=1&r=' + encodeURIComponent(key), {cache:'no-store', redirect:'follow', signal: ctl.signal});
    const txt = await r.text();
    let j;
    try { j = JSON.parse(txt); }
    catch (e) {
      if (/denied/.test(txt)) throw new Error('Your script answered, but not with app data. Check the Apps Script was published as a New version after adding the read code.');
      if (/accounts\.google|signin|ServiceLogin/i.test(txt)) throw new Error('Google asked for a sign-in. In Apps Script, the deployment must be "Who has access: Anyone".');
      throw new Error('Unexpected reply (HTTP ' + r.status + '): ' + txt.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 120));
    }
    if (j.error) throw new Error(j.error === 'denied' ? 'The READ_KEY was not accepted. It must match the READ_KEY line in your Apps Script exactly.' : j.error);
    if (!j.days || !j.days.length) throw new Error('Connected, but there is no data yet. Run test_email.bat on the PC.');
    data = j; store.set('data', JSON.stringify(j)); if (tab === 'settings') tab = 'today';
  } catch(e) {
    window._loadErr = e.name === 'AbortError' ? 'No answer from your script after 30 seconds. Check the address ends in /exec.' : (e.message || 'Could not reach your script.');
    if (/Failed to fetch|Load failed|NetworkError/i.test(window._loadErr)) window._loadErr = 'Could not reach your script (' + window._loadErr + '). Check the address, and that you are online.';
  } finally { clearTimeout(timer); window._loading = false; }
  render();
}

// ---------- small chart helpers (SVG) ----------
function hourChart(day, w){
  const top = 8, ph = 80, h = top + ph + 52, slot = w / 24, bw = Math.max(slot - 3, 3);
  const weekday = D(day.date).getDay() % 6 !== 0;
  let s = '';
  HRS.forEach((hr, i) => {
    const x = i * slot, bg = (hr >= 23 || hr < 6) ? css('--sleep') : (weekday && hr >= 9 && hr < 18 ? css('--work') : css('--soft'));
    s += `<rect x="${x+.5}" y="${top}" width="${slot-1}" height="${ph}" fill="${bg}"/>`;
    const v = Math.min(day.hours[i] || 0, 60), bh = v / 60 * ph;
    if (v >= .5) s += `<rect x="${x + (slot-bw)/2}" y="${top+ph-bh}" width="${bw}" height="${bh}" rx="2" fill="${css('--red')}"/>`;
    const at = (day.attempts || []).filter(a => a.h === hr).sort((a,b) => (a.outcome==='through') - (b.outcome==='through'));
    at.slice(0, 4).forEach((a, k) => {
      const cy = top + ph + 9 + k * 9, cx = x + slot/2;
      s += a.outcome === 'through' ? `<circle cx="${cx}" cy="${cy}" r="3.4" fill="${css('--red')}"/>`
                                   : `<circle cx="${cx}" cy="${cy}" r="2.8" fill="none" stroke="${css('--green')}" stroke-width="1.6"/>`;
    });
    if (at.length > 4) s += `<text x="${x+slot/2}" y="${top+ph+46}" font-size="8" text-anchor="middle" fill="${css('--mut')}">+${at.length-4}</text>`;
    if (i % 3 === 0) s += `<text x="${x+2}" y="${h}" font-size="10" fill="${css('--mut')}">${lab(hr)}</text>`;
  });
  return `<svg width="100%" viewBox="0 0 ${w} ${h+6}" preserveAspectRatio="none">${s}</svg>`;
}
function siteBars(sites){
  const e = Object.entries(sites || {}).filter(([,v]) => v >= 1).sort((a,b) => b[1]-a[1]);
  if (!e.length) return '<div class="note">Nothing.</div>';
  const mx = e[0][1];
  return '<div class="bars">' + e.map(([n,v]) => `<div class="r"><div class="n">${esc(n)}</div><div class="b"><span style="width:${v/mx*100}%;background:${SITE_COL[n]||SITE_COL.Other}"></span></div><div class="v">${hm(v)}</div></div>`).join('') + '</div>';
}
function leadBars(atts){
  const c = {}; (atts || []).forEach(a => c[a.lead] = (c[a.lead]||0) + 1);
  const rows = LEADS.filter(([k]) => c[k]);
  if (!rows.length) return '<div class="note">No attempts.</div>';
  const mx = Math.max(...rows.map(([k]) => c[k]));
  const top = rows.reduce((a,b) => c[b[0]] > c[a[0]] ? b : a)[0];
  return '<div class="bars lead">' + rows.map(([k,d]) => `<div class="r"><div class="n">${k}<div class="d">${d}</div></div><div class="b"><span style="width:${c[k]/mx*100}%;background:${k===top?css('--red'):css('--mut')}"></span></div><div class="v">${c[k]}</div></div>`).join('') + '</div>';
}
function headline(total, target, label){
  const over = total > target;
  return `<div class="row"><div class="big" style="color:${over?css('--red'):css('--green')}">${hm(total)}</div><div class="sp"></div>
    <span class="tag" style="background:${over?css('--red'):css('--green')}">${over?'OVER':'UNDER'}</span></div>
    <div class="sub" style="margin-top:6px">${label} · target ${hm(target)}</div>`;
}
function attemptLine(atts){
  const n = (atts||[]).length, stopped = (atts||[]).filter(a => a.outcome !== 'through').length;
  return n ? `<span class="pill">${n} attempt${n>1?'s':''}</span> <span class="pill ${stopped?'ok':''}">${stopped} stopped</span>` : '<span class="pill ok">No attempts</span>';
}
function fresh(){
  const t = new Date(data.updated), age = (Date.now() - t) / 36e5;
  const when = t.toLocaleString('en-US',{weekday:'short', hour:'numeric', minute:'2-digit'});
  return `<span class="pill ${age > 3 ? 'bad' : ''}">${age > 3 ? 'PC data is old: ' : 'Updated '}${when}</span>`;
}

// ---------- screens ----------
function today(){
  const t = data.days.find(d => d.partial) || data.days[0], y = data.days.find(d => !d.partial);
  const w = Math.min($('main').clientWidth - 32, 528);
  return `<h1>Today</h1><div class="sub">${fmtDay(t.date)} · day runs 3am to 3am</div>
  ${window._loadErr ? `<div class="err">${esc(window._loadErr)} Showing the last saved data.</div>` : ''}
  <div class="card">${headline(t.total, data.target, 'so far today')}<div style="margin-top:10px">${attemptLine(t.attempts)}</div></div>
  <div class="card"><div class="lab">Hour by hour</div>${hourChart(t, w)}
    <div class="note"><span style="color:var(--red)">●</span> went through &nbsp; <span style="color:var(--green)">○</span> stopped</div></div>
  <div class="card"><div class="lab">By site</div>${siteBars(t.sites)}</div>
  ${y ? `<div class="card" onclick="go('days',1)"><div class="row"><div><div class="lab" style="margin:0">Yesterday</div><b style="font-size:20px;color:${y.total>data.target?css('--red'):css('--green')}">${hm(y.total)}</b></div><div class="sp"></div><span class="sub">See full day ›</span></div></div>` : ''}
  <div style="margin-top:14px;text-align:center">${fresh()}</div>`;
}
function days(){
  const full = data.days.filter(d => !d.partial);
  dayIdx = Math.max(0, Math.min(dayIdx - 1, full.length - 1)) + 1;
  const d = full[dayIdx - 1], w = Math.min($('main').clientWidth - 32, 528);
  const wk = full.slice(0, 7).reverse(), mx = Math.max(300, ...wk.map(x => x.total));
  return `<h1>Days</h1>
  <div class="card"><div class="dayhead"><button onclick="step(1)" ${dayIdx>=full.length?'disabled':''}>‹</button><div class="t">${fmtDay(d.date)}</div><button onclick="step(-1)" ${dayIdx<=1?'disabled':''}>›</button></div>
    <div style="margin-top:14px">${headline(d.total, data.target, 'distraction')}</div><div style="margin-top:10px">${attemptLine(d.attempts)}</div></div>
  <div class="card"><div class="lab">Hour by hour</div>${hourChart(d, w)}</div>
  <div class="card"><div class="lab">By site</div>${siteBars(d.sites)}</div>
  <div class="card"><div class="lab">Right before an attempt</div>${leadBars(d.attempts)}</div>
  <div class="card"><div class="lab">Last 7 days · tap a day</div><div class="bars week">${wk.map(x => {
    const i = full.indexOf(x) + 1, ov = x.total > data.target;
    return `<div class="r ${i===dayIdx?'sel':''}" onclick="dayIdx=${i};render()"><div class="n">${fmtDay(x.date)}</div><div class="b" style="background:${ov?css('--redsoft'):css('--greensoft')}"><span style="width:${x.total/mx*100}%;background:${css('--blue')}"></span></div><div class="v" style="color:${ov?css('--red'):css('--green')}">${hm(x.total)}</div></div>`; }).join('')}</div></div>`;
}
function trends(){
  const daily = data.daily || {}, keys = Object.keys(daily).sort(), last = keys[keys.length-1];
  if (!last) return '<h1>Trends</h1><div class="card note">No history yet.</div>';
  const back = n => { const out = []; let d = D(last); for (let i = 0; i < n; i++) { out.push(daily[iso(d)] || 0); d.setDate(d.getDate()-1); } return out; };
  const avg = a => a.reduce((x,y) => x+y, 0) / a.length;
  const a7 = avg(back(7)), a30 = avg(back(30));
  const month = (y, m) => { const n = new Date(y, m+1, 0).getDate(); let s = 0, have = 0; for (let i = 1; i <= n; i++) { const k = iso(new Date(y, m, i)); if (k in daily) { s += daily[k]; have++; } } return have >= 20 ? s / n : null; };
  const ld = D(last), lm = new Date(ld.getFullYear(), ld.getMonth()-1, 1), pm = new Date(ld.getFullYear(), ld.getMonth()-2, 1);
  const mA = month(lm.getFullYear(), lm.getMonth()), mB = month(pm.getFullYear(), pm.getMonth());
  const mname = d => d.toLocaleDateString('en-US',{month:'long'});
  const delta = (b, a, f) => a == null ? '' : `<div style="margin-top:6px;font-size:13px"><b style="color:${b<a?css('--green'):css('--red')}">${b<a?'▼':'▲'} ${f(Math.abs(b-a))}</b> <span class="sub">vs ${mname(pm).slice(0,3)}</span></div>`;
  // 26 weeks
  const w = Math.min($('main').clientWidth - 32, 528), h = 120, slot = w / 26; let s = '';
  const first = D(keys[0]);
  for (let i = 25; i >= 0; i--) {
    const we = D(last); we.setDate(we.getDate() - 7*i); const ws = new Date(we); ws.setDate(ws.getDate() - 6);
    const x = (25 - i) * slot;
    if (ws <= first) { s += `<rect x="${x+1}" y="10" width="${slot-2}" height="90" fill="${css('--soft')}"/>`; }
    else { let t = 0; for (let j = 0; j < 7; j++) { const d = new Date(ws); d.setDate(d.getDate()+j); t += daily[iso(d)] || 0; }
      const v = t / 7 / 60, bh = Math.min(v, 4) / 4 * 90;
      s += `<rect x="${x+1}" y="${100-bh}" width="${slot-2}" height="${bh}" rx="1.5" fill="${v>1?css('--red'):css('--green')}"/>`; }
    if (we.getDate() <= 7) s += `<text x="${x}" y="${h-4}" font-size="10" fill="${css('--mut')}">${we.toLocaleDateString('en-US',{month:'short'})}</text>`;
  }
  const ty = 100 - 1/4*90;
  s += `<line x1="0" x2="${w}" y1="${ty}" y2="${ty}" stroke="${css('--ink')}" stroke-dasharray="3 3" opacity=".5"/><text x="2" y="${ty-3}" font-size="9" fill="${css('--mut')}">1h target</text>`;
  return `<h1>Trends</h1>
  <div class="card row"><div class="stat"><b>${hm(a7)}</b><i>7-day average</i></div><div class="stat"><b>${hm(a30)}</b><i>30-day average</i></div></div>
  ${mA != null ? `<div class="card row"><div class="stat"><div class="lab" style="margin:0">Average a day</div><b>${hm(mA)}</b><i>${mname(lm)}</i>${delta(mA, mB, hm)}</div>
    <div class="stat"><div class="lab" style="margin:0">Average a week</div><b>${(mA*7/60).toFixed(1)}h</b><i>${mname(lm)}</i>${delta(mA*7/60, mB==null?null:mB*7/60, v => v.toFixed(1)+'h')}</div></div>` : ''}
  <div class="card"><div class="lab">Hours a day, week by week</div><svg width="100%" viewBox="0 0 ${w} ${h}">${s}</svg></div>`;
}
function settings(){
  const url = store.get('url') || '', has = !!store.get('key');
  const du = store.get('draft_url') || url, dk = store.get('draft_key') || '';
  return `<h1>Settings</h1>
  <div class="card"><div class="lab">Connection</div>
    <div class="sub">Your Apps Script web app address (ends in /exec). Anything after it is removed for you.</div>
    <div class="row"><input id="u" type="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://script.google.com/macros/s/.../exec" value="${esc(du)}" oninput="draft('u')"><button class="pbtn" onclick="pasteInto('u')">Paste</button></div>
    <div class="sub">Your READ_KEY${has ? ' (saved; enter again only to change it)' : ''}</div>
    <div class="row"><input id="k" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${has?'saved':'READ_KEY'}" value="${esc(dk)}" oninput="draft('k')"><button class="pbtn" onclick="pasteInto('k')">Paste</button></div>
    <button class="btn" onclick="save()" ${window._loading?'disabled':''}>${window._loading?'Connecting…':'Save and load'}</button>
    ${window._loadErr ? `<div class="err">${esc(window._loadErr)}</div>` : ''}
    <div class="note">What you type is kept even if you leave the app to copy something. Both stay on this phone only.</div></div>
  ${data ? `<div class="card"><div class="lab">Status</div>${fresh()}${data.stale ? `<div class="note">${esc(data.stale)}</div>` : ''}</div>` : ''}`;
}
window.draft = id => store.set(id === 'u' ? 'draft_url' : 'draft_key', $('#' + id).value);
window.pasteInto = async id => {
  try { const t = (await navigator.clipboard.readText()).trim(); $('#' + id).value = t; draft(id); }
  catch (e) { $('#' + id).focus(); alert('Tap and hold in the box, then tap Paste.'); }
};

// ---------- shell ----------
function render(){
  if (!data && tab !== 'settings') tab = 'settings';
  $('#nav').classList.toggle('hide', !data);
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  $('#view').innerHTML = ({today, days, trends, settings})[tab]();
  store.set('tab', tab);
}
window.go = (t, i) => { tab = t; if (i) dayIdx = i; render(); scrollTo(0, 0); };
window.step = n => { dayIdx += n; render(); };
window.save = () => {
  let u = $('#u').value.trim(); const k = $('#k').value.trim();
  u = u.replace(/\?.*$/, '');
  if (!u || (!k && !store.get('key'))) { window._loadErr = 'Fill in both boxes first.'; render(); return; }
  if (u) store.set('url', u); if (k) store.set('key', k);
  store.set('draft_url', ''); store.set('draft_key', '');
  tab = 'settings'; load();
};
document.querySelectorAll('nav button').forEach(b => b.onclick = () => go(b.dataset.tab));
let sx = null;
document.addEventListener('touchstart', e => { sx = e.touches[0].clientX; }, {passive:true});
document.addEventListener('touchend', e => { if (tab !== 'days' || sx == null) return; const dx = e.changedTouches[0].clientX - sx;
  if (Math.abs(dx) > 70) step(dx > 0 ? 1 : -1); sx = null; }, {passive:true});
document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
load();
