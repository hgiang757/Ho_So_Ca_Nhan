// Lịch kỷ luật: theo dõi thói quen hằng ngày
import { api } from '../api.js';
import { html, icon, $, $$, openForm, toast, emptyState, ymd, parseYmd, addDays, SWATCHES } from '../ui.js';
import { store } from '../app.js';
import { celebrate } from '../theme.js';

const WD = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const WD_FULL = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];
const QUOTES = [
  'Kỷ luật là làm điều cần làm, ngay cả khi không muốn.',
  'Thành công là tổng của những nỗ lực nhỏ lặp lại mỗi ngày.',
  'Đừng phá vỡ chuỗi! 🔥',
  'Bạn không cần phải tuyệt vời để bắt đầu, nhưng phải bắt đầu để trở nên tuyệt vời.',
  'Hôm nay khó khăn, ngày mai sẽ khó khăn hơn, nhưng ngày kia sẽ tươi đẹp.',
  'Thói quen tốt hôm nay là thành quả lớn ngày mai.',
];

const habitFields = [
  { name: 'name', label: 'Tên thói quen', required: true, full: true, placeholder: 'VD: Thiền 10 phút' },
  { name: 'icon', label: 'Biểu tượng (emoji)', placeholder: '🧘' },
  { name: 'sort', label: 'Thứ tự', type: 'number' },
  { name: 'color', label: 'Màu sắc', type: 'color', swatches: SWATCHES, full: true },
];

let selected = ymd();
let calMonth = null; // 'YYYY-MM'

function streaks(dates, today) {
  const set = new Set(dates);
  let cur = 0;
  let d = parseYmd(today);
  if (!set.has(today)) d = addDays(d, -1);
  while (set.has(ymd(d))) { cur++; d = addDays(d, -1); }
  let best = 0, run = 0, prev = null;
  [...set].sort().forEach((s) => {
    const dt = parseYmd(s);
    run = prev && Math.round((dt - prev) / 86400000) === 1 ? run + 1 : 1;
    best = Math.max(best, run); prev = dt;
  });
  return { cur, best };
}

export async function render(main, ctx) {
  const [habits, logs] = await Promise.all([api.get('/habits'), api.get('/habit_logs')]);
  const today = ymd();
  const byHabit = {}; const byDate = {};
  for (const l of logs) { (byHabit[l.habit_id] ||= []).push(l.date); (byDate[l.date] ||= new Set()).add(l.habit_id); }
  const ids = new Set(habits.map((h) => h.id));
  const dayPct = (d) => (habits.length ? Math.round(([...(byDate[d] || [])].filter((id) => ids.has(id)).length / habits.length) * 100) : 0);
  const rerender = () => render(main, ctx);

  if (!calMonth) calMonth = selected.slice(0, 7);
  const sel = parseYmd(selected);
  const isToday = selected === today;
  const doneSel = byDate[selected] || new Set();
  const selPct = dayPct(selected);

  // thống kê từng thói quen
  const stats = habits.map((h) => {
    const dates = byHabit[h.id] || [];
    const { cur, best } = streaks(dates, today);
    const created = parseYmd((h.created_at || today).slice(0, 10));
    const span = Math.max(1, Math.min(30, Math.round((parseYmd(today) - created) / 86400000) + 1));
    const from = ymd(addDays(parseYmd(today), -(span - 1)));
    const rate = Math.round((dates.filter((d) => d >= from && d <= today).length / span) * 100);
    const last7 = Array.from({ length: 7 }, (_, i) => ymd(addDays(parseYmd(today), i - 6)));
    return { h, cur, best, rate, last7, set: new Set(dates), total: dates.length };
  });
  const perfectDays = Object.keys(byDate).filter((d) => dayPct(d) === 100).length;
  const allStreak = (() => { let n = 0; let d = parseYmd(today); if (dayPct(today) < 100) d = addDays(d, -1); while (habits.length && dayPct(ymd(d)) === 100) { n++; d = addDays(d, -1); } return n; })();

  // lịch tháng
  const [cy, cm] = calMonth.split('-').map(Number);
  const first = new Date(cy, cm - 1, 1);
  const offset = (first.getDay() + 6) % 7;
  const daysIn = new Date(cy, cm, 0).getDate();
  const cells = [];
  for (let i = 0; i < offset; i++) cells.push(null);
  for (let d = 1; d <= daysIn; d++) cells.push(ymd(new Date(cy, cm - 1, d)));

  // bản đồ nhiệt cả năm
  const hy = sel.getFullYear();
  const jan1 = new Date(hy, 0, 1);
  const heat = [];
  for (let i = 0; i < (jan1.getDay() + 6) % 7; i++) heat.push(null);
  for (let d = new Date(jan1); d.getFullYear() === hy; d = addDays(d, 1)) heat.push(ymd(d));
  const lvl = (p) => (p === 0 ? 0 : p < 34 ? 1 : p < 67 ? 2 : p < 100 ? 3 : 4);

  main.innerHTML = String(html`
    <div class="page-head">
      <div><h1>📅 Lịch kỷ luật</h1><p>${QUOTES[parseYmd(today).getDate() % QUOTES.length]}</p></div>
      ${store.authed ? html`<button class="btn primary" id="add">${icon('plus', 18)} Thêm thói quen</button>` : ''}
    </div>

    ${habits.length ? html`
    <div class="stats" style="margin-bottom:16px">
      <div class="stat"><div class="emo">🔥</div><div class="num">${allStreak}</div><div class="lbl">Chuỗi ngày hoàn hảo hiện tại</div></div>
      <div class="stat"><div class="emo">🏆</div><div class="num">${perfectDays}</div><div class="lbl">Tổng ngày hoàn thành 100%</div></div>
      <div class="stat"><div class="emo">✅</div><div class="num">${logs.filter((l) => ids.has(l.habit_id)).length}</div><div class="lbl">Lượt đánh dấu</div></div>
      <div class="stat"><div class="emo">📈</div><div class="num">${stats.length ? Math.round(stats.reduce((n, s) => n + s.rate, 0) / stats.length) : 0}%</div><div class="lbl">Tỷ lệ 30 ngày qua</div></div>
    </div>

    <div class="disc-grid">
      <div class="card">
        <div class="day-nav">
          <button class="btn ghost icon-only" data-day="-1" aria-label="Ngày trước">${icon('left')}</button>
          <h3>${isToday ? 'Hôm nay · ' : ''}${WD_FULL[sel.getDay()]}, ${sel.getDate()}/${sel.getMonth() + 1}/${sel.getFullYear()}</h3>
          <button class="btn ghost icon-only" data-day="1" aria-label="Ngày sau" ${selected >= today ? 'disabled' : ''}>${icon('right')}</button>
        </div>
        ${!isToday ? html`<div style="text-align:center"><button class="btn sm ghost" id="go-today">Về hôm nay</button></div>` : ''}
        <div class="habit-list">${stats.map(({ h, cur }) => html`
          <button class="habit ${doneSel.has(h.id) ? 'done' : ''}" style="--c:${h.color || 'var(--accent)'}" data-habit="${h.id}" ${store.authed && selected <= today ? '' : 'disabled'}>
            <span class="h-icon">${h.icon || '✅'}</span>
            <span class="h-name">${h.name}</span>
            ${cur ? html`<span class="h-streak">${icon('flame', 14)} ${cur}</span>` : ''}
            <span class="h-check">${icon('check', 16)}</span>
          </button>`)}</div>
        <div class="day-score">
          <div class="ring" style="--size:72px;--p:${selPct}"><span>${selPct}%</span></div>
          <div><b>${doneSel.size && selPct === 100 ? 'Tuyệt vời! Ngày hoàn hảo 🌟' : selPct >= 50 ? 'Cố lên, sắp xong rồi! 💪' : 'Bắt đầu từ việc nhỏ nhất nhé ✨'}</b>
          <div class="muted" style="font-size:.88rem">${[...doneSel].filter((id) => ids.has(id)).length}/${habits.length} thói quen đã hoàn thành</div></div>
        </div>
      </div>

      <div class="card">
        <div class="cal-head">
          <button class="btn ghost icon-only" data-month="-1" aria-label="Tháng trước">${icon('left')}</button>
          <h3>Tháng ${cm}/${cy}</h3>
          <button class="btn ghost icon-only" data-month="1" aria-label="Tháng sau">${icon('right')}</button>
        </div>
        <div class="cal">
          ${WD.map((w) => html`<div class="wd">${w}</div>`)}
          ${cells.map((d) => {
            if (!d) return html`<div class="d out"></div>`;
            const p = dayPct(d);
            return html`<button class="d ${d === today ? 'today' : ''} ${d === selected ? 'sel' : ''} ${d > today ? 'future' : ''} ${p >= 60 ? 'hi' : ''}" style="--p:${p}" data-date="${d}" ${d > today ? 'disabled' : ''} title="${p}%">
              ${Number(d.slice(8))}${p === 100 ? html`<small>⭐</small>` : ''}</button>`;
          })}
        </div>
        <p class="muted" style="font-size:.82rem;margin:12px 0 0">Màu càng đậm = hoàn thành càng nhiều thói quen. ⭐ = ngày hoàn hảo. Bấm vào một ngày để xem / đánh dấu bù.</p>
      </div>
    </div>

    <h2 class="section-title">${icon('flame')} Bản đồ kỷ luật năm ${hy}</h2>
    <div class="card">
      <div class="heatmap-wrap"><div class="heatmap">${heat.map((d) => (d ? html`<i data-l="${d > today ? 0 : lvl(dayPct(d))}" title="${d.split('-').reverse().join('/')}: ${dayPct(d)}%"></i>` : html`<i class="none"></i>`))}</div></div>
      <div class="legend">Ít <div class="heatmap">${[0, 1, 2, 3, 4].map((l) => html`<i data-l="${l}"></i>`)}</div> Nhiều</div>
    </div>

    <h2 class="section-title">${icon('star')} Thống kê từng thói quen</h2>
    <div class="card" style="overflow-x:auto">
      <table class="habit-stats">
        <thead><tr><th>Thói quen</th><th>7 ngày qua</th><th class="num">Chuỗi hiện tại</th><th class="num">Kỷ lục</th><th class="num">Tỷ lệ 30 ngày</th>${store.authed ? html`<th></th>` : ''}</tr></thead>
        <tbody>${stats.map(({ h, cur, best, rate, last7, set }) => html`
          <tr style="--c:${h.color || 'var(--accent)'}">
            <td><b>${h.icon} ${h.name}</b></td>
            <td><div class="week-dots">${last7.map((d) => html`<i class="${set.has(d) ? 'on' : ''}" title="${d}"></i>`)}</div></td>
            <td class="num">🔥 ${cur}</td><td class="num">🏆 ${best}</td>
            <td class="num"><div class="progress" style="min-width:70px"><span style="--p:${rate}%;--c:${h.color || 'var(--accent)'}"></span></div><small>${rate}%</small></td>
            ${store.authed ? html`<td><button class="btn ghost icon-only sm" data-edit="${h.id}" aria-label="Sửa">${icon('edit', 16)}</button></td>` : ''}
          </tr>`)}</tbody>
      </table>
    </div>`
    : emptyState('🌅', 'Chưa có thói quen nào', 'Hãy chọn 3-5 thói quen tốt bạn muốn rèn luyện mỗi ngày trong năm mới.',
        store.authed ? html`<button class="btn primary" id="add2">${icon('plus', 18)} Thêm thói quen đầu tiên</button>` : '')}
  `);

  // điều hướng ngày / tháng
  $$('[data-day]').forEach((b) => b.addEventListener('click', () => {
    selected = ymd(addDays(sel, Number(b.dataset.day)));
    if (selected > today) selected = today;
    calMonth = selected.slice(0, 7); rerender();
  }));
  $('#go-today')?.addEventListener('click', () => { selected = today; calMonth = today.slice(0, 7); rerender(); });
  $$('[data-month]').forEach((b) => b.addEventListener('click', () => {
    const d = new Date(cy, cm - 1 + Number(b.dataset.month), 1);
    calMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; rerender();
  }));
  $$('[data-date]').forEach((b) => b.addEventListener('click', () => { selected = b.dataset.date; rerender(); }));

  if (!store.authed) return;
  $$('[data-habit]').forEach((b) => b.addEventListener('click', async () => {
    const id = Number(b.dataset.habit);
    const wasPerfect = dayPct(selected) === 100;
    const nowDone = !b.classList.contains('done');
    b.classList.toggle('done', nowDone);
    if (nowDone) (byDate[selected] ||= new Set()).add(id);
    else byDate[selected]?.delete(id);
    if (!wasPerfect && nowDone && habits.every((h) => byDate[selected]?.has(h.id))) {
      celebrate(); toast('Ngày hoàn hảo! Bạn thật kỷ luật 🌟');
    }
    await api.post('/habit_logs', { habit_id: id, date: selected, done: nowDone });
    rerender();
  }));

  const add = () => openForm({
    title: 'Thêm thói quen', fields: habitFields, values: { icon: '✅', sort: habits.length, color: SWATCHES[habits.length % SWATCHES.length] },
    onSubmit: async (v) => { await api.post('/habits', v); toast('Đã thêm thói quen'); rerender(); },
  });
  $('#add')?.addEventListener('click', add);
  $('#add2')?.addEventListener('click', add);
  $$('[data-edit]').forEach((b) => b.addEventListener('click', () => {
    const h = habits.find((x) => x.id === Number(b.dataset.edit));
    openForm({
      title: 'Sửa thói quen', fields: habitFields, values: h,
      onSubmit: async (v) => { await api.put(`/habits/${h.id}`, v); toast('Đã lưu'); rerender(); },
      onDelete: async () => { await api.del(`/habits/${h.id}`); toast('Đã xóa thói quen'); rerender(); },
    });
  }));
}
