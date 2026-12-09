// ===== רכיבי טופס משותפים: תאריך נוח ומוקפד, שעה ברבעי שעה, בחירה בכפתורים =====
// בלי תלות ב-app.js (משמש גם את lead.html). הערך האמיתי נשמר תמיד ב-input נסתר עם name —
// כך שאיסוף השדות הקיים ($$('[name]')) ממשיך לעבוד כמו שהוא.
(function () {
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = n => (n < 10 ? '0' : '') + n;
  const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
  const MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];

  // "14/3/27" · "14.03.2027" · "14-3-2027" · "140327" · "14032027" → "2027-03-14" (או '' אם לא תאריך אמיתי)
  function parseDate(s) {
    s = String(s || '').trim();
    if (!s) return '';
    let d, m, y;
    const parts = s.split(/[\/.\-\s]+/).filter(Boolean);
    if (parts.length === 3) { [d, m, y] = parts; }
    else if (/^\d{6}$|^\d{8}$/.test(s)) { d = s.slice(0, 2); m = s.slice(2, 4); y = s.slice(4); }
    else if (/^\d{4}-\d{2}-\d{2}$/.test(s)) { [y, m, d] = s.split('-'); }
    else return '';
    d = +d; m = +m; y = +y;
    if (y < 100) y += 2000;
    if (!(y >= 2000 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31)) return '';
    const dt = new Date(y, m - 1, d);
    if (dt.getMonth() !== m - 1) return '';   // 31/02 וכד'
    return `${y}-${pad(m)}-${pad(d)}`;
  }
  const isoToText = iso => (/^\d{4}-\d{2}-\d{2}$/.test(iso || '') ? iso.split('-').reverse().join('/') : '');
  const todayIso = () => { const t = new Date(); return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`; };

  function dateHint(iso) {
    if (!iso) return { text: '', bad: false };
    const [y, m, d] = iso.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    const t = new Date(); t.setHours(0, 0, 0, 0);
    const days = Math.round((dt - t) / 86400000);
    const rel = days === 0 ? 'היום' : days === 1 ? 'מחר' : days < 0 ? '' : days < 14 ? `בעוד ${days} ימים` : days < 60 ? `בעוד ${Math.round(days / 7)} שבועות` : `בעוד ${Math.round(days / 30.4)} חודשים`;
    const text = `יום ${DAYS[dt.getDay()]} · ${d} ב${MONTHS[m - 1]} ${y}${rel ? ' · ' + rel : ''}`;
    return days < 0 ? { text: '⚠️ התאריך כבר עבר — ' + text, bad: true } : { text, bad: false };
  }

  // ---------- תאריך: הקלדה חופשית + לוח שנה + שורת וידוא (יום בשבוע, כמה זמן נשאר) ----------
  function date(name, value, o) {
    o = o || {};
    const dis = o.disabled ? ' disabled' : '';
    return `<div class="fk-date" data-fk-date>
      <div class="fk-date-row">
        <input type="text" class="fk-date-text" inputmode="numeric" placeholder="יום/חודש/שנה" autocomplete="off" value="${esc(isoToText(value))}"${o.id ? ` id="${esc(o.id)}"` : ''}${dis}>
        <span class="fk-cal" title="בחירה מלוח שנה">📅<input type="date" class="fk-native" tabindex="-1" value="${esc(value || '')}"${dis}></span>
      </div>
      <input type="hidden" name="${esc(name)}" value="${esc(value || '')}"${o.required ? ' data-fk-required' : ''}${dis}>
      <div class="fk-hint"></div>
    </div>`;
  }

  // ---------- שעה: רבעי שעה, מ-07:00 ועד 06:45 למחרת (אירועי ערב קודם) ----------
  function time(name, value, o) {
    o = o || {};
    const opts = [];
    for (let i = 0; i < 96; i++) { const mins = (7 * 60 + i * 15) % 1440; opts.push(pad(Math.floor(mins / 60)) + ':' + pad(mins % 60)); }
    const v = String(value || '').trim();
    if (v && opts.indexOf(v) < 0) opts.unshift(v);   // ערך קיים שלא על רבע שעה — נשאר
    return `<select name="${esc(name)}" class="fk-time"${o.id ? ` id="${esc(o.id)}"` : ''}${o.disabled ? ' disabled' : ''}>
      <option value="">—</option>${opts.map(t => `<option${t === v ? ' selected' : ''}>${t}</option>`).join('')}</select>`;
  }

  // ---------- בחירה בכפתורים (אחד בלבד) + "אחר" עם טקסט חופשי ----------
  // options: [{ v, label }] · o.other: תווית לכפתור "אחר" (מציג שדה טקסט)
  // o.keep: הערך השמור כשלא נבחר כלום (למשל "ידני") — כדי ששמירה בלי לגעת בשדה לא תמחק אותו
  function choice(name, options, value, o) {
    o = o || {};
    const v = String(value || '');
    const known = options.some(x => x.v === v);
    const isOther = !!(o.other && v && !known);
    return `<div class="fk-choice" data-fk-choice${o.disabled ? ' data-disabled' : ''}>
      <div class="chips">${options.map(x => `<button type="button" class="chip${x.v === v ? ' on' : ''}" data-v="${esc(x.v)}"${o.disabled ? ' disabled' : ''}>${esc(x.label)}</button>`).join('')}
        ${o.other ? `<button type="button" class="chip${isOther ? ' on' : ''}" data-other${o.disabled ? ' disabled' : ''}>${esc(o.other)}</button>` : ''}</div>
      ${o.other ? `<input type="text" class="fk-other" placeholder="${esc(o.otherPlaceholder || 'פרט/י…')}" value="${esc(isOther ? v : '')}"${isOther ? '' : ' hidden'}${o.disabled ? ' disabled' : ''}>` : ''}
      <input type="hidden" name="${esc(name)}" value="${esc(o.keep != null ? o.keep : v)}"${o.disabled ? ' disabled' : ''}>
    </div>`;
  }

  function bind(root) {
    root = root || document;
    root.querySelectorAll('[data-fk-date]').forEach(w => {
      if (w.dataset.fkBound) return; w.dataset.fkBound = '1';
      const text = w.querySelector('.fk-date-text'), nat = w.querySelector('.fk-native'), hid = w.querySelector('input[type=hidden]'), hint = w.querySelector('.fk-hint');
      const show = () => {
        const raw = text.value.trim();
        const iso = parseDate(raw);
        hid.value = iso;
        if (nat.value !== iso) nat.value = iso;
        const h = raw && !iso ? { text: 'לא תאריך תקין — למשל 14/03/2027', bad: true } : dateHint(iso);
        hint.textContent = h.text;
        w.classList.toggle('bad', h.bad);
      };
      text.addEventListener('input', show);
      text.addEventListener('blur', () => { const iso = parseDate(text.value); if (iso) text.value = isoToText(iso); show(); });
      nat.addEventListener('change', () => { text.value = isoToText(nat.value); show(); });
      w.querySelector('.fk-cal').addEventListener('click', ev => {
        if (ev.target !== nat && nat.showPicker) { try { nat.showPicker(); } catch (e) { nat.focus(); } }
      });
      show();
    });
    root.querySelectorAll('[data-fk-choice]').forEach(w => {
      if (w.dataset.fkBound) return; w.dataset.fkBound = '1';
      const hid = w.querySelector('input[type=hidden]'), other = w.querySelector('.fk-other');
      w.querySelectorAll('.chip').forEach(b => b.addEventListener('click', () => {
        const wasOn = b.classList.contains('on');
        w.querySelectorAll('.chip').forEach(c => c.classList.remove('on'));
        if (wasOn) { hid.value = ''; if (other) other.hidden = true; return; }   // לחיצה שנייה — מבטלת
        b.classList.add('on');
        if (b.hasAttribute('data-other')) { other.hidden = false; other.focus(); hid.value = other.value.trim(); }
        else { hid.value = b.dataset.v; if (other) other.hidden = true; }
      }));
      if (other) other.addEventListener('input', () => { hid.value = other.value.trim(); });
    });
  }

  // שגיאה ראשונה בטופס (תאריך לא תקין / חובה חסר), או ''
  function check(root) {
    for (const w of root.querySelectorAll('[data-fk-date]')) {
      const text = w.querySelector('.fk-date-text'), hid = w.querySelector('input[type=hidden]');
      if (text.disabled) continue;
      if (text.value.trim() && !hid.value) { text.focus(); return 'התאריך לא תקין — כתבו למשל 14/03/2027'; }
      if (hid.hasAttribute('data-fk-required') && !hid.value) { text.focus(); return 'חסר תאריך'; }
    }
    return '';
  }

  window.FK = { date, time, choice, bind, check, parseDate, isoToText, todayIso };
})();
