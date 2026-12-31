// Kỹ năng cá nhân
import { api } from '../api.js';
import { html, icon, $, $$, openForm, toast, emptyState } from '../ui.js';
import { store } from '../app.js';

const LEVELS = [[0, 'Mới bắt đầu'], [25, 'Cơ bản'], [50, 'Khá'], [70, 'Giỏi'], [90, 'Chuyên gia']];
const levelName = (l) => LEVELS.filter(([min]) => l >= min).at(-1)[1];
const CATS = ['Kỹ năng mềm', 'Công nghệ', 'Ngoại ngữ', 'Nghệ thuật', 'Thể thao', 'Chuyên môn', 'Khác'];

const fields = () => [
  { name: 'name', label: 'Tên kỹ năng', required: true, placeholder: 'VD: Thuyết trình' },
  { name: 'icon', label: 'Biểu tượng (emoji)', placeholder: '🎤' },
  { name: 'category', label: 'Nhóm', list: CATS, placeholder: 'Chọn hoặc nhập nhóm mới' },
  { name: 'sort', label: 'Thứ tự hiển thị', type: 'number' },
  { name: 'level', label: 'Mức độ thành thạo', type: 'range', min: 0, max: 100, step: 5, suffix: '%', full: true, hint: '0-24: Mới bắt đầu · 25-49: Cơ bản · 50-69: Khá · 70-89: Giỏi · 90+: Chuyên gia' },
  { name: 'note', label: 'Ghi chú / Chứng chỉ', type: 'textarea', rows: 2 },
];

export async function render(main, { refresh }) {
  const skills = await api.get('/skills');
  const groups = {};
  skills.forEach((s) => (groups[s.category || 'Khác'] ||= []).push(s));
  const avg = skills.length ? Math.round(skills.reduce((n, s) => n + s.level, 0) / skills.length) : 0;

  main.innerHTML = String(html`
    <div class="page-head">
      <div><h1>⭐ Kỹ năng cá nhân</h1><p>${skills.length} kỹ năng · mức thành thạo trung bình ${avg}%</p></div>
      ${store.authed ? html`<button class="btn primary" id="add">${icon('plus', 18)} Thêm kỹ năng</button>` : ''}
    </div>
    ${skills.length ? Object.entries(groups).map(([cat, list]) => html`
      <h2 class="section-title"><span class="chip">${cat}</span><span class="muted" style="font-size:.85rem;font-weight:500">${list.length} kỹ năng</span></h2>
      <div class="grid cols-3">${list.map((s) => html`
        <div class="card skill hover">
          ${store.authed ? html`<button class="btn ghost icon-only sm edit-fab" data-edit="${s.id}" aria-label="Sửa">${icon('edit', 16)}</button>` : ''}
          <div class="skill-top">
            <div class="skill-icon">${s.icon || '⭐'}</div>
            <div><h4>${s.name}</h4><span class="lvl">${levelName(s.level)}</span></div>
            <span class="pct">${s.level}%</span>
          </div>
          <div class="progress"><span style="--p:${s.level}%"></span></div>
          ${s.note ? html`<p class="skill-note">${s.note}</p>` : ''}
        </div>`)}</div>`)
    : emptyState('🌱', 'Chưa có kỹ năng nào', 'Mỗi kỹ năng là một hạt giống. Hãy bắt đầu gieo trồng!',
        store.authed ? html`<button class="btn primary" id="add2">${icon('plus', 18)} Thêm kỹ năng đầu tiên</button>` : '')}
  `);

  const add = () => openForm({
    title: 'Thêm kỹ năng', fields: fields(), values: { level: 50, sort: skills.length },
    onSubmit: async (v) => { await api.post('/skills', v); toast('Đã thêm kỹ năng'); refresh(); },
  });
  $('#add')?.addEventListener('click', add);
  $('#add2')?.addEventListener('click', add);
  $$('[data-edit]').forEach((b) => b.addEventListener('click', () => {
    const s = skills.find((x) => x.id === Number(b.dataset.edit));
    openForm({
      title: 'Sửa kỹ năng', fields: fields(), values: s,
      onSubmit: async (v) => { await api.put(`/skills/${s.id}`, v); toast('Đã lưu'); refresh(); },
      onDelete: async () => { await api.del(`/skills/${s.id}`); toast('Đã xóa'); refresh(); },
    });
  }));
}
