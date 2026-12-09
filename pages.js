// ===== המסכים =====
function optionsHtml(list, cur, ph) {
  return (ph !== undefined ? `<option value="">${esc(ph)}</option>` : '') + list.map(o => `<option${o === cur ? ' selected' : ''}>${esc(o)}</option>`).join('');
}
function eventItem(e, extra) {
  return `<a class="item" href="#/event/${encodeURIComponent(e.id)}">${dateBox(e.date)}
    <div class="grow"><b>${esc(e.name)}</b>
      <div class="small muted">${[e.celebrating, e.location, e.stageTime ? 'עלייה ' + e.stageTime : '', e.ensemble].filter(Boolean).map(esc).join(' · ') || '&nbsp;'}</div>
      ${extra || ''}</div>${statusBadge(e.status)}</a>`;
}
function listCard(title, items, emptyText, extra) {
  return `<section class="card"><div class="card-head"><h2>${title}</h2>${items.length ? `<span class="badge">${items.length}</span>` : ''}</div>
    ${items.length ? `<div class="list">${items.map(e => eventItem(e, extra && extra(e))).join('')}</div>` : `<p class="empty">${emptyText}</p>`}</section>`;
}
function fold(title, body, open, extra) {
  return `<details class="card fold"${open ? ' open' : ''}><summary><h2>${title}</h2>${extra || ''}</summary>${body}</details>`;
}

// =====================================================
// בית
// =====================================================
PAGES.home = {
  async render(el, r, alive) {
    const d = await api('home');
    if (!alive()) return;
    let h = `<p class="muted" style="margin:0 0 12px">שלום ${esc(d.name)} 👋</p>`;
    if (d.newLeads) {
      h += `<div class="stats">
        <a class="stat" href="#/events?f=leads"><b>${d.newLeads.length}</b><span>פניות חדשות</span></a>
        <a class="stat" href="#/events?f=leads"><b>${d.followUps.length}</b><span>לחזור היום</span></a>
        <a class="stat" href="#/events?f=booked"><b>${d.upcoming.length}</b><span>אירועים ב-60 יום</span></a></div>`;
      h += listCard('🆕 פניות חדשות', d.newLeads, 'אין פניות חדשות', e => `<div class="small muted">📩 ${esc((e.created || '').slice(0, 16).replace(/^(\d{4})-(\d{2})-(\d{2})/, '$3/$2'))}${e.clientType ? ' · ' + esc(e.clientType) : ''}</div>`);
      h += listCard('📞 לחזור היום', d.followUps, 'אין פולואפים להיום ✨', e => e.nextFollowUp < todayIso() ? `<div class="small" style="color:var(--bad)">באיחור מ-${esc(shortDate(e.nextFollowUp))}</div>` : '');
    }
    if (d.unpaid && d.unpaid.length) h += listCard('💰 לגבייה — קרו ולא שולמו', d.unpaid, '', e => `<div class="small" style="color:var(--bad)">${e.total == null ? 'לא הוזן סכום' : 'יתרה ' + money(e.balance) + ' מתוך ' + money(e.total)}</div>`);
    if (d.noSongs && d.noSongs.length) h += listCard('🎵 אין עדיין רשימת שירים', d.noSongs, '');
    if (d.upcoming) h += listCard('🎷 אירועים קרובים', d.upcoming, 'אין אירועים סגורים בחודשיים הקרובים');
    if (!d.upcoming && !d.newLeads) h += '<section class="card"><p class="empty">אין לך עדיין מסכים נוספים — פנה למנהל.</p></section>';
    el.innerHTML = h;
  }
};

// =====================================================
// אירועים
// =====================================================
const FILTERS = [['active', 'פעילים'], ['leads', 'פניות'], ['booked', 'סגורים'], ['past', 'עברו'], ['dropped', 'נפלו']];
PAGES.events = {
  perm: 'events_all',
  async render(el, r, alive) {
    const f = r.q.get('f') || (can('sales') ? 'active' : 'booked');
    const list = await api('events_list', { filter: f });
    if (!alive()) return;
    const tabs = can('billing') ? FILTERS.concat([['unpaid', 'לגבייה']]) : FILTERS;
    el.innerHTML = `<div class="tabs">${tabs.map(([k, t]) => `<a href="#/events?f=${k}" class="${k === f ? 'on' : ''}">${t}</a>`).join('')}</div>
      <input id="ev-q" type="search" placeholder="🔍 חיפוש שם, מיקום, טלפון" style="margin-bottom:10px">
      <div class="list" id="ev-list"></div>`;
    const draw = q => {
      const items = list.filter(e => !q || [e.name, e.location, e.phone, e.celebrating].join(' ').includes(q));
      $('#ev-list', el).innerHTML = items.length ? items.map(e => eventItem(e)).join('') : '<p class="empty">אין אירועים</p>';
    };
    draw('');
    $('#ev-q', el).addEventListener('input', ev => draw(ev.target.value.trim()));
  }
};

// =====================================================
// אירוע
// =====================================================
PAGES.event = {
  title: 'אירוע', navAs: 'events',
  async render(el, r, alive) {
    const d = await api('event_get', { id: r.arg });
    if (!alive()) return;
    renderEvent(el, d);
  }
};

// אני ה… (הערך נשמר כמו קודם: "לקוח/ה" / "מפיק/ה")
const CLIENT_TYPE_OPTS = [{ v: 'לקוח/ה', label: '1. לקוח' }, { v: 'מפיק/ה', label: '2. מפיק' }];
const SOURCE_OPTS = ['פייסבוק', 'אינסטגרם', 'פה לאוזן'].map(v => ({ v, label: v }));
const TIME_SUB = { startTime: 'מתי מגיעים האורחים', stageTime: 'מתי אנחנו מתחילים לנגן' };
const FIELD_LABELS = { name: 'שם', phone: 'טלפון', email: 'מייל', clientType: 'לקוח/מפיק', date: 'תאריך', startTime: 'תחילת האירוע', stageTime: 'שעת עלייה רצויה',
  location: 'מיקום', celebrating: 'מה חוגגים', ensemble: 'הרכב', notes: 'הערות', owner: 'אחראי', price: 'מחיר (לפני מע"מ)', source: 'מקור' };

function renderEvent(el, d) {
  const e = d.event;
  setTitle(e.name);
  el.innerHTML = [detailsCard(d), billingCard(d), can('sales') ? followCard(d) : '', can('sales') ? ensemblesCard(d) : '', (d.quotes && can('quotes')) ? quotesCard(d) : '',
    clientCard(d), songsCard(d), chartsCard(d), historyFold(d)].join('');
  bindDetails(el, d);
  bindBilling(el, d);
  if (can('sales')) { bindFollow(el, d); bindEnsembles(el, d); }
  if (d.quotes && can('quotes')) bindQuotes(el, d);
  bindClient(el, d);
  bindSongs(el, d);
  bindCharts(el, d);
}
const rerender = (el, d) => renderEvent(el, d);

// =====================================================
// 💰 גבייה — סכום שנחתם, תשלומים, יתרה, הודעת תשלום ללקוח (כמו במלך הקסטות)
// =====================================================
const money = n => n == null ? '—' : '₪' + Number(n).toLocaleString('he-IL', { maximumFractionDigits: 2 });
function billingCard(d) {
  const b = d.billing;
  if (!b) return '';
  const pct = b.total ? Math.min(100, Math.round(100 * b.paid / b.total)) : 0;
  const state = b.total == null ? '<span class="badge warn">לא הוזן סכום</span>'
    : b.balance <= 0 ? '<span class="badge ok">שולם במלואו</span>'
    : `<span class="badge bad">יתרה ${money(b.balance)}</span>`;
  return `<section class="card" id="bill-card"><div class="card-head"><h2>💰 גבייה</h2>${state}</div>
    <dl class="kv">
      <dt>סכום שנחתם</dt><dd>${money(b.total)}${b.total != null ? ` <span class="small muted" style="font-weight:400">כולל מע"מ · ${money(b.beforeVat)} לפני</span>` : ''}</dd>
      <dt>שולם</dt><dd>${money(b.paid)}</dd>
      ${b.total != null ? `<dt>יתרה</dt><dd>${money(b.balance)}</dd>` : ''}
    </dl>
    ${b.total ? `<div class="bill-progress"><span style="width:${pct}%"></span></div>` : ''}
    ${b.totalNote ? `<p class="small muted" style="margin:4px 0 0">${esc(b.totalNote)}</p>` : ''}
    ${b.payments.length ? `<h3 class="small muted" style="margin:14px 0 4px">תשלומים</h3>${b.payments.map(p => `
      <div class="pay-row"><div class="grow"><b>${money(p.amount)}</b> <span class="small muted">${esc(shortDate(p.date) || p.date)}${p.method ? ' · ' + esc(p.method) : ''}</span>
        <div class="small muted">${esc(p.note ? p.note + ' · ' : '')}נרשם ע"י ${esc(p.by)}</div></div>
        <button class="btn sm ghost" data-bill-cancel="${esc(p.id)}" aria-label="ביטול התשלום">✕</button></div>`).join('')}` : ''}
    <div class="btn-row" style="margin-top:10px">
      <button class="btn sm" data-bill-open="pay">+ תשלום שהתקבל</button>
      <button class="btn ghost sm" data-bill-open="total">${b.total == null ? 'הזנת סכום שנחתם' : 'עדכון הסכום'}</button>
      ${b.total != null ? '<button class="btn ghost sm" data-bill-open="msg">📲 הודעת תשלום ללקוח</button>' : ''}
    </div>
    ${b.total != null ? `<form id="bill-msg" hidden>
      <label>ההודעה (אפשר לערוך לפני השליחה)</label>
      <textarea name="text" rows="10">${esc(paymentMessage(d))}</textarea>
      <div class="btn-row">${d.event.phone ? '<button class="btn wa" type="button" id="bill-msg-wa">📲 וואטסאפ</button>' : '<span class="small muted">אין טלפון באירוע</span>'}
        <button class="btn ghost" type="button" id="bill-msg-copy">📋 העתק</button><button class="btn ghost" type="button" data-bill-close>סגירה</button></div>
    </form>` : ''}
    <form id="bill-pay" hidden>
      <label>סכום</label><input name="amount" inputmode="decimal" dir="ltr" placeholder="${b.balance > 0 ? b.balance : ''}" required>
      <label>תאריך התשלום</label>${FK.date('date', todayIso())}
      <label>אמצעי <span class="small muted">(לא חובה)</span></label>${FK.choice('method', b.methods.map(v => ({ v, label: v })), '')}
      <label>הערה</label><input name="note" maxlength="300" placeholder="למשל: מקדמה">
      <div class="btn-row"><button class="btn" type="submit">רישום התשלום</button><button class="btn ghost" type="button" data-bill-close>ביטול</button></div>
    </form>
    <form id="bill-total" hidden>
      <label>סכום שנחתם — כולל מע"מ</label><input name="amount" inputmode="decimal" dir="ltr" value="${b.total ?? ''}" required>
      ${b.suggest && b.suggest.amount !== b.total ? `<button type="button" class="chip" id="bill-suggest" style="margin-top:6px">${money(b.suggest.amount)} · מ${esc(b.suggest.from)}</button>` : ''}
      <label>הערה</label><input name="note" maxlength="300" placeholder="למשל: כולל תוספת נסיעה">
      <div class="btn-row"><button class="btn" type="submit">שמירה</button><button class="btn ghost" type="button" data-bill-close>ביטול</button></div>
    </form>
  </section>`;
}

function paymentMessage(d) {
  const e = d.event, b = d.billing;
  const when = e.date ? ' ב-' + shortDate(e.date) : '';
  if (b.balance <= 0) return [`היי, מה נשמע?`, `רק רצינו לעדכן שהתקבל מלוא התשלום עבור האירוע${when} — ${money(b.total)} (כולל מע"מ).`, '', 'תודה רבה! 🎶', 'אקלקטיקה'].join('\n');
  const paid = b.payments.map(p => `• ${money(p.amount)}${p.date ? ' — ' + shortDate(p.date) : ''}${p.method ? ' (' + p.method + ')' : ''}`);
  return ['היי, מה נשמע?', `מצורף ריכוז תשלום עבור האירוע${when}:`, '',
    `סה"כ לתשלום (כולל מע"מ): ${money(b.total)}`, `שולם עד כה: ${money(b.paid)}`, ...paid, `*יתרה לתשלום: ${money(b.balance)}*`, '',
    '*פרטים להעברה:*', b.bank, '', 'תודה! לכל שאלה אנחנו כאן 🙏', 'אקלקטיקה'].join('\n');
}

function bindBilling(el, d) {
  const card = $('#bill-card', el);
  if (!card) return;
  const e = d.event;
  FK.bind(card);
  const redraw = b => { d.billing = b; card.outerHTML = billingCard(d); bindBilling(el, d); };
  const forms = { pay: $('#bill-pay', card), total: $('#bill-total', card), msg: $('#bill-msg', card) };
  $$('[data-bill-open]', card).forEach(btn => btn.addEventListener('click', () => {
    Object.keys(forms).forEach(k => { if (forms[k]) forms[k].hidden = k !== btn.dataset.billOpen; });
    const f = forms[btn.dataset.billOpen].querySelector('input, textarea'); if (f) f.focus();
  }));
  $$('[data-bill-close]', card).forEach(btn => btn.addEventListener('click', () => Object.values(forms).forEach(f => { if (f) f.hidden = true; })));
  if (forms.msg) {
    const text = () => forms.msg.elements.text.value;
    const wa = $('#bill-msg-wa', card);
    if (wa) wa.addEventListener('click', () => window.open(waLink(e.phone, text()), '_blank'));
    $('#bill-msg-copy', card).addEventListener('click', async () => toast(await copyText(text()) ? 'ההודעה הועתקה 📋' : 'לא הצלחתי להעתיק', 'ok'));
  }
  const sug = $('#bill-suggest', card);
  if (sug) sug.addEventListener('click', () => { forms.total.elements.amount.value = d.billing.suggest.amount; });
  const submit = (form, action, okMsg) => form.addEventListener('submit', async ev => {
    ev.preventDefault();
    const bad = FK.check(form);
    if (bad) return toast(bad, 'bad');
    const payload = Object.fromEntries(new FormData(form).entries());
    busy(true, 'שומר…');
    try {
      const r = await api(action, Object.assign({ id: e.id }, payload));
      if (r.statusChanged) { toast(`${okMsg} · האירוע עבר ל"${r.statusChanged}"`, 'ok'); rerender(el, await api('event_get', { id: e.id })); }
      else { redraw(r); toast(okMsg, 'ok'); }
    } catch (err) { toast(err.message, 'bad'); } finally { busy(false); }
  });
  submit(forms.pay, 'billing_add_payment', 'התשלום נרשם ✅');
  submit(forms.total, 'billing_set_total', 'הסכום נשמר ✅');
  $$('[data-bill-cancel]', card).forEach(btn => btn.addEventListener('click', async () => {
    const p = d.billing.payments.find(x => x.id === btn.dataset.billCancel);
    if (!confirm(`לבטל את התשלום של ${money(p.amount)}?`)) return;
    busy(true, 'מבטל…');
    try { redraw(await api('billing_cancel', { id: e.id, billId: p.id })); toast('התשלום בוטל', 'ok'); }
    catch (err) { toast(err.message, 'bad'); } finally { busy(false); }
  }));
}


function detailsCard(d) {
  const e = d.event, ed = f => d.canEdit.indexOf(f) >= 0;
  const row = (k, v) => v ? `<dt>${FIELD_LABELS[k] || k}</dt><dd>${v}</dd>` : '';
  const input = (k, type = 'text') => `<div><label>${FIELD_LABELS[k]}</label><input name="${k}" type="${type}" value="${esc(e[k] || '')}"${ed(k) ? '' : ' disabled'}></div>`;
  return `<section class="card">
    <div class="card-head"><h2>${esc(e.name)}</h2>${ed('status') ? `<select id="ev-status" style="width:auto;padding:6px 10px">${optionsHtml(d.statusOptions, e.status)}</select>` : statusBadge(e.status)}</div>
    <dl class="kv">
      ${row('date', esc(fmtDate(e.date)))}${row('startTime', esc(e.startTime))}${row('stageTime', esc(e.stageTime))}${row('location', esc(e.location))}
      ${row('celebrating', esc(e.celebrating))}${row('clientType', esc(e.clientType))}${row('ensemble', esc(e.ensemble))}
      ${row('price', e.price ? '₪' + Number(e.price).toLocaleString('he-IL') : '')}${row('owner', esc(e.owner))}${row('phone', e.phone ? `<a href="tel:${esc(e.phone)}" dir="ltr">${esc(e.phone)}</a>` : '')}
      ${row('email', esc(e.email))}${row('notes', esc(e.notes))}${row('source', esc(e.source))}
    </dl>
    <div class="btn-row">
      ${e.phone ? `<a class="btn wa sm" href="${waLink(e.phone)}" target="_blank">וואטסאפ</a><a class="btn ghost sm" href="tel:${esc(e.phone)}">📞 חייג</a>` : ''}
      ${d.canEdit.length ? '<button class="btn ghost sm" id="ev-edit-open">✏️ עריכה</button>' : ''}
    </div>
    ${d.canEdit.length ? `<form id="ev-form" hidden>
      ${input('name')}
      <div class="grid2">${input('phone', 'tel')}${input('email', 'email')}</div>
      <label>${FIELD_LABELS.date}</label>${FK.date('date', e.date, { disabled: !ed('date') })}
      <div class="grid2"><div><label>${FIELD_LABELS.startTime}</label>${FK.time('startTime', e.startTime, { disabled: !ed('startTime') })}<div class="fk-sub">${TIME_SUB.startTime}</div></div>
        <div><label>${FIELD_LABELS.stageTime}</label>${FK.time('stageTime', e.stageTime, { disabled: !ed('stageTime') })}<div class="fk-sub">${TIME_SUB.stageTime}</div></div></div>
      <label>אני ה…</label>${FK.choice('clientType', CLIENT_TYPE_OPTS, e.clientType, { disabled: !ed('clientType') })}
      ${input('location')}${input('celebrating')}${input('ensemble')}
      ${ed('source') ? `<label>${FIELD_LABELS.source} <span class="small muted">(לא חובה)</span></label>${FK.choice('source', SOURCE_OPTS, e.source === 'ידני' || e.source === 'טופס' ? '' : e.source, { other: 'אחר', otherPlaceholder: 'מאיפה הגיע/ה?', keep: e.source || '' })}` : ''}
      ${ed('price') ? input('price') : ''}${ed('owner') ? input('owner') : ''}
      <div><label>${FIELD_LABELS.notes}</label><textarea name="notes" rows="3"${ed('notes') ? '' : ' disabled'}>${esc(e.notes || '')}</textarea></div>
      <div class="btn-row"><button class="btn" type="submit">שמור</button><button class="btn ghost" type="button" id="ev-edit-cancel">ביטול</button></div>
    </form>` : ''}
  </section>`;
}

function bindDetails(el, d) {
  const e = d.event;
  const st = $('#ev-status', el);
  if (st) st.addEventListener('change', async () => {
    if (!confirm(`לשנות סטטוס ל"${st.value}"?`)) { st.value = e.status; return; }
    busy(true, 'שומר…');
    try { rerender(el, await api('event_update', { id: e.id, fields: { status: st.value } })); toast('הסטטוס עודכן ✅', 'ok'); }
    catch (err) { st.value = e.status; toast(err.message, 'bad'); } finally { busy(false); }
  });
  const form = $('#ev-form', el), open = $('#ev-edit-open', el);
  if (!form) return;
  FK.bind(form);
  open.addEventListener('click', () => { form.hidden = false; open.hidden = true; });
  $('#ev-edit-cancel', el).addEventListener('click', () => { form.hidden = true; open.hidden = false; });
  form.addEventListener('submit', async ev => {
    ev.preventDefault();
    const bad = FK.check(form);
    if (bad) return toast(bad, 'bad');
    const fields = {};
    $$('[name]', form).forEach(i => { if (!i.disabled && d.canEdit.indexOf(i.name) >= 0 && i.value !== (e[i.name] || '')) fields[i.name] = i.value; });
    if (!Object.keys(fields).length) { form.hidden = true; open.hidden = false; return; }
    busy(true, 'שומר…');
    try { rerender(el, await api('event_update', { id: e.id, fields })); toast('נשמר ✅', 'ok'); }
    catch (err) { toast(err.message, 'bad'); } finally { busy(false); }
  });
}

// ----- פולואפ -----
function followCard(d) {
  const e = d.event;
  const t = todayIso();
  const quick = [['מחר', addDaysIso(t, 1)], ['עוד 3 ימים', addDaysIso(t, 3)], ['עוד שבוע', addDaysIso(t, 7)], ['עוד חודש', addDaysIso(t, 30)]];
  return fold('📞 פולואפ', `
    ${e.nextFollowUp ? `<p class="small" style="margin-top:0">לחזור ב: <b>${esc(fmtDate(e.nextFollowUp))}</b>${e.nextFollowUp <= t ? ' ⏰' : ''}</p>` : ''}
    <textarea id="fu-text" rows="2" placeholder="מה היה בשיחה?"></textarea>
    <label>מתי לחזור?</label>
    <div class="chips" id="fu-quick">${quick.map(([l, v]) => `<button type="button" class="chip" data-v="${v}">${l}</button>`).join('')}</div>
    <input type="date" id="fu-next" value="${esc(e.nextFollowUp || '')}" style="margin-top:6px">
    <button class="btn block" id="fu-save" style="margin-top:8px">שמור פולואפ</button>
    ${e.followUp ? `<div class="note-box" style="margin-top:10px">${esc(e.followUp)}</div>` : ''}`, true);
}
function bindFollow(el, d) {
  $$('#fu-quick [data-v]', el).forEach(b => b.addEventListener('click', () => {
    $$('#fu-quick .chip', el).forEach(c => c.classList.toggle('on', c === b)); $('#fu-next', el).value = b.dataset.v;
  }));
  $('#fu-save', el).addEventListener('click', async () => {
    busy(true, 'שומר…');
    try { rerender(el, await api('followup_add', { id: d.event.id, text: $('#fu-text', el).value, next: $('#fu-next', el).value })); toast('נשמר ✅', 'ok'); }
    catch (err) { toast(err.message, 'bad'); } finally { busy(false); }
  });
}

// ----- שיתוף סרטונים + הודעה (טלפון בלבד: תפריט השיתוף של המכשיר) -----
// הסרטונים יושבים בתיקיית הדרייב של עידו (מעדכנים שם). כל סרטון יורד פעם אחת
// ונשמר בטלפון עד שהקובץ בדרייב משתנה. נטענים מראש כשמכינים את ההודעה —
// כי השיתוף חייב לקרות מיד אחרי הלחיצה.
const VIDEO_CACHE = 'ecl-videos';
async function loadVideos(onProgress) {
  const list = (await api('videos_list')).filter(v => !v.tooBig);
  const cache = window.caches ? await caches.open(VIDEO_CACHE) : null;
  const keyOf = v => `/__videos/${v.id}/${v.version}`;
  if (cache) { // ניקוי גרסאות ישנות/סרטונים שנמחקו
    const keep = new Set(list.map(v => new URL(keyOf(v), location.href).href));
    for (const req of await cache.keys()) if (!keep.has(req.url)) cache.delete(req);
  }
  let done = 0;
  return Promise.all(list.map(async v => {
    let blob = null;
    const hit = cache && await cache.match(keyOf(v));
    if (hit) blob = await hit.blob();
    else {
      const r = await api('video_get', { id: v.id });
      const bin = atob(r.data), bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      blob = new Blob([bytes], { type: r.mime });
      if (cache) await cache.put(keyOf(v), new Response(blob, { headers: { 'Content-Type': r.mime } })).catch(() => {});
    }
    if (onProgress) onProgress(++done, list.length);
    return new File([blob], v.name, { type: v.mime });
  }));
}
function bindVideoShare(el, getText, onShared) {
  const box = $('#ens-vid', el);
  if (!box || !navigator.canShare || !navigator.share) return; // מחשב/דפדפן בלי שיתוף קבצים — רק הכפתורים הרגילים
  box.innerHTML = '<p class="small muted">⏳ טוען סרטונים…</p>';
  loadVideos((n, of) => { box.innerHTML = `<p class="small muted">⏳ טוען סרטונים… ${n}/${of}</p>`; }).then(files => {
    if (!files.length || !navigator.canShare({ files })) { box.innerHTML = ''; return; }
    const mb = Math.round(files.reduce((s, f) => s + f.size, 0) / 1048576);
    box.innerHTML = `<button class="btn wa block" id="ens-share" style="margin-top:8px">🎬 שתף בוואטסאפ עם ${files.length} סרטונים (${mb}MB)</button>
      <p class="small muted" style="margin:6px 0 0">בוחרים את הצ'אט של הלקוח. ההודעה מועתקת גם ללוח — אם לא הופיעה, פשוט מדביקים.</p>`;
    $('#ens-share', el).addEventListener('click', async () => {
      const text = getText();
      copyText(text);
      try { await navigator.share({ files, text }); onShared(); }
      catch (err) { if (err && err.name !== 'AbortError') toast('השיתוף נכשל: ' + err.message, 'bad'); }
    });
  }).catch(err => { box.innerHTML = `<p class="small muted">🎬 הסרטונים לא נטענו: ${esc(err.message)}</p>`; });
}

// ----- הודעת הרכבים -----
function ensemblesCard(d) {
  return fold('🎻 פרטי הרכבים ומחירים', `<p class="small muted" style="margin-top:0">ההודעה הקבועה (עורכים בהגדרות). אפשר לשנות לפני השליחה.</p>
    <button class="btn secondary block" id="ens-load">הכן הודעה</button><div id="ens-box"></div>`, false);
}
function bindEnsembles(el, d) {
  const e = d.event;
  $('#ens-load', el).addEventListener('click', async () => {
    busy(true);
    let t, songs = '';
    try {
      t = await api('template_get', { id: 'ensembles' });
      if (/\{שירים\}/.test(t.text)) songs = (await api('songs_link', { id: e.id })).url;
    } catch (err) { return toast(err.message, 'bad'); } finally { busy(false); }
    $('#ens-box', el).innerHTML = `<textarea id="ens-text" rows="12" style="margin-top:8px">${esc(fillTemplate(t.text, e, '', songs))}</textarea>
      <div class="btn-row">${e.phone ? '<button class="btn wa" id="ens-wa">📲 שלח בוואטסאפ</button>' : ''}<button class="btn ghost" id="ens-copy">📋 העתק</button></div>
      <div id="ens-vid"></div>`;
    $('#ens-load', el).hidden = true;
    const logSent = how => api('followup_add', { id: e.id, text: 'נשלחו פרטי הרכבים (' + how + ')', next: e.nextFollowUp || addDaysIso(todayIso(), 3) }).catch(() => {});
    bindVideoShare(el, () => $('#ens-text', el).value, () => logSent('עם סרטונים').then(() => route()));
    if ($('#ens-wa', el)) $('#ens-wa', el).addEventListener('click', () => { window.open(waLink(e.phone, $('#ens-text', el).value), '_blank'); logSent('וואטסאפ').then(() => route()); });
    $('#ens-copy', el).addEventListener('click', async () => { toast(await copyText($('#ens-text', el).value) ? 'הועתק 📋' : 'לא הצלחתי להעתיק', 'ok'); logSent('הועתק'); });
  });
}

// ----- הצעות מחיר -----
function quotesCard(d) {
  const q = d.quotes;
  const anySigned = q.some(x => x.signed);
  return fold('📄 הצעות מחיר', `${q.length ? `<div class="list">${q.map(x => `
      <div class="item"><div class="grow">
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span class="q-num">${esc(x.number)}</span><b style="display:inline">₪${Number(x.total).toLocaleString('he-IL')}</b>
          ${x.signed ? `<span class="signed-box">✍️ נחתמה</span>` : x.sent ? '<span class="badge">נשלחה</span>' : ''}</div>
        <div class="small muted" style="margin-top:3px">${esc(x.items)}</div>
        <div class="small muted">${esc(x.created)} · ${esc(x.by)}</div>
        ${x.signed ? `<div class="small" style="margin-top:4px">נחתם ע"י <b style="display:inline">${esc(x.signed.name)}</b> · ${esc(x.signed.at)} · <a href="${esc(x.signed.url)}" target="_blank">PDF חתום</a></div>` : ''}
        <div class="btn-row" style="margin-top:8px"><a class="btn ghost sm" href="${esc(x.url)}" target="_blank">PDF</a>
          ${x.signUrl ? `<a class="btn ghost sm" href="${esc(x.signUrl)}" target="_blank">דף ללקוח</a>` : ''}
          ${!x.signed ? `<button class="btn sm wa" data-q-send="${esc(x.number)}">📲 שליחה</button>` : ''}</div></div></div>`).join('')}</div>` : '<p class="empty">אין הצעות עדיין</p>'}
    <div id="q-box"><button class="btn block" id="q-open" style="margin-top:10px">+ הצעת מחיר חדשה</button></div>`, q.length > 0, q.length ? `<span class="badge${anySigned ? ' ok' : ''}">${anySigned ? '✍️ ' : ''}${q.length}</span>` : '');
}
function bindQuotes(el, d) {
  const e = d.event;
  let msg = null;
  const sendQuote = async (number, url) => {
    if (msg === null) { try { msg = (await api('template_get', { id: 'quote' })).text; } catch (err) { msg = '{קישור}'; } }
    window.open(waLink(e.phone, fillTemplate(msg, e, url)), '_blank');
    api('quote_sent', { number: String(number) }).catch(() => {});
  };
  $$('[data-q-send]', el).forEach(b => b.addEventListener('click', () => { const x = d.quotes.find(q => q.number === b.dataset.qSend); sendQuote(x.number, x.signUrl || x.url); }));
  $('#q-open', el).addEventListener('click', async () => {
    busy(true);
    let o; try { o = await api('quote_options', { id: e.id }); } catch (err) { return toast(err.message, 'bad'); } finally { busy(false); }
    msg = o.message;
    const items = [{ qty: 1, desc: e.ensemble || '', price: '' }];
    const box = $('#q-box', el);
    box.innerHTML = `<form id="q-form" style="margin-top:10px">
      <p class="small muted" style="margin:0">הצעה מספר <b>${o.nextNumber}</b></p>
      <label>לכבוד</label><input name="to" value="${esc(o.defaults.to)}">
      <label>פריטים — לחיצה מוסיפה</label><div class="chips">${o.presets.map((p, i) => `<button type="button" class="chip" data-preset="${i}">${esc(p.desc)}${p.price ? ' · ₪' + p.price.toLocaleString('he-IL') : ''}</button>`).join('')}</div>
      <div class="q-item small muted" style="margin:10px 0 2px"><span>כמות</span><span>פירוט</span><span>מחיר ליח׳</span><span></span></div>
      <div id="q-items"></div>
      <button type="button" class="btn ghost sm" id="q-add">+ שורה</button>
      <div class="q-total" id="q-total"></div>
      <label>הערות (יופיע בהצעה)</label><textarea name="notes" rows="2" placeholder="למשל: 2 סטים, קבלת פנים וחופה"></textarea>
      <div class="btn-row"><button class="btn" type="submit">📄 הפק הצעה</button><button class="btn ghost" type="button" id="q-cancel">ביטול</button></div></form>`;
    const drawItems = () => {
      $('#q-items', box).innerHTML = items.map((it, i) => `<div class="q-item">
        <input data-i="${i}" data-k="qty" inputmode="numeric" value="${esc(it.qty)}"><input data-i="${i}" data-k="desc" value="${esc(it.desc)}" placeholder="תיאור">
        <input data-i="${i}" data-k="price" inputmode="decimal" dir="ltr" value="${esc(it.price)}" placeholder="₪"><button type="button" class="btn sm ghost" data-del="${i}">✕</button></div>`).join('');
      $$('#q-items input', box).forEach(inp => inp.addEventListener('input', () => { items[inp.dataset.i][inp.dataset.k] = inp.value; total(); }));
      $$('[data-del]', box).forEach(b => b.addEventListener('click', () => { items.splice(+b.dataset.del, 1); drawItems(); }));
      total();
    };
    const total = () => {
      const sub = items.reduce((s, it) => s + (Number(it.qty) || 0) * (Number(String(it.price).replace(/[^\d.]/g, '')) || 0), 0);
      const vat = Math.round(sub * o.vat * 100) / 100;
      $('#q-total', box).innerHTML = `<span>סה"כ ₪${sub.toLocaleString('he-IL')} · מע"מ ₪${vat.toLocaleString('he-IL')}</span><span>לתשלום <b>₪${(sub + vat).toLocaleString('he-IL')}</b></span>`;
    };
    $$('[data-preset]', box).forEach(b => b.addEventListener('click', () => {
      const p = o.presets[+b.dataset.preset];
      const empty = items.findIndex(it => !String(it.price).trim());
      const it = { qty: 1, desc: p.desc, price: p.price || '' };
      if (empty >= 0) items[empty] = it; else items.push(it);
      drawItems();
    }));
    $('#q-add', box).addEventListener('click', () => { items.push({ qty: 1, desc: '', price: '' }); drawItems(); });
    $('#q-cancel', box).addEventListener('click', () => route());
    drawItems();
    $('#q-form', box).addEventListener('submit', async ev => {
      ev.preventDefault();
      const f = ev.target;
      busy(true, 'מפיק הצעת מחיר…');
      try {
        const r = await api('quote_create', { id: e.id, to: f.to.value, notes: f.notes.value, items: items.filter(it => it.desc || it.price) });
        box.innerHTML = `<div class="card" style="background:var(--ok-soft);margin-top:10px"><b>✅ הצעה ${r.number} הופקה</b> — לתשלום ₪${r.total.toLocaleString('he-IL')}
          <div class="btn-row"><a class="btn ghost sm" href="${esc(r.url)}" target="_blank">PDF</a><a class="btn ghost sm" href="${esc(r.signUrl)}" target="_blank">דף ללקוח</a>${e.phone ? '<button class="btn wa sm" id="q-wa">📲 שלח ללקוח</button>' : ''}<button class="btn ghost sm" id="q-done">סגור</button></div></div>`;
        if ($('#q-wa', box)) $('#q-wa', box).addEventListener('click', () => sendQuote(r.number, r.signUrl || r.url));
        $('#q-done', box).addEventListener('click', () => route());
      } catch (err) { toast(err.message, 'bad'); } finally { busy(false); }
    });
  });
}

// ----- פרטים מהלקוח -----
function clientCard(d) {
  const c = d.client;
  if (!c) return '';
  const filled = c.fields.filter(f => f.value);
  return fold('📋 פרטי האירוע מהלקוח', `
    <p class="small muted" style="margin-top:0">${c.filled ? `מולאו ${c.filled}/${c.total} · עודכן ${esc(c.updated)}` : 'הלקוח עוד לא מילא'}</p>
    ${filled.length ? `<dl class="kv">${filled.map(f => `<dt>${esc(f.label)}</dt><dd>${esc(f.value)}</dd>`).join('')}</dl>` : ''}
    ${can('sales') && c.active ? `<div class="btn-row"><button class="btn secondary sm" id="cl-send">📲 ${c.url ? 'שלח שוב' : 'שלח'} קישור ללקוח</button><button class="btn ghost sm" id="cl-copy">📋 העתק קישור</button></div>` : ''}`,
    c.filled > 0, c.filled ? `<span class="badge ok">${c.filled}</span>` : '<span class="badge warn">ממתין</span>');
}
function bindClient(el, d) {
  if (!$('#cl-send', el)) return;
  const e = d.event;
  const get = async () => { busy(true); try { return await api('client_link', { id: e.id }); } finally { busy(false); } };
  $('#cl-send', el).addEventListener('click', async () => {
    try { const r = await get(); window.open(waLink(e.phone, fillTemplate(r.message, e, r.url, r.songsUrl)), '_blank'); } catch (err) { toast(err.message, 'bad'); }
  });
  $('#cl-copy', el).addEventListener('click', async () => {
    try { const r = await get(); toast(await copyText(r.url) ? 'הקישור הועתק 📋' : r.url, 'ok'); } catch (err) { toast(err.message, 'bad'); }
  });
}

// ----- שירים -----
function songsList(e) { try { const a = JSON.parse(e.songs || '[]'); return Array.isArray(a) ? a.map(String) : []; } catch (x) { return String(e.songs || '').split('\n').filter(Boolean); } }
function clientSongsList(e) { try { const a = JSON.parse(e.clientSongs || '[]'); return Array.isArray(a) ? a.map(String) : []; } catch (x) { return []; } }
function songsCard(d) {
  const e = d.event, songs = songsList(e), edit = d.canEdit.indexOf('songs') >= 0;
  const picked = clientSongsList(e), inList = new Set(songs), missing = picked.filter(s => !inList.has(s));
  const linkBtn = can('sales') && e.status !== 'נפל' ? '<div class="btn-row"><button class="btn ghost sm" id="sp-copy">🔗 העתק קישור לבחירת שירים</button></div>' : '';
  if (!songs.length && !edit && !picked.length && !linkBtn) return '';
  const clientPart = picked.length ? `<div style="margin-bottom:12px"><b class="small">🙋 הלקוח בחר (${picked.length})</b>
      <div class="chips" style="margin-top:6px">${picked.map(s => `<span class="chip${inList.has(s) ? ' on' : ''}">${esc(s)}</span>`).join('')}</div>
      ${edit && missing.length ? `<button class="btn secondary sm" id="sp-import" style="margin-top:8px">📥 הוסף לרשימה (${missing.length})</button>` : ''}</div>` : '';
  return fold('🎵 רשימת שירים', `${clientPart}${songs.length ? `<ol style="margin:0;padding-inline-start:22px">${songs.map(s => `<li>${esc(s)}</li>`).join('')}</ol>` : '<p class="empty">אין עדיין רשימה</p>'}
    ${edit ? `<details style="margin-top:8px"><summary class="small" style="cursor:pointer">✏️ עריכה</summary>
      <textarea id="songs-text" rows="10" placeholder="שיר בכל שורה, לפי הסדר">${esc(songs.join('\n'))}</textarea>
      <button class="btn block" id="songs-save" style="margin-top:8px">שמור רשימה</button></details>` : ''}${linkBtn}`, songs.length > 0 || picked.length > 0,
    (songs.length ? `<span class="badge teal">${songs.length}</span>` : '') + (missing.length ? ` <span class="badge warn">🙋 ${missing.length}</span>` : ''));
}
function bindSongs(el, d) {
  const save = async list => {
    busy(true, 'שומר…');
    try { rerender(el, await api('event_update', { id: d.event.id, fields: { songs: JSON.stringify(list) } })); toast('הרשימה נשמרה ✅', 'ok'); }
    catch (err) { toast(err.message, 'bad'); } finally { busy(false); }
  };
  const b = $('#songs-save', el);
  if (b) b.addEventListener('click', () => save($('#songs-text', el).value.split('\n').map(s => s.trim()).filter(Boolean)));
  const imp = $('#sp-import', el);
  if (imp) imp.addEventListener('click', () => {
    const cur = songsList(d.event), have = new Set(cur);
    save(cur.concat(clientSongsList(d.event).filter(s => !have.has(s))));
  });
  const cp = $('#sp-copy', el);
  if (cp) cp.addEventListener('click', async () => {
    busy(true);
    try { const r = await api('songs_link', { id: d.event.id }); toast(await copyText(r.url) ? 'הקישור הועתק 📋' : r.url, 'ok'); }
    catch (err) { toast(err.message, 'bad'); } finally { busy(false); }
  });
}


// ----- 🎼 צ'ארטים (במקום MusicApp) -----
// רשימת שירים + כלים → בדיקה (נמצא / לבחירה / חסר) → תיקייה לאירוע עם תיקייה לכל נגן, PDF מאוחד לכל נגן וליין-אפ
function chartsCard(d) {
  const c = d.charts;
  if (!c) return '';
  const e = d.event;
  const songs = songsList(e).length ? songsList(e) : clientSongsList(e);
  const folder = c.folder ? `<div class="btn-row" style="margin-bottom:10px"><a class="btn secondary sm" href="${esc(c.folder)}" target="_blank" rel="noopener">📁 התיקייה של האירוע</a>
    <span class="small muted">בנייה מחדש מחליפה אותה</span></div>` : '';
  return fold('🎼 צ\'ארטים', `${folder}<form id="ch-form">
      <label>תיקיית מקור</label>${FK.choice('source', c.sources.map(s => ({ v: s.id, label: s.name })), c.defaults.source)}
      <label>כלים <span class="small muted">(הראשון = הכלי המוביל, קובע גרסה כשיש כמה)</span></label>
      <div class="chips" id="ch-insts">${c.instruments.map(i => `<button type="button" class="chip${c.defaults.instruments.indexOf(i.id) >= 0 ? ' on' : ''}" data-inst="${i.id}">${esc(i.label)}</button>`).join('')}</div>
      <label>שירים לפי הסדר <span class="small muted">(שיר בכל שורה${songs.length ? ' — מרשימת השירים של האירוע' : ''})</span></label>
      <textarea name="songs" rows="8" placeholder="Misty&#10;Fly me to the moon&#10;…">${esc(songs.join('\n'))}</textarea>
      <div class="btn-row"><button class="btn" type="submit">🔍 בדיקת צ'ארטים</button>
        <label class="small muted" style="display:flex;gap:6px;align-items:center;margin:0"><input type="checkbox" name="refresh" style="width:auto"> רענון מהדרייב</label></div>
    </form><div id="ch-review"></div>`, !c.folder, c.folder ? '<span class="badge ok">📁 יש תיקייה</span>' : '');
}

function bindCharts(el, d) {
  const form = $('#ch-form', el);
  if (!form) return;
  FK.bind(form);
  const box = $('#ch-review', el);
  // סדר הלחיצה = סדר הכלים (הראשון מוביל)
  let order = d.charts.defaults.instruments.slice();
  $$('[data-inst]', form).forEach(b => b.addEventListener('click', () => {
    const id = b.dataset.inst, on = !b.classList.contains('on');
    b.classList.toggle('on', on);
    order = on ? order.concat(id) : order.filter(x => x !== id);
  }));
  const label = id => (d.charts.instruments.find(i => i.id === id) || {}).label || id;
  let R = null;          // תוצאת הבדיקה
  let pick = [];         // לכל שיר: { cand, ver, manual }

  const current = i => {
    const p = pick[i], s = R.songs[i];
    const cand = p.manual || (p.cand >= 0 ? s.candidates[p.cand] : null);
    return cand ? { cand, ver: cand.versions[Math.min(p.ver, cand.versions.length - 1)] } : null;
  };
  const cell = (f, inst) => !f ? `<span class="badge bad">${esc(label(inst))} ✕</span>`
    : f.kind === 'part' ? `<span class="badge ok">${esc(label(inst))}</span>`
    : `<span class="badge warn" title="${esc(f.name)}">${esc(label(inst))} · ${f.kind}</span>`;

  const draw = () => {
    let ready = 0, partial = 0, none = 0, files = 0;
    const rows = R.songs.map((s, i) => {
      const cur = current(i);
      const fl = cur ? R.instruments.map(inst => cur.ver.files[inst]) : [];
      const got = fl.filter(Boolean).length; files += got;
      if (!cur || !got) none++; else if (got < R.instruments.length || fl.some(f => f && f.kind !== 'part')) partial++; else ready++;
      const p = pick[i];
      const opts = s.candidates.map((c, k) => `<option value="${k}"${!p.manual && p.cand === k ? ' selected' : ''}>${esc(c.title)}${c.score < 1 ? ' (' + Math.round(c.score * 100) + '%)' : ''}</option>`).join('');
      const doubt = !p.manual && p.cand < 0 && s.candidates.length;
      return `<div class="ch-row${!cur ? ' miss' : ''}" data-i="${i}">
        <div class="ch-head"><b>${i + 1}.</b> <span class="grow">${esc(s.query)}</span>${doubt ? '<span class="badge warn">לאשר?</span>' : ''}</div>
        <div class="ch-ctl">
          <select data-cand>${p.manual ? `<option value="m" selected>${esc(p.manual.title)}</option>` : ''}${opts}
            <option value="-1"${!p.manual && p.cand < 0 ? ' selected' : ''}>${s.candidates.length ? '— בלי צ\'ארט —' : '— לא נמצא —'}</option><option value="pick">🔎 בחירה מהרשימה…</option></select>
          ${cur && cur.cand.versions.length > 1 ? `<select data-ver>${cur.cand.versions.map((v, k) => `<option value="${k}"${v === cur.ver ? ' selected' : ''}>${esc(v.label)}</option>`).join('')}</select>` : ''}
        </div>
        ${cur ? `<div class="chips" style="margin-top:6px">${R.instruments.map(inst => cell(cur.ver.files[inst], inst)).join('')}</div>` : ''}
        <div class="ch-manual" hidden><input list="ch-titles" placeholder="הקלד שם שיר…"><button type="button" class="btn sm" data-manual>בחר</button></div>
      </div>`;
    }).join('');
    box.innerHTML = `<div class="ch-sum"><span class="badge ok">✅ ${ready} מלאים</span> <span class="badge warn">⚠️ ${partial} חלקיים</span> <span class="badge bad">✕ ${none} בלי צ'ארט</span>
        <span class="small muted">${R.files} קבצים בתיקייה</span></div>
      <p class="small muted" style="margin:6px 0">ירוק = תפקיד לכלי · כתום = צ'ארט כללי בסולם (C / Bb) · אדום = חסר</p>
      <datalist id="ch-titles">${R.titles.map(t => `<option value="${esc(t)}">`).join('')}</datalist>
      ${rows}
      <div class="btn-row" style="margin-top:12px"><button class="btn" id="ch-build"${files ? '' : ' disabled'}>🛠️ יצירת תיקייה (${files} קבצים)</button></div>
      <div id="ch-progress"></div>`;
    $$('.ch-row', box).forEach(row => {
      const i = +row.dataset.i, p = pick[i];
      $('[data-cand]', row).addEventListener('change', ev => {
        const v = ev.target.value;
        if (v === 'pick') { $('.ch-manual', row).hidden = false; $('.ch-manual input', row).focus(); ev.target.value = p.manual ? 'm' : String(p.cand); return; }
        if (v === 'm') return;
        p.manual = null; p.cand = +v; p.ver = 0; draw();
      });
      const vs = $('[data-ver]', row);
      if (vs) vs.addEventListener('change', ev => { p.ver = +ev.target.value; draw(); });
      $('[data-manual]', row).addEventListener('click', async () => {
        const title = $('.ch-manual input', row).value.trim();
        if (!title) return;
        busy(true, 'מחפש…');
        try { p.manual = await api('charts_song', { source: R.source, title, instruments: R.instruments }); p.ver = 0; draw(); }
        catch (err) { toast(err.message, 'bad'); } finally { busy(false); }
      });
    });
    $('#ch-build', box).addEventListener('click', build);
  };

  form.addEventListener('submit', async ev => {
    ev.preventDefault();
    if (!order.length) return toast('בחר לפחות כלי אחד', 'bad');
    const songs = form.elements.songs.value.split('\n').map(s => s.trim()).filter(Boolean);
    if (!songs.length) return toast('אין שירים ברשימה', 'bad');
    busy(true, 'בודק בתיקייה…');
    try {
      R = await api('charts_review', { id: d.event.id, source: form.elements.source.value, instruments: order, songs, refresh: form.elements.refresh.checked });
      pick = R.songs.map(s => ({ cand: s.pick, ver: 0, manual: null }));
      draw();
      box.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) { toast(err.message, 'bad'); } finally { busy(false); }
  });

  async function build() {
    if (d.charts.folder && !confirm('לאירוע כבר יש תיקיית צ\'ארטים — היא תעבור לפח ותיבנה חדשה. להמשיך?')) return;
    const picks = R.songs.map((s, i) => {
      const cur = current(i), out = {};
      if (cur) R.instruments.forEach(inst => { const f = cur.ver.files[inst]; if (f) out[inst] = f.id; });
      return out;
    });
    const prog = $('#ch-progress', box);
    const show = (t, pct) => { prog.innerHTML = `<div class="bill-progress"><span style="width:${pct}%"></span></div><p class="small muted">${esc(t)}</p>`; };
    $('#ch-build', box).disabled = true;
    try {
      show('יוצר תיקיות…', 2);
      const st = await api('charts_build', { id: d.event.id, step: 'start', source: R.source, instruments: R.instruments, songs: R.songs.map(s => s.query), picks });
      const steps = st.total + 1 + st.instruments.length;
      let next = 0;
      while (next < st.total) {
        next = (await api('charts_build', { id: d.event.id, step: 'copy', from: next })).next;
        show(`מעתיק צ'ארטים… ${next}/${st.total}`, Math.round(100 * next / steps));
      }
      show('יוצר ליין-אפ…', Math.round(100 * (st.total + 0.5) / steps));
      const lineup = await api('charts_build', { id: d.event.id, step: 'lineup' });
      const merged = [];
      for (let k = 0; k < st.instruments.length; k++) {
        show(`מאחד PDF ל${label(st.instruments[k])}…`, Math.round(100 * (st.total + 1 + k) / steps));
        try { merged.push(await api('charts_build', { id: d.event.id, step: 'merge', inst: st.instruments[k] })); }
        catch (err) { merged.push({ inst: st.instruments[k], error: err.message }); }
      }
      await api('charts_build', { id: d.event.id, step: 'finish' });
      d.charts.folder = d.event.chartsFolder = st.folder;
      prog.innerHTML = `<div class="ch-done"><b>✅ התיקייה מוכנה</b>${st.missing ? ` <span class="small muted">(${st.missing} חסרים)</span>` : ''}
        <div class="btn-row" style="margin-top:8px"><a class="btn sm" href="${esc(st.folder)}" target="_blank" rel="noopener">📁 התיקייה</a>
          <a class="btn ghost sm" href="${esc(lineup.url)}" target="_blank" rel="noopener">📋 ליין-אפ</a></div>
        <div class="small" style="margin-top:8px"><b>PDF מאוחד לכל נגן:</b></div>
        ${merged.map(m => m.url ? `<div><a href="${esc(m.url)}" target="_blank" rel="noopener">📄 ${esc(label(m.inst))}</a> <span class="small muted">${m.count} שירים</span></div>`
          : `<div class="small" style="color:var(--bad)">${esc(label(m.inst))}: ${esc(m.error || 'אין קבצים')}</div>`).join('')}</div>`;
      toast('הצ\'ארטים מוכנים 🎼', 'ok');
    } catch (err) { prog.innerHTML = `<p class="small" style="color:var(--bad)">${esc(err.message)}</p>`; toast(err.message, 'bad'); $('#ch-build', box).disabled = false; }
  }
}

function historyFold(d) {
  if (!d.history) return '';
  return fold('🕘 יומן שינויים', d.history.length ? d.history.map(h => `<div class="hist"><div class="small muted">${esc(h.ts)} · ${esc(h.by)}</div><div><b>${esc(h.action)}</b>${h.details ? ' — ' + esc(h.details) : ''}</div></div>`).join('') : '<p class="empty">אין שינויים</p>', false, `<span class="badge">${d.history.length}</span>`);
}

// =====================================================
// פנייה חדשה (ידנית — טלפון, וואטסאפ)
// =====================================================
PAGES.new = {
  perm: 'sales', title: 'פנייה חדשה',
  async render(el) {
    el.innerHTML = `<section class="card"><form id="new-form">
      <label class="req">שם</label><input name="name" required>
      <label>טלפון</label><input name="phone" type="tel" dir="ltr">
      <label>תאריך האירוע</label>${FK.date('date', '')}
      <div class="grid2"><div><label>תחילת האירוע</label>${FK.time('startTime', '')}<div class="fk-sub">${TIME_SUB.startTime}</div></div>
        <div><label>שעת עלייה</label>${FK.time('stageTime', '')}<div class="fk-sub">${TIME_SUB.stageTime}</div></div></div>
      <label>מיקום</label><input name="location"><label>מה חוגגים</label><input name="celebrating">
      <label>אני ה…</label>${FK.choice('clientType', CLIENT_TYPE_OPTS, '')}
      <label>מקור <span class="small muted">(לא חובה)</span></label>${FK.choice('source', SOURCE_OPTS, '', { other: 'אחר', otherPlaceholder: 'מאיפה הגיע/ה?' })}
      <label>הערות</label><textarea name="notes" rows="2"></textarea>
      <button class="btn block" type="submit" style="margin-top:12px">פתח פנייה</button></form></section>
      <section class="card"><h2>🔗 קישור לטופס הפנייה</h2><p class="small muted" style="margin-top:0">לאתר, לאינסטגרם או לשליחה ללקוח — הפנייה תגיע לכאן לבד.</p>
        <div class="btn-row"><button class="btn ghost sm" id="lead-copy">📋 העתק קישור</button><a class="btn ghost sm" href="lead.html${CFG.TEST ? '?test=1' : ''}" target="_blank">פתח</a></div></section>`;
    $('#lead-copy', el).addEventListener('click', async () => toast(await copyText(new URL('lead.html' + (CFG.TEST ? '?test=1' : ''), location.href).href) ? 'הועתק 📋' : 'לא הצלחתי להעתיק', 'ok'));
    FK.bind($('#new-form', el));
    $('#new-form', el).addEventListener('submit', async ev => {
      ev.preventDefault();
      const bad = FK.check(ev.target);
      if (bad) return toast(bad, 'bad');
      const fields = {};
      $$('[name]', ev.target).forEach(i => { if (i.value.trim()) fields[i.name] = i.value.trim(); });
      busy(true, 'פותח…');
      try { const r = await api('event_create', { fields }); location.hash = '#/event/' + encodeURIComponent(r.id); toast('נפתחה פנייה ✅', 'ok'); }
      catch (err) { toast(err.message, 'bad'); } finally { busy(false); }
    });
  }
};

// =====================================================
// הגדרות
// =====================================================
const TEMPLATE_NAMES = { ensembles: '🎻 הודעת הרכבים ומחירים', quote: '📄 הודעה עם הצעת מחיר', client: '📋 הודעה עם קישור לפרטי האירוע' };
PAGES.settings = {
  async render(el, r, alive) {
    let h = `<section class="card"><h2>${esc(S.user.name)}</h2>
      <form id="pin-form"><div class="grid2"><div><label>קוד נוכחי</label><input name="current" inputmode="numeric" maxlength="4" type="password"></div>
      <div><label>קוד חדש</label><input name="pin" inputmode="numeric" maxlength="4" type="password"></div></div>
      <div class="btn-row"><button class="btn sm" type="submit">החלף קוד</button><button class="btn ghost sm" type="button" id="logout">יציאה</button></div></form></section>`;
    if (can('sales')) {
      h += `<section class="card"><h2>💬 הודעות קבועות</h2><p class="small muted" style="margin-top:0">משתנים: {שם} {שם_פרטי} {תאריך} {מיקום} {קישור}</p>
        ${Object.keys(TEMPLATE_NAMES).map(id => `<label>${TEMPLATE_NAMES[id]}</label><textarea data-tpl="${id}" rows="${id === 'ensembles' ? 12 : 5}"></textarea>
          <button class="btn sm" data-tpl-save="${id}" style="margin-top:6px">שמור</button>`).join('')}</section>`;
    }
    if (can('admin')) h += '<section class="card" id="users-card"><h2>👥 משתמשים</h2><div class="spinner"></div></section>';
    el.innerHTML = h;
    $('#logout', el).addEventListener('click', logout);
    $('#pin-form', el).addEventListener('submit', async ev => {
      ev.preventDefault();
      busy(true);
      try { const res = await api('change_pin', { current: ev.target.current.value, pin: ev.target.pin.value }); S.session = res.session; store('ec_session', S.session); ev.target.reset(); toast('הקוד הוחלף ✅', 'ok'); }
      catch (err) { toast(err.message, 'bad'); } finally { busy(false); }
    });
    if (can('sales')) {
      for (const id of Object.keys(TEMPLATE_NAMES)) {
        api('template_get', { id }).then(t => { const ta = $(`[data-tpl="${id}"]`, el); if (ta) ta.value = t.text; }).catch(() => {});
      }
      $$('[data-tpl-save]', el).forEach(b => b.addEventListener('click', async () => {
        busy(true);
        try { await api('template_set', { id: b.dataset.tplSave, text: $(`[data-tpl="${b.dataset.tplSave}"]`, el).value }); toast('נשמר ✅', 'ok'); }
        catch (err) { toast(err.message, 'bad'); } finally { busy(false); }
      }));
    }
    if (can('admin')) drawUsers($('#users-card', el), await api('users_list'));
  }
};

function drawUsers(card, users) {
  const cat = S.user.catalog || [], presets = S.user.presets || {};
  card.innerHTML = `<h2>👥 משתמשים</h2><div class="list">${users.map(u => `
    <div class="item"><div class="grow"><b>${esc(u.name)}${u.active ? '' : ' (מושבת)'}</b><div class="small muted">${u.perms.map(p => (cat.find(c => c.id === p) || {}).label || p).map(esc).join(' · ') || 'בלי הרשאות'}</div></div>
      <button class="btn ghost sm" data-u="${esc(u.id)}">עריכה</button></div>`).join('')}</div>
    <button class="btn secondary block" data-u="" style="margin-top:10px">+ משתמש חדש</button><div id="u-form"></div>`;
  $$('[data-u]', card).forEach(b => b.addEventListener('click', () => {
    const u = users.find(x => x.id === b.dataset.u) || { id: '', name: '', phone: '', active: true, perms: [] };
    const box = $('#u-form', card);
    box.innerHTML = `<form class="card" style="margin-top:10px"><label>שם</label><input name="name" value="${esc(u.name)}" required>
      <div class="grid2"><div><label>טלפון</label><input name="phone" value="${esc(u.phone)}" dir="ltr"></div><div><label>${u.id ? 'קוד חדש (לא חובה)' : 'קוד כניסה'}</label><input name="pin" inputmode="numeric" maxlength="4"></div></div>
      <label>תבנית מהירה</label><div class="chips">${Object.keys(presets).map(k => `<button type="button" class="chip" data-preset="${esc(k)}">${esc(k)}</button>`).join('')}</div>
      ${cat.map(c => `<label style="display:flex;gap:8px;align-items:center;color:var(--ink);font-weight:500"><input type="checkbox" name="perm" value="${c.id}" style="width:auto"${u.perms.indexOf(c.id) >= 0 ? ' checked' : ''}> ${esc(c.label)}</label>`).join('')}
      <label style="display:flex;gap:8px;align-items:center;color:var(--ink)"><input type="checkbox" name="active" style="width:auto"${u.active ? ' checked' : ''}> פעיל</label>
      <div class="btn-row"><button class="btn" type="submit">שמור</button><button class="btn ghost" type="button" data-close>ביטול</button></div></form>`;
    const f = $('form', box);
    $$('[data-preset]', f).forEach(p => p.addEventListener('click', () => { const set = presets[p.dataset.preset]; $$('[name=perm]', f).forEach(c => { c.checked = set.indexOf(c.value) >= 0; }); }));
    $('[data-close]', f).addEventListener('click', () => { box.innerHTML = ''; });
    f.addEventListener('submit', async ev => {
      ev.preventDefault();
      busy(true);
      try {
        const list = await api('user_save', { id: u.id, name: f.name.value, phone: f.phone.value, pin: f.pin.value, active: f.active.checked, perms: $$('[name=perm]:checked', f).map(c => c.value) });
        drawUsers(card, list); toast('נשמר ✅', 'ok');
      } catch (err) { toast(err.message, 'bad'); } finally { busy(false); }
    });
  }));
}
