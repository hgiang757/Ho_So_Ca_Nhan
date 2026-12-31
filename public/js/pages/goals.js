// Mục tiêu lớn: chia nhỏ thành các bước, theo dõi tiến độ
import { api } from '../api.js';
import { html, icon, $, $$, openForm, toast, emptyState, fmtDate, daysUntil, SWATCHES, confirmDialog } from '../ui.js';
import { store } from '../app.js';
import { celebrate } from '../theme.js';

const CATS = ['Sức khỏe', 'Tài chính', 'Sự nghiệp', 'Học tập', 'Gia đình', 'Các mối quan hệ', 'Phát triển bản thân', 'Du lịch', 'Sở thích'];
const STATUS = { active: '🔥 Đang thực hiện', paused: '⏸️ Tạm dừng', done: '✅ Đã hoàn thành' };

const fields = [
  { name: 'title', label: 'Mục tiêu', required: true, full: true, placeholder: 'VD: Đạt IELTS 7.0' },
  { name: 'icon', label: 'Biểu tượng (emoji)', placeholder: '🎯' },
  { name: 'category', label: 'Lĩnh vực', list: CATS },
  { name: 'deadline', label: 'Hạn hoàn thành', type: 'date' },
  { name: 'status', label: 'Trạng thái', type: 'select', options: Object.entries(STATUS) },
  { name: 'color', label: 'Màu sắc', type: 'color', swatches: SWATCHES, full: true },
  { name: 'description', label: 'Vì sao mục tiêu này quan trọng với bạn?', type: 'textarea', rows: 3 },
];

let filter = 'active';

function deadlineText(d, status) {
  if (!d) return '';
  if (status === 'done') return html`<span class="deadline">📅 ${fmtDate(d)}</span>`;
  const n = daysUntil(d);
  if (n < 0) return html`<span class="deadline late">⚠️ Quá hạn ${-n} ngày</span>`;
  if (n === 0) return html`<span class="deadline soon">⏰ Hạn chót hôm nay</span>`;
  return html`<span class="deadline ${n <= 14 ? 'soon' : ''}">📅 Còn ${n} ngày (${fmtDate(d)})</span>`;
}

export async function render(main, ctx) {
  const [goals, steps] = await Promise.all([api.get('/goals'), api.get('/goal_steps')]);
  const stepsOf = (g) => steps.filter((s) => s.goal_id === g.id);
  const pct = (g) => { const s = stepsOf(g); return g.status === 'done' ? 100 : s.length ? Math.round((s.filter((x) => x.done).length / s.length) * 100) : 0; };
  const shown = filter === 'all' ? goals : goals.filter((g) => g.status === filter);
  const count = (st) => goals.filter((g) => g.status === st).length;
  const overall = goals.length ? Math.round(goals.reduce((n, g) => n + pct(g), 0) / goals.length) : 0;
  const rerender = () => render(main, ctx);

  main.innerHTML = String(html`
    <div class="page-head">
      <div><h1>🎯 Mục tiêu lớn</h1><p>Chia nhỏ mục tiêu thành từng bước, mỗi ngày tiến thêm một chút</p></div>
      ${store.authed ? html`<button class="btn primary" id="add">${icon('plus', 18)} Thêm mục tiêu</button>` : ''}
    </div>
    ${goals.length ? html`
      <div class="card row" style="margin-bottom:18px;gap:20px">
        <div class="ring" style="--size:84px;--p:${overall}"><span style="font-size:1.1rem">${overall}%</span></div>
        <div class="grow"><h3 style="margin:0">Tiến độ tổng thể</h3>
          <p class="muted" style="margin:0">${count('done')} hoàn thành · ${count('active')} đang thực hiện · ${count('paused')} tạm dừng</p></div>
        <div class="tabs">
          ${[['active', 'Đang làm'], ['paused', 'Tạm dừng'], ['done', 'Hoàn thành'], ['all', 'Tất cả']].map(([k, l]) => html`<button data-f="${k}" class="${filter === k ? 'active' : ''}">${l}</button>`)}
        </div>
      </div>
      ${shown.length ? html`<div class="grid cols-2">${shown.map((g) => {
        const st = stepsOf(g); const p = pct(g);
        return html`<div class="card goal ${g.status}" style="--c:${g.color || 'var(--accent)'}" data-goal="${g.id}">
          <div class="goal-head">
            <div class="goal-icon">${g.icon || '🎯'}</div>
            <div class="grow" style="min-width:0">
              <h3>${g.title}</h3>
              <div class="row" style="gap:8px;font-size:.84rem">
                ${g.category ? html`<span class="chip" style="background:color-mix(in srgb, var(--c) 14%, transparent);color:var(--c)">${g.category}</span>` : ''}
                ${g.status !== 'active' ? html`<span class="chip gray">${STATUS[g.status]}</span>` : ''}
                ${deadlineText(g.deadline, g.status)}
              </div>
            </div>
            <div class="ring" style="--size:56px;--p:${p}"><span data-pct>${p}%</span></div>
          </div>
          ${g.description ? html`<p class="desc">${g.description}</p>` : ''}
          <div class="progress"><span style="--p:${p}%"></span></div>
          ${st.length ? html`<ul class="steps">${st.map((s) => html`
            <li class="step ${s.done ? 'done' : ''}" data-step="${s.id}">
              <button class="chk" ${store.authed ? '' : 'disabled'} aria-label="Đánh dấu">${s.done ? icon('check', 14) : ''}</button>
              <span class="txt">${s.title}</span>
              ${store.authed ? html`<button class="btn ghost icon-only sm del" data-del-step="${s.id}" aria-label="Xóa bước">${icon('x', 14)}</button>` : ''}
            </li>`)}</ul>` : html`<p class="muted" style="margin:0;font-size:.9rem">Chưa có bước nào. Hãy chia mục tiêu thành những việc nhỏ cụ thể.</p>`}
          ${store.authed ? html`
            <form class="add-step" data-add-step="${g.id}"><input placeholder="+ Thêm bước nhỏ..." /><button class="btn sm">${icon('plus', 16)}</button></form>
            <div class="row" style="justify-content:flex-end;gap:6px">
              ${g.status !== 'done' ? html`<button class="btn sm ghost" data-done="${g.id}">✅ Hoàn thành</button>` : html`<button class="btn sm ghost" data-reopen="${g.id}">↩️ Mở lại</button>`}
              <button class="btn sm ghost" data-edit="${g.id}">${icon('edit', 14)} Sửa</button>
            </div>` : ''}
        </div>`;
      })}</div>` : emptyState('🍃', 'Không có mục tiêu nào ở mục này', '')}`
    : emptyState('🏔️', 'Chưa có mục tiêu nào', 'Một năm mới là cơ hội tuyệt vời để đặt ra những mục tiêu lớn!',
        store.authed ? html`<button class="btn primary" id="add2">${icon('plus', 18)} Đặt mục tiêu đầu tiên</button>` : '')}
  `);

  $$('[data-f]').forEach((b) => b.addEventListener('click', () => { filter = b.dataset.f; rerender(); }));
  if (!store.authed) return;

  const add = () => openForm({
    title: 'Mục tiêu mới', fields, values: { status: 'active', icon: '🎯', color: SWATCHES[goals.length % SWATCHES.length] }, wide: true,
    onSubmit: async (v) => { await api.post('/goals', v); toast('Đã thêm mục tiêu 🎯'); filter = 'active'; rerender(); },
  });
  $('#add')?.addEventListener('click', add);
  $('#add2')?.addEventListener('click', add);

  $$('[data-edit]').forEach((b) => b.addEventListener('click', () => {
    const g = goals.find((x) => x.id === Number(b.dataset.edit));
    openForm({
      title: 'Sửa mục tiêu', fields, values: g, wide: true,
      onSubmit: async (v) => { await api.put(`/goals/${g.id}`, v); toast('Đã lưu'); rerender(); },
      onDelete: async () => { await api.del(`/goals/${g.id}`); toast('Đã xóa'); rerender(); },
    });
  }));
  $$('[data-done]').forEach((b) => b.addEventListener('click', async () => {
    await api.put(`/goals/${b.dataset.done}`, { status: 'done' });
    celebrate(); toast('Chúc mừng bạn đã hoàn thành mục tiêu! 🎉'); rerender();
  }));
  $$('[data-reopen]').forEach((b) => b.addEventListener('click', async () => { await api.put(`/goals/${b.dataset.reopen}`, { status: 'active' }); rerender(); }));

  // đánh dấu bước: cập nhật tại chỗ cho mượt
  $$('.step .chk').forEach((b) => b.addEventListener('click', async () => {
    const li = b.closest('.step'); const card = b.closest('.goal');
    const s = steps.find((x) => x.id === Number(li.dataset.step));
    s.done = s.done ? 0 : 1;
    li.classList.toggle('done', !!s.done);
    b.innerHTML = s.done ? String(icon('check', 14)) : '';
    const g = goals.find((x) => x.id === Number(card.dataset.goal));
    const p = pct(g);
    $('[data-pct]', card).textContent = `${p}%`;
    $('.ring', card).style.setProperty('--p', p);
    $('.progress > span', card).style.setProperty('--p', `${p}%`);
    await api.put(`/goal_steps/${s.id}`, { done: s.done });
    if (p === 100 && s.done && g.status !== 'done') {
      celebrate();
      if (await confirmDialog(`Bạn đã hoàn thành mọi bước của "${g.title}"! Đánh dấu mục tiêu là đã hoàn thành?`, { okText: '🎉 Hoàn thành', danger: false })) {
        await api.put(`/goals/${g.id}`, { status: 'done' }); rerender();
      }
    }
  }));
  $$('[data-del-step]').forEach((b) => b.addEventListener('click', async () => { await api.del(`/goal_steps/${b.dataset.delStep}`); rerender(); }));
  $$('[data-add-step]').forEach((f) => f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = $('input', f); const title = input.value.trim();
    if (!title) return;
    const gid = Number(f.dataset.addStep);
    await api.post('/goal_steps', { goal_id: gid, title, sort: steps.filter((s) => s.goal_id === gid).length });
    await rerender();
    $(`[data-add-step="${gid}"] input`)?.focus();
  }));
}
