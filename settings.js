// Settings: the connection to your Apps Script, and how fresh the data is. Behaves as in v1 (SPEC-v2 section 4).
import {state, store, load, cleanUrl, cleanKey, readUrl, freshness, VER} from './data.js';
import {esc} from './format.js';
import {href, go} from './router.js';

export function render(){
  const url = store.get('url') || '', has = !!store.get('key');
  const du = store.get('draft_url') || url, dk = store.get('draft_key') || '';
  const fr = state.data ? freshness() : null;
  return `<h1>Settings</h1>
  <div class="card"><div class="lab">Connection</div>
    <label class="sub" for="u">Your Apps Script web app address (ends in /exec). Anything after it is removed for you.</label>
    <div class="row"><input id="u" type="url" autocomplete="off" autocapitalize="off" spellcheck="false" autocorrect="off" placeholder="https://script.google.com/macros/s/.../exec" value="${esc(du)}"><button class="pbtn" data-paste="u">Paste</button></div>
    <label class="sub" for="k">Your READ_KEY${has ? ' (saved; enter again only to change it)' : ''}</label>
    <div class="row"><input id="k" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" autocorrect="off" placeholder="${has ? 'saved' : 'READ_KEY'}" value="${esc(dk)}"><button class="pbtn" data-paste="k">Paste</button></div>
    <button class="btn" id="save" ${state.loading ? 'disabled' : ''}>${state.loading ? 'Connecting…' : 'Save and load'}</button>
    ${state.error ? `<div class="err">${esc(state.error)}</div>` : ''}
    ${state.error && url && has ? `<div class="note"><a href="${esc(readUrl())}" target="_blank" rel="noopener">Open the address in the browser</a>. You should see a page of text starting with {. A Google sign-in or error page means the fix is in the Apps Script deployment, not on this phone.</div>` : ''}
    <div class="note">What you type is kept even if you leave the app to copy something. Both stay on this phone only.</div></div>
  ${fr ? `<div class="card"><div class="lab">Status</div><span class="pill ${fr.old ? 'bad' : ''}">${fr.old ? 'PC data is old: ' : 'Updated '}${fr.when}</span>${state.data.stale ? `<div class="note">${esc(state.data.stale)}</div>` : ''}</div>` : ''}
  <div class="ver">App version ${VER}</div>`;
}

// Called after render() has been put on the page. rerender redraws this screen (to show a message).
export function mount(el, rerender){
  const box = id => el.querySelector('#' + id);
  const draft = id => store.set(id === 'u' ? 'draft_url' : 'draft_key', box(id).value);
  ['u', 'k'].forEach(id => { box(id).oninput = () => draft(id); });
  el.querySelectorAll('[data-paste]').forEach(b => { b.onclick = async () => {
    const id = b.dataset.paste;
    try { box(id).value = (await navigator.clipboard.readText()).trim(); draft(id); }
    catch (e) { box(id).focus(); alert('Tap and hold in the box, then tap Paste.'); }
  }; });
  box('save').onclick = async () => {
    const u = cleanUrl(box('u').value), k = cleanKey(box('k').value);
    const fail = msg => { state.error = msg; rerender(); };
    if (!u || (!k && !store.get('key'))) return fail('Fill in both boxes first.');
    if (!/^https:\/\/script\.google\.com\/.+\/exec$/.test(u)) return fail('That does not look like an Apps Script web app address. It should start with https://script.google.com/macros/s/ and end in /exec.');
    store.set('url', u); if (k) store.set('key', k);
    store.set('draft_url', ''); store.set('draft_key', '');
    if (await load()) go(href('recent'));       // on success, straight to today; on failure stay here with the message
  };
}
