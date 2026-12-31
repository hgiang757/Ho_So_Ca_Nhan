// Nhật ký & Bài học
import { api } from '../api.js';
import { html, icon, $, $$, modal, toast, emptyState, fmtDate, ymd, debounce, confirmDialog, formFields, readForm } from '../ui.js';
import { store } from '../app.js';

const MOODS = ['😄', '🙂', '😐', '😔', '😢', '😡', '😴', '🤩', '🥰', '🙏', '💪', '🤔'];
const KINDS = { diary: ['📔', 'Nhật ký'], lesson: ['💡', 'Bài học'], gratitude: ['🙏', 'Biết ơn'] };

let kind = 'all';
let query = '';
let tag = '';

function editor(entry, rerender) {
  const isNew = !entry.id;
  let mood = entry.mood || '';
  const fields = [
    { name: 'kind', label: 'Loại', type: 'select', options: Object.entries(KINDS).map(([k, [e, l]]) => [k, `${e} ${l}`]) },
    { name: 'date', label: 'Ngày', type: 'date' },
    { name: 'title', label: 'Tiêu đề', full: true, placeholder: 'VD: Điều tôi học được hôm nay' },
    { name: 'content', label: 'Nội dung', type: 'textarea', rows: 10, placeholder: 'Hôm nay của bạn thế nào? Bạn đã học được gì?' },
    { name: 'tags', label: 'Thẻ (cách nhau bởi dấu phẩy)', full: true, placeholder: 'VD: công việc, sức khỏe' },
  ];
  const m = modal({
    title: isNew ? 'Viết trang mới' : 'Sửa trang', wide: true,
    body: html`<form id="j-form">
      <div class="field" style="margin-bottom:14px"><label>Tâm trạng</label>
        <div class="mood-pick">${MOODS.map((e) => html`<button type="button" data-mood="${e}" class="${e === mood ? 'on' : ''}">${e}</button>`)}</div></div>
      ${formFields(fields, entry)}</form>`,
    footer: html`
      ${!isNew ? html`<button class="btn danger ghost" data-del>${icon('trash', 16)} Xóa</button>` : ''}
      <span class="grow"></span><button class="btn ghost" data-close>Hủy</button>
      <button class="btn primary" data-save>${icon('check', 16)} Lưu</button>`,
  });
  $$('[data-mood]', m.el).forEach((b) => b.addEventListener('click', () => {
    mood = mood === b.dataset.mood ? '' : b.dataset.mood;
    $$('[data-mood]', m.el).forEach((x) => x.classList.toggle('on', x.dataset.mood === mood));
  }));
  $('[data-save]', m.el).addEventListener('click', async () => {
    const v = { ...readForm($('#j-form', m.el), fields), mood };
    if (!v.title && !v.content) return toast('Hãy viết gì đó nhé ✍️', 'err');
    v.tags = v.tags.split(',').map((t) => t.trim()).filter(Boolean).join(', ');
    if (isNew) await api.post('/journal', v); else await api.put(`/journal/${entry.id}`, v);
    toast('Đã lưu'); m.close(); rerender();
  });
  $('[data-del]', m.el)?.addEventListener('click', async () => {
    if (await confirmDialog('Xóa trang này?')) { await api.del(`/journal/${entry.id}`); toast('Đã xóa'); m.close(); rerender(); }
  });
}

function reader(e, rerender) {
  const [emo, label] = KINDS[e.kind] || KINDS.diary;
  const m = modal({
    title: `${emo} ${label}`, wide: true,
    body: html`<div class="stack">
      <div class="row"><span style="font-size:2.2rem">${e.mood}</span><div><h2 style="margin:0">${e.title || 'Không tiêu đề'}</h2><div class="muted">${fmtDate(e.date)}</div></div></div>
      <div class="read-content">${e.content}</div>
      ${e.tags ? html`<div class="tags">${e.tags.split(',').map((t) => html`<span class="chip">#${t.trim()}</span>`)}</div>` : ''}</div>`,
    footer: store.authed ? html`<span class="grow"></span><button class="btn primary" data-edit>${icon('edit', 16)} Sửa</button>` : '',
  });
  $('[data-edit]', m.el)?.addEventListener('click', () => { m.close(); editor(e, rerender); });
}

export async function render(main, ctx) {
  const all = await api.get('/journal');
  const rerender = () => render(main, ctx);
  const allTags = [...new Set(all.flatMap((e) => e.tags.split(',').map((t) => t.trim()).filter(Boolean)))];
  const q = query.toLowerCase();
  const shown = all.filter((e) => (kind === 'all' || e.kind === kind)
    && (!tag || e.tags.split(',').map((t) => t.trim()).includes(tag))
    && (!q || `${e.title} ${e.content} ${e.tags}`.toLowerCase().includes(q)));
  const count = (k) => all.filter((e) => e.kind === k).length;

  main.innerHTML = String(html`
    <div class="page-head">
      <div><h1>📖 Nhật ký & Bài học</h1><p>Ghi lại cảm xúc, những điều biết ơn và bài học trên hành trình trưởng thành</p></div>
      ${store.authed ? html`<button class="btn primary" id="add">${icon('edit', 18)} Viết trang mới</button>` : ''}
    </div>
    ${all.length ? html`
      <div class="journal-tools">
        <div class="tabs">
          <button data-k="all" class="${kind === 'all' ? 'active' : ''}">Tất cả (${all.length})</button>
          ${Object.entries(KINDS).map(([k, [e, l]]) => html`<button data-k="${k}" class="${kind === k ? 'active' : ''}">${e} ${l} (${count(k)})</button>`)}
        </div>
        <div class="search-box">${icon('search', 18)}<input type="search" id="q" placeholder="Tìm kiếm..." value="${query}" /></div>
      </div>
      ${allTags.length ? html`<div class="tags" style="margin:-6px 0 18px">${allTags.map((t) => html`<button class="chip ${tag === t ? '' : 'gray'}" data-tag="${t}" style="border:0;cursor:pointer;font-family:inherit">#${t}</button>`)}</div>` : ''}
      ${shown.length ? html`<div class="grid cols-2">${shown.map((e) => html`
        <article class="card entry hover ${e.kind}" data-id="${e.id}">
          <div class="entry-head">
            <span class="entry-mood">${e.mood || KINDS[e.kind]?.[0] || '📔'}</span>
            <div class="grow" style="min-width:0"><h3>${e.title || 'Không tiêu đề'}</h3><div class="date">${KINDS[e.kind]?.[1]} · ${fmtDate(e.date)}</div></div>
          </div>
          ${e.content ? html`<p class="content">${e.content}</p>` : ''}
          ${e.tags ? html`<div class="tags">${e.tags.split(',').map((t) => html`<span class="chip gray">#${t.trim()}</span>`)}</div>` : ''}
        </article>`)}</div>` : emptyState('🔍', 'Không tìm thấy trang nào', 'Thử từ khóa hoặc bộ lọc khác nhé.')}`
    : emptyState('✍️', 'Chưa có trang nào', 'Viết vài dòng mỗi ngày giúp bạn hiểu bản thân và trưởng thành hơn.',
        store.authed ? html`<button class="btn primary" id="add2">${icon('edit', 18)} Viết trang đầu tiên</button>` : '')}
  `);

  $$('[data-k]').forEach((b) => b.addEventListener('click', () => { kind = b.dataset.k; rerender(); }));
  $$('[data-tag]').forEach((b) => b.addEventListener('click', () => { tag = tag === b.dataset.tag ? '' : b.dataset.tag; rerender(); }));
  $('#q')?.addEventListener('input', debounce(async (e) => {
    query = e.target.value; await rerender();
    const inp = $('#q'); if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
  }, 250));
  $$('[data-id]').forEach((el) => el.addEventListener('click', () => reader(all.find((e) => e.id === Number(el.dataset.id)), rerender)));
  const add = () => editor({ kind: kind === 'all' ? 'diary' : kind, date: ymd() }, rerender);
  $('#add')?.addEventListener('click', add);
  $('#add2')?.addEventListener('click', add);
}
