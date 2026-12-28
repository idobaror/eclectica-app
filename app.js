// ===== ליבת האפליקציה: כניסה, API, ניווט, כלי עזר =====
const CFG = window.APP_CONFIG;
const S = { session: null, user: null };
const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => Array.from(el.querySelectorAll(sel));

function esc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function can(perm) {
  if (!S.user) return false;
  if (!perm) return true;
  return S.user.perms.indexOf('admin') >= 0 || S.user.perms.indexOf(perm) >= 0;
}

// ---------- תאריכים ----------
const DAYS = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];
function parseIso(iso) { if (!/^\d{4}-\d{2}-\d{2}/.test(iso || '')) return null; const [y, m, d] = iso.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); }
function fmtDate(iso) { const d = parseIso(iso); return d ? `יום ${DAYS[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1}/${String(d.getFullYear()).slice(2)}` : ''; }
function shortDate(iso) { const d = parseIso(iso); return d ? `${d.getDate()}/${d.getMonth() + 1}/${String(d.getFullYear()).slice(2)}` : ''; }
function dateBox(iso) {
  const d = parseIso(iso);
  if (!d) return '<div class="date-box none"><b>?</b><span>ללא</span></div>';
  return `<div class="date-box"><b>${d.getDate()}/${d.getMonth() + 1}</b><span>${DAYS[d.getDay()]}</span></div>`;
}
function todayIso() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
function addDaysIso(iso, n) { const d = parseIso(iso); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }

function statusBadge(s) {
  const cls = { 'חדש!': 'new', 'פתוח': 'warn', 'בסגירה': 'closing', 'סגור': 'ok', 'קרה': 'teal', 'נפל': 'bad' }[s] || '';
  return `<span class="badge ${cls}">${esc(s || '—')}</span>`;
}
function waLink(phone, text) {
  const p = String(phone || '').replace(/\D/g, '').replace(/^0/, '972');
  const q = [p ? 'phone=' + p : '', text ? 'text=' + encodeURIComponent(text) : ''].filter(Boolean).join('&');
  const ua = navigator.userAgent || '';
  const pkg = 'com.whatsapp.w4b';   // תמיד וואטסאפ ביזנס
  if (/Android/i.test(ua)) return `intent://send?${q}#Intent;scheme=whatsapp;package=${pkg};S.browser_fallback_url=${encodeURIComponent('https://wa.me/' + p + (text ? '?text=' + encodeURIComponent(text) : ''))};end`;
  if (/iPhone|iPad|iPod/i.test(ua)) return `whatsapp://send?${q}`;
  return `https://wa.me/${p}${text ? '?text=' + encodeURIComponent(text) : ''}`;
}
async function copyText(t) { try { await navigator.clipboard.writeText(t); return true; } catch (e) { return false; } }
// {שם} {שם_פרטי} {תאריך} {מיקום} {קישור}
function fillTemplate(text, e, link, songsLink) {
  const first = String(e.name || '').trim().split(/\s+/)[0] || '';
  return String(text || '').replace(/\{שם\}/g, e.name || '').replace(/\{שם_פרטי\}/g, first).replace(/\{תאריך\}/g, shortDate(e.date))
    .replace(/\{מיקום\}/g, e.location || '').replace(/\{קישור\}/g, link || '').replace(/\{שירים\}/g, songsLink || '');
}

// ---------- טעינה והודעות ----------
let busyCount = 0;
function busy(on, text) {
  busyCount = Math.max(0, busyCount + (on ? 1 : -1));
  $('#busy').hidden = busyCount === 0;
  if (on) $('#busy-text').textContent = text || 'רגע…';
}
let toastTimer;
function toast(msg, type = '') {
  const el = $('#toast');
  el.textContent = msg; el.className = 'toast ' + type; el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, type === 'bad' ? 6000 : 3000);
}

// ---------- API ----------
async function api(action, payload, extra) {
  const body = Object.assign({ action, session: S.session, payload: payload || {} }, extra || {});
  let res;
  try { res = await fetch(CFG.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) }); }
  catch (e) { throw new Error('אין חיבור לשרת. בדוק אינטרנט ונסה שוב.'); }
  let j;
  try { j = JSON.parse(await res.text()); } catch (e) { throw new Error('תשובה לא תקינה מהשרת'); }
  if (!j.ok) {
    if (j.code === 'AUTH' && S.session) sessionExpired();
    const err = new Error(j.error || 'שגיאה לא ידועה'); err.code = j.code; throw err;
  }
  return j.data;
}
function store(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
function load(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }

// ---------- כניסה ----------
let loginUsers = [];
async function showLogin(errMsg) {
  $('#app').hidden = true; $('#login').hidden = false;
  setLoginError(errMsg);
  // 🧪 מחובר לסביבת הבדיקה — הקודים שם שונים מהייצור. מראים את זה כבר במסך הכניסה
  let envNote = $('#login-env');
  if (!envNote) { envNote = document.createElement('p'); envNote.id = 'login-env'; envNote.className = 'small'; envNote.style.cssText = 'margin:8px 0 0;font-weight:700;color:#b45309'; $('#login-body').before(envNote); }
  envNote.hidden = !CFG.TEST;
  envNote.innerHTML = CFG.TEST ? '🧪 סביבת בדיקה (הקודים כאן שונים מהאמיתיים) — <a href="?test=0">מעבר לאפליקציה האמיתית</a>' : '';
  const box = $('#login-body');
  box.innerHTML = '<div class="spinner"></div>';
  try { loginUsers = await api('users_public'); }
  catch (e) { box.innerHTML = `<p class="login-error">${esc(e.message)}</p><button class="btn block secondary" onclick="showLogin()">נסה שוב</button>`; return; }
  const last = load('ec_last_user');
  if (last && loginUsers.some(u => u.id === last)) return showPinPad(loginUsers.find(u => u.id === last));
  showNamePicker();
}
function setLoginError(msg) { const e = $('#login-error'); e.hidden = !msg; e.textContent = msg || ''; }
function showNamePicker() {
  const box = $('#login-body');
  if (!loginUsers.length) { box.innerHTML = '<p class="muted">אין עדיין משתמשים.</p>'; return; }
  box.innerHTML = `<p class="muted small" style="margin:18px 0 10px">מי אתה?</p>
    <div class="name-list">${loginUsers.map(u => `<button class="name-btn" data-uid="${esc(u.id)}">${esc(u.name)}</button>`).join('')}</div>`;
  $$('[data-uid]', box).forEach(b => b.addEventListener('click', () => { setLoginError(''); showPinPad(loginUsers.find(u => u.id === b.dataset.uid)); }));
}
function showPinPad(u) {
  const box = $('#login-body');
  let pin = '';
  box.innerHTML = `<p style="margin:18px 0 4px;font-weight:700;font-size:18px">${esc(u.name)}</p>
    <button class="link-btn" id="not-me">לא אני</button>
    <div class="pin-dots">${'<span></span>'.repeat(4)}</div>
    <div class="pin-pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-d="${n}">${n}</button>`).join('')}<span></span><button data-d="0">0</button><button data-del aria-label="מחק">⌫</button></div>
    ${CFG.DEV_PINS && CFG.DEV_PINS[u.name] ? `<p class="small muted">מצב פיתוח — הקוד: ${CFG.DEV_PINS[u.name]}</p>` : ''}`;
  const dots = () => $$('.pin-dots span', box).forEach((s, i) => s.classList.toggle('on', i < pin.length));
  const submit = async () => {
    busy(true, 'נכנס…');
    try {
      const data = await api('login', null, { userId: u.id, pin });
      S.session = data.session; S.user = data.user;
      store('ec_session', S.session); store('ec_user', S.user); store('ec_last_user', u.id);
      startApp();
    } catch (e) {
      setLoginError(e.message); pin = ''; dots();
      $('.pin-dots', box).classList.add('shake'); setTimeout(() => $('.pin-dots', box) && $('.pin-dots', box).classList.remove('shake'), 400);
    } finally { busy(false); }
  };
  const press = d => { if (pin.length >= 4) return; pin += d; dots(); if (pin.length === 4) submit(); };
  $$('[data-d]', box).forEach(b => b.addEventListener('click', () => press(b.dataset.d)));
  $('[data-del]', box).addEventListener('click', () => { pin = pin.slice(0, -1); dots(); });
  $('#not-me', box).addEventListener('click', () => { store('ec_last_user', null); setLoginError(''); showNamePicker(); });
  document.onkeydown = e => { if ($('#login').hidden) return; if (/^\d$/.test(e.key)) press(e.key); if (e.key === 'Backspace') { pin = pin.slice(0, -1); dots(); } };
}
function sessionExpired() { S.session = null; store('ec_session', null); showLogin('פג תוקף הכניסה — הזן קוד שוב'); }
function logout() { S.session = null; S.user = null; store('ec_session', null); store('ec_user', null); store('ec_last_user', null); showLogin(); }

// ---------- ניווט ----------
const PAGES = {};
const NAV = [
  { path: 'home', title: 'בית', ico: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h5v-6h4v6h5V9.5"/>', perm: null },
  { path: 'new', title: 'פנייה', ico: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>', perm: 'sales' },
  { path: 'settings', title: 'הגדרות', ico: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>', perm: null }
];
function parseHash() {
  const h = location.hash.replace(/^#\/?/, '');
  const [p, q] = h.split('?');
  const parts = p.split('/').filter(Boolean);
  return { page: parts[0] || 'home', arg: parts[1] ? decodeURIComponent(parts[1]) : '', q: new URLSearchParams(q || '') };
}
let renderSeq = 0;
async function route() {
  if (!S.user) return;
  const r = parseHash();
  const page = PAGES[r.page];
  if (!page || !can(page.perm)) { location.hash = '#/home'; return; }
  const nav = NAV.find(n => n.path === r.page);
  $$('#nav a').forEach(a => a.classList.toggle('active', a.dataset.path === (page.navAs || r.page)));
  $('#back-btn').hidden = !!nav;
  setTitle(page.title || (nav && nav.title) || 'אקלקטיקה');
  const seq = ++renderSeq;
  const view = $('#view');
  view.innerHTML = '<div class="spinner"></div>';
  window.scrollTo(0, 0);
  try { await page.render(view, r, () => seq === renderSeq); }
  catch (e) {
    if (seq !== renderSeq || e.code === 'AUTH') return;
    view.innerHTML = `<div class="card"><p class="empty">⚠️ ${esc(e.message)}</p><button class="btn block secondary" onclick="route()">נסה שוב</button></div>`;
  }
}
function setTitle(t) {
  // בבית — הלוגו; בשאר הדפים — שם הדף
  $('#page-title').innerHTML = t === 'בית' || !t ? '<img src="assets/wordmark-white.png" alt="Eclectica">' : esc(t);
  document.title = (t && t !== 'בית' ? t + ' · ' : '') + 'אקלקטיקה';
}
function buildNav() {
  $('#nav').innerHTML = NAV.filter(n => can(n.perm)).map(n => `<a href="#/${n.path}" data-path="${n.path}"><span class="ico"><svg viewBox="0 0 24 24" aria-hidden="true">${n.ico}</svg></span>${esc(n.title)}</a>`).join('');
  $('#user-chip').textContent = S.user.name;
  $('#env-banner').hidden = S.user.env === 'production';
  $('#env-banner').textContent = '🧪 סביבת בדיקה — נתוני בדיקה בלבד';
}
function startApp() { document.onkeydown = null; $('#login').hidden = true; $('#app').hidden = false; buildNav(); route(); }

window.addEventListener('hashchange', route);
if ('serviceWorker' in navigator && !CFG.DEV_PINS) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
document.addEventListener('DOMContentLoaded', async () => {
  $('#back-btn').addEventListener('click', () => history.length > 1 ? history.back() : (location.hash = '#/home'));
  if (!CFG.API_URL || CFG.API_URL.startsWith('REPLACE_ME')) { $('#login').hidden = false; setLoginError('האפליקציה עוד לא מחוברת לשרת'); return; }
  S.session = load('ec_session'); S.user = load('ec_user');
  if (!S.session || !S.user || !S.user.perms) { showLogin(); return; }
  startApp();
  try { const u = await api('me'); const changed = JSON.stringify(u.perms) !== JSON.stringify(S.user.perms); S.user = u; store('ec_user', u); if (changed) startApp(); else buildNav(); } catch (e) {}
});
