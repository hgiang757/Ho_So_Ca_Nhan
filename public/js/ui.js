// Các tiện ích giao diện dùng chung
import { api } from './api.js';

// ---------- Tạo HTML an toàn (tự động escape) ----------
class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
export const raw = (s) => new Raw(String(s ?? ''));
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const val = (v) => (v == null || v === false ? '' : v instanceof Raw ? v.s : Array.isArray(v) ? v.map(val).join('') : esc(v));
export function html(strings, ...values) {
  let out = '';
  strings.forEach((s, i) => { out += s + (i < values.length ? val(values[i]) : ''); });
  return new Raw(out);
}
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

// ---------- Biểu tượng SVG ----------
const P = {
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M3 13h18"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  calendar: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/><path d="m9 15 2 2 4-4"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8z"/>',
  login: '<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><path d="m10 17 5-5-5-5"/><path d="M15 12H3"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  trash: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  left: '<path d="m15 18-6-6 6-6"/>',
  right: '<path d="m9 18 6-6-6-6"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
  map: '<path d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/>',
  cake: '<path d="M20 21V12a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v9"/><path d="M4 16s1.5-2 4-2 2.5 2 4 2 2.5-2 4-2 4 2 4 2"/><path d="M2 21h20M7 7V5M12 7V4M17 7V5"/>',
  mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 6-10 7L2 6"/>',
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20z"/>',
  flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.4-.5-2-1-3-1.1-2.1-.2-4 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.2.4-2.3 1-3.3.3 1.5 1.4 2.8 2.5 2.8z"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  palette: '<circle cx="13.5" cy="6.5" r="1"/><circle cx="17.5" cy="10.5" r="1"/><circle cx="8.5" cy="7.5" r="1"/><circle cx="6.5" cy="12.5" r="1"/><path d="M12 2a10 10 0 0 0 0 20 2 2 0 0 0 2-2 2 2 0 0 1 2-2h2a4 4 0 0 0 4-4c0-5.5-4.5-10-10-10z"/>',
  home2: '<path d="M3 21h18M5 21V8l7-5 7 5v13"/><path d="M9 21v-6h6v6"/>',
  sparkles: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9z"/>',
  music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  play: '<polygon points="6 4 20 12 6 20 6 4" fill="currentColor" stroke="none"/>',
  pause: '<rect x="6" y="4" width="4" height="16" rx="1" fill="currentColor" stroke="none"/><rect x="14" y="4" width="4" height="16" rx="1" fill="currentColor" stroke="none"/>',
  prev: '<polygon points="19 20 9 12 19 4 19 20"/><line x1="5" y1="19" x2="5" y2="5"/>',
  next: '<polygon points="5 4 15 12 5 20 5 4"/><line x1="19" y1="5" x2="19" y2="19"/>',
  heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z"/>',
  volume: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a10 10 0 0 1 0 14"/>',
  repeat: '<polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>',
  shuffle: '<polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/>',
};
export const icon = (name, size = 20) => raw(`<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ''}</svg>`);

// ---------- Thông báo nhỏ ----------
export function toast(msg, type = 'ok') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  $('#toasts').append(el);
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 300); }, 3000);
}

// ---------- Hộp thoại ----------
export function modal({ title, body, footer = '', wide = false, onClose } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'modal-wrap';
  wrap.innerHTML = String(html`
    <div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${title}">
      <div class="modal-head"><h3>${title}</h3><button class="btn ghost icon-only" data-close aria-label="Đóng">${icon('x')}</button></div>
      <div class="modal-body">${body}</div>
      ${footer ? html`<div class="modal-foot">${footer}</div>` : ''}
    </div>`);
  document.body.append(wrap);
  document.body.classList.add('no-scroll');
  requestAnimationFrame(() => wrap.classList.add('show'));
  const close = () => {
    wrap.classList.remove('show');
    document.removeEventListener('keydown', onKey);
    setTimeout(() => { wrap.remove(); if (!$('.modal-wrap')) document.body.classList.remove('no-scroll'); }, 200);
    onClose?.();
  };
  const onKey = (e) => { if (e.key === 'Escape' && wrap === $$('.modal-wrap').at(-1)) close(); };
  document.addEventListener('keydown', onKey);
  wrap.addEventListener('mousedown', (e) => { if (e.target === wrap) close(); });
  $$('[data-close]', wrap).forEach((b) => b.addEventListener('click', close));
  setTimeout(() => $('input:not([type=hidden]):not([type=file]), textarea, select', wrap)?.focus(), 50);
  return { el: wrap, close };
}

export function confirmDialog(message, { okText = 'Xóa', danger = true } = {}) {
  return new Promise((resolve) => {
    let ok = false;
    const m = modal({
      title: 'Xác nhận',
      body: html`<p>${message}</p>`,
      footer: html`<button class="btn ghost" data-close>Hủy</button><button class="btn ${danger ? 'danger' : 'primary'}" data-ok>${okText}</button>`,
      onClose: () => resolve(ok),
    });
    $('[data-ok]', m.el).addEventListener('click', () => { ok = true; m.close(); });
  });
}

// ---------- Biểu mẫu tự động ----------
// fields: [{ name, label, type, options, placeholder, required, full, min, max, step, hint, aspect }]
function fieldHtml(f, v) {
  const id = `f-${f.name}`;
  const common = html`id="${id}" name="${f.name}" ${f.required ? raw('required') : ''} placeholder="${f.placeholder || ''}"`;
  let input;
  switch (f.type) {
    case 'textarea':
      input = html`<textarea ${common} rows="${f.rows || 4}">${v ?? ''}</textarea>`; break;
    case 'select':
      input = html`<select ${common}>${f.options.map((o) => {
        const [ov, ol] = Array.isArray(o) ? o : [o, o];
        return html`<option value="${ov}" ${String(ov) === String(v ?? '') ? raw('selected') : ''}>${ol}</option>`;
      })}</select>`; break;
    case 'range':
      input = html`<div class="range-row"><input type="range" ${common} min="${f.min ?? 0}" max="${f.max ?? 100}" step="${f.step ?? 1}" value="${v ?? f.min ?? 0}" oninput="this.nextElementSibling.textContent=this.value${f.suffix ? `+'${f.suffix}'` : ''}" /><output>${v ?? f.min ?? 0}${f.suffix || ''}</output></div>`; break;
    case 'checkbox':
      input = html`<label class="switch"><input type="checkbox" id="${id}" name="${f.name}" ${v ? raw('checked') : ''} /><span></span>${f.text || ''}</label>`; break;
    case 'color':
      input = html`<div class="color-row"><input type="color" ${common} value="${v || '#6366f1'}" />${(f.swatches || []).map((c) => html`<button type="button" class="swatch" style="--c:${c}" data-swatch="${c}" aria-label="${c}"></button>`)}</div>`; break;
    case 'image':
      input = html`<div class="image-field ${f.round ? 'round' : ''}" data-image-field="${f.name}">
        <input type="hidden" name="${f.name}" value="${v || ''}" />
        <div class="image-preview" style="${v ? `background-image:url('${esc(v)}')` : ''}">${v ? '' : icon('image', 28)}</div>
        <div class="image-actions">
          <label class="btn sm">${icon('upload', 16)} Chọn ảnh<input type="file" accept="image/*" hidden /></label>
          <button type="button" class="btn sm ghost" data-clear-image>Xóa ảnh</button>
        </div></div>`; break;
    default:
      input = html`<input type="${f.type || 'text'}" ${common} value="${v ?? ''}" ${f.min != null ? raw(`min="${f.min}"`) : ''} ${f.max != null ? raw(`max="${f.max}"`) : ''} ${f.list ? raw(`list="${id}-list"`) : ''} />
        ${f.list ? html`<datalist id="${id}-list">${f.list.map((o) => html`<option value="${o}"></option>`)}</datalist>` : ''}`;
  }
  return html`<div class="field ${f.full || ['textarea', 'image'].includes(f.type) ? 'full' : ''}">
    ${f.type === 'checkbox' ? '' : html`<label for="${id}">${f.label}${f.required ? ' *' : ''}</label>`}
    ${input}
    ${f.hint ? html`<small class="hint">${f.hint}</small>` : ''}
  </div>`;
}

export function bindImageFields(root, opts = {}) {
  $$('[data-image-field]', root).forEach((box) => {
    const hidden = $('input[type=hidden]', box);
    const prev = $('.image-preview', box);
    const setVal = (url) => {
      hidden.value = url;
      prev.style.backgroundImage = url ? `url('${url}')` : '';
      prev.innerHTML = url ? '' : String(icon('image', 28));
    };
    $('input[type=file]', box).addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      box.classList.add('loading');
      try { setVal(await api.upload(await compressImage(file, opts.maxSize || 1600))); }
      finally { box.classList.remove('loading'); e.target.value = ''; }
    });
    $('[data-clear-image]', box).addEventListener('click', () => setVal(''));
  });
}

export function readForm(form, fields) {
  const out = {};
  for (const f of fields) {
    const el = form.elements[f.name];
    if (!el) continue;
    if (f.type === 'checkbox') out[f.name] = el.checked;
    else if (f.type === 'number' || f.type === 'range') out[f.name] = Number(el.value);
    else out[f.name] = el.value.trim();
  }
  return out;
}

export function formFields(fields, values = {}) {
  return html`<div class="form-grid">${fields.map((f) => fieldHtml(f, values[f.name]))}</div>`;
}

export function openForm({ title, fields, values = {}, onSubmit, onDelete, submitText = 'Lưu', wide = false }) {
  const m = modal({
    title, wide,
    body: html`<form id="auto-form" novalidate>${formFields(fields, values)}<button hidden></button></form>`,
    footer: html`
      ${onDelete ? html`<button class="btn danger ghost" data-del>${icon('trash', 16)} Xóa</button>` : ''}
      <span class="grow"></span>
      <button class="btn ghost" data-close>Hủy</button>
      <button class="btn primary" data-save>${icon('check', 16)} ${submitText}</button>`,
  });
  const form = $('#auto-form', m.el);
  bindImageFields(form);
  $$('[data-swatch]', form).forEach((b) => b.addEventListener('click', () => { b.parentElement.querySelector('input[type=color]').value = b.dataset.swatch; }));
  const submit = async () => {
    for (const f of fields) {
      if (f.required && !String(form.elements[f.name]?.value || '').trim()) {
        toast(`Vui lòng nhập "${f.label}"`, 'err'); form.elements[f.name]?.focus(); return;
      }
    }
    const btn = $('[data-save]', m.el);
    btn.disabled = true;
    try { await onSubmit(readForm(form, fields)); m.close(); } catch { /* lỗi đã được báo */ } finally { btn.disabled = false; }
  };
  form.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
  $('[data-save]', m.el).addEventListener('click', submit);
  $('[data-del]', m.el)?.addEventListener('click', async () => {
    if (await confirmDialog('Bạn có chắc muốn xóa mục này không?')) { await onDelete(); m.close(); }
  });
  return m;
}

// ---------- Ảnh: thu nhỏ trước khi tải lên ----------
export async function compressImage(file, maxSize = 1920, quality = 0.86) {
  if (!file.type.startsWith('image/') || file.type === 'image/gif') return file;
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, maxSize / Math.max(bmp.width, bmp.height));
    if (scale === 1 && file.size < 900 * 1024) return file;
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, 'image/webp', quality));
    return blob && blob.size < file.size ? blob : file;
  } catch { return file; }
}

// ---------- Ngày tháng ----------
export const pad = (n) => String(n).padStart(2, '0');
export const ymd = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseYmd = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export function fmtDate(s, opts = {}) {
  if (!s) return '';
  const parts = s.split('-');
  if (parts.length === 2) return `Tháng ${Number(parts[1])}/${parts[0]}`;
  if (parts.length === 1) return parts[0];
  return opts.short ? `${parts[2]}/${parts[1]}` : `${parts[2]}/${parts[1]}/${parts[0]}`;
}
export function age(birthday) {
  if (!birthday) return null;
  const b = parseYmd(birthday); const n = new Date();
  let a = n.getFullYear() - b.getFullYear();
  if (n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate())) a--;
  return a;
}
export function daysUntil(s) {
  if (!s) return null;
  const t = parseYmd(s); const n = parseYmd(ymd());
  return Math.round((t - n) / 86400000);
}
export const WEEKDAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

// ---------- Khác ----------
export const safeUrl = (u) => (!u ? '' : /^(https?:|mailto:|tel:|\/)/i.test(u) ? u : `https://${u}`);
export const debounce = (fn, ms = 300) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
export function emptyState(emoji, title, text, action = '') {
  return html`<div class="empty"><div class="empty-emoji">${emoji}</div><h3>${title}</h3><p>${text}</p>${action}</div>`;
}
export const SWATCHES = ['#6366f1', '#ec4899', '#f43f5e', '#f59e0b', '#16a34a', '#0ea5e9', '#8b5cf6', '#14b8a6', '#dc2626', '#64748b'];
