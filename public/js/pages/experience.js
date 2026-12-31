// Kinh nghiệm cá nhân: dòng thời gian
import { api } from '../api.js';
import { html, icon, $, $$, openForm, toast, emptyState, fmtDate } from '../ui.js';
import { store } from '../app.js';

const TYPES = {
  work: ['💼', 'Công việc'], education: ['🎓', 'Học tập'], project: ['🚀', 'Dự án'],
  achievement: ['🏆', 'Thành tích'], activity: ['🤝', 'Hoạt động'], life: ['🌱', 'Trải nghiệm sống'],
};

const fields = [
  { name: 'type', label: 'Loại', type: 'select', options: Object.entries(TYPES).map(([k, [e, l]]) => [k, `${e} ${l}`]) },
  { name: 'title', label: 'Tiêu đề / Vị trí', required: true, placeholder: 'VD: Thực tập sinh Marketing' },
  { name: 'org', label: 'Tổ chức / Nơi', placeholder: 'VD: Công ty ABC' },
  { name: 'location', label: 'Địa điểm', placeholder: 'VD: Hà Nội' },
  { name: 'start_date', label: 'Bắt đầu', type: 'month' },
  { name: 'end_date', label: 'Kết thúc', type: 'month', hint: 'Để trống nếu vẫn đang tiếp tục' },
  { name: 'description', label: 'Mô tả, việc đã làm & bài học rút ra', type: 'textarea', rows: 5 },
];

function duration(s, e) {
  if (!s) return '';
  const [sy, sm] = s.split('-').map(Number);
  const now = new Date();
  const [ey, em] = e ? e.split('-').map(Number) : [now.getFullYear(), now.getMonth() + 1];
  const months = (ey - sy) * 12 + (em - sm) + 1;
  if (months <= 0) return '';
  const y = Math.floor(months / 12), m = months % 12;
  return [y && `${y} năm`, m && `${m} tháng`].filter(Boolean).join(' ');
}

let filter = 'all';

export async function render(main, { refresh }) {
  const items = await api.get('/experiences');
  const shown = filter === 'all' ? items : items.filter((i) => i.type === filter);
  const counts = items.reduce((o, i) => ((o[i.type] = (o[i.type] || 0) + 1), o), {});

  main.innerHTML = String(html`
    <div class="page-head">
      <div><h1>💼 Kinh nghiệm cá nhân</h1><p>Hành trình học tập, làm việc và trưởng thành</p></div>
      ${store.authed ? html`<button class="btn primary" id="add">${icon('plus', 18)} Thêm kinh nghiệm</button>` : ''}
    </div>
    ${items.length ? html`
      <div class="tabs" style="margin-bottom:20px">
        <button data-f="all" class="${filter === 'all' ? 'active' : ''}">Tất cả (${items.length})</button>
        ${Object.entries(TYPES).filter(([k]) => counts[k]).map(([k, [e, l]]) => html`<button data-f="${k}" class="${filter === k ? 'active' : ''}">${e} ${l} (${counts[k]})</button>`)}
      </div>
      <div class="timeline">${shown.map((x) => {
        const [emo, label] = TYPES[x.type] || TYPES.life;
        const dur = duration(x.start_date, x.end_date);
        return html`<div class="tl-item">
          <span class="tl-dot">${emo}</span>
          <div class="card">
            <div class="row" style="justify-content:space-between;align-items:flex-start;flex-wrap:nowrap">
              <div><h3>${x.title}</h3>${x.org ? html`<div style="font-weight:600;color:var(--accent-text)">${x.org}</div>` : ''}</div>
              ${store.authed ? html`<button class="btn ghost icon-only sm" data-edit="${x.id}" aria-label="Sửa">${icon('edit', 16)}</button>` : ''}
            </div>
            <div class="tl-meta">
              <span class="chip">${label}</span>
              ${x.start_date ? html`<span>📅 ${fmtDate(x.start_date)} - ${x.end_date ? fmtDate(x.end_date) : 'Hiện tại'}</span>` : ''}
              ${dur ? html`<span>⏳ ${dur}</span>` : ''}
              ${x.location ? html`<span>📍 ${x.location}</span>` : ''}
            </div>
            ${x.description ? html`<p class="desc">${x.description}</p>` : ''}
          </div></div>`;
      })}</div>`
    : emptyState('🧭', 'Chưa có kinh nghiệm nào', 'Mỗi trải nghiệm đều đáng được ghi lại, dù lớn hay nhỏ.',
        store.authed ? html`<button class="btn primary" id="add2">${icon('plus', 18)} Thêm kinh nghiệm đầu tiên</button>` : '')}
  `);

  $$('[data-f]').forEach((b) => b.addEventListener('click', () => { filter = b.dataset.f; render(main, { refresh }); }));
  const add = () => openForm({
    title: 'Thêm kinh nghiệm', fields, values: { type: 'work' }, wide: true,
    onSubmit: async (v) => { await api.post('/experiences', v); toast('Đã thêm'); refresh(); },
  });
  $('#add')?.addEventListener('click', add);
  $('#add2')?.addEventListener('click', add);
  $$('[data-edit]').forEach((b) => b.addEventListener('click', () => {
    const x = items.find((i) => i.id === Number(b.dataset.edit));
    openForm({
      title: 'Sửa kinh nghiệm', fields, values: x, wide: true,
      onSubmit: async (v) => { await api.put(`/experiences/${x.id}`, v); toast('Đã lưu'); refresh(); },
      onDelete: async () => { await api.del(`/experiences/${x.id}`); toast('Đã xóa'); refresh(); },
    });
  }));
}
