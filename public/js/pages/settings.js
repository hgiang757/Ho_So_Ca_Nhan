// Cài đặt: giao diện, quyền riêng tư, tài khoản, dữ liệu
import { api } from '../api.js';
import { html, icon, $, $$, toast, debounce, compressImage, confirmDialog, SWATCHES } from '../ui.js';
import { store, updateStore, loadState } from '../app.js';
import { PRESETS, FONTS, BACKGROUNDS, EFFECTS } from '../theme.js';

const SECTIONS = [
  ['skills', '⭐ Kỹ năng'], ['experience', '💼 Kinh nghiệm'], ['gallery', '📸 Kho ảnh'], ['music', '🎵 Kho nhạc'],
  ['goals', '🎯 Mục tiêu lớn'], ['discipline', '📅 Lịch kỷ luật'], ['journal', '📖 Nhật ký & Bài học'],
];

const saveTheme = debounce(async (t) => { await api.put('/settings/theme', t); toast('Đã lưu giao diện'); }, 600);

function setTheme(patch, main, ctx) {
  const t = { ...store.theme, ...patch };
  updateStore('theme', t);
  saveTheme(t);
  render(main, ctx, true);
}

export async function render(main, ctx, keepScroll = false) {
  const t = store.theme;
  const v = store.visibility;
  const y = window.scrollY;
  const opt = (key, value, label) => html`<button class="opt ${String(t[key]) === String(value) ? 'on' : ''}" data-set="${key}" data-val="${value}">${label}</button>`;

  main.innerHTML = String(html`
    <div class="page-head"><div><h1>⚙️ Cài đặt</h1><p>Tùy chỉnh giao diện theo phong cách của riêng bạn</p></div></div>
    <div class="settings-grid">
      <section class="card">
        <h3 class="row">${icon('palette')} Giao diện</h3>
        <div class="set-block">
          <span class="lbl">Chủ đề có sẵn</span>
          <div class="presets">${Object.entries(PRESETS).map(([k, p]) => html`
            <button class="preset ${t.preset === k ? 'on' : ''}" data-preset="${k}">
              <div class="pv" style="background:${p.mode === 'dark' ? p.dark : p.light}">
                <i style="width:40%;background:${p.accent}"></i><i style="width:25%;background:${p.accent2}"></i><i style="width:15%;background:${p.mode === 'dark' ? '#ffffff30' : '#00000018'}"></i>
              </div>
              <div class="nm">${p.emoji} ${p.name}</div>
            </button>`)}</div>
        </div>
        <div class="set-block">
          <span class="lbl">Chế độ sáng / tối</span>
          <div class="opt-row">${opt('mode', 'light', '☀️ Sáng')}${opt('mode', 'dark', '🌙 Tối')}${opt('mode', 'auto', '🖥️ Theo máy')}</div>
        </div>
        <div class="set-block">
          <span class="lbl">Màu chủ đạo</span>
          <div class="color-row">
            <input type="color" id="accent" value="${t.accent || PRESETS[t.preset]?.accent || '#6366f1'}" />
            ${SWATCHES.map((c) => html`<button class="swatch" style="--c:${c}" data-accent="${c}" aria-label="${c}"></button>`)}
            ${t.accent ? html`<button class="btn sm ghost" data-accent="">Dùng màu của chủ đề</button>` : ''}
          </div>
        </div>
        <div class="set-block">
          <span class="lbl">Phông chữ</span>
          <div class="opt-row">${FONTS.map((f) => html`<button class="opt ${t.font === f ? 'on' : ''}" data-set="font" data-val="${f}" style="font-family:'${f}'">${f}</button>`)}</div>
        </div>
        <div class="set-block">
          <span class="lbl">Cỡ chữ: <span id="fs-out">${t.fontSize}px</span></span>
          <input type="range" id="fontSize" min="13" max="20" value="${t.fontSize}" />
        </div>
        <div class="set-block">
          <span class="lbl">Độ bo góc: <span id="rd-out">${t.radius}px</span></span>
          <input type="range" id="radius" min="0" max="28" value="${t.radius}" />
        </div>
        <div class="set-block">
          <span class="lbl">Hình nền</span>
          <div class="opt-row">${BACKGROUNDS.map(([k, l]) => opt('background', k, l))}</div>
          ${t.background === 'image' ? html`<div class="row">
            <label class="btn sm">${icon('upload', 16)} ${t.bgImage ? 'Đổi ảnh nền' : 'Chọn ảnh nền'}<input type="file" id="bg-file" accept="image/*" hidden /></label>
            ${t.bgImage ? html`<span class="muted" style="font-size:.85rem">Đã có ảnh nền ✓</span>` : html`<span class="muted" style="font-size:.85rem">Chưa chọn ảnh</span>`}
          </div>` : ''}
        </div>
        <div class="set-block">
          <span class="lbl">Hiệu ứng</span>
          <div class="opt-row">${EFFECTS.map(([k, l]) => opt('effect', k, l))}</div>
        </div>
        <div class="set-block">
          <div class="row"><button class="btn sm ghost" id="reset-theme">↺ Khôi phục giao diện mặc định</button></div>
        </div>
      </section>

      <section class="card">
        <h3 class="row">${icon('eye')} Quyền riêng tư</h3>
        <p class="muted">Chọn những mục khách truy cập được xem. Trang Hồ sơ luôn công khai. Bạn luôn thấy tất cả khi đăng nhập.</p>
        ${SECTIONS.map(([k, l]) => html`
          <div class="vis-row">
            <span>${l}</span>
            <label class="switch"><input type="checkbox" data-vis="${k}" ${v[k] ? 'checked' : ''} /><span></span><small class="muted">${v[k] ? 'Công khai' : 'Riêng tư'}</small></label>
          </div>`)}
      </section>

      <section class="card">
        <h3 class="row">${icon('lock')} Tài khoản</h3>
        <form id="pw-form" class="form-grid">
          <div class="field"><label for="old-pw">Mật khẩu hiện tại</label><input type="password" id="old-pw" autocomplete="current-password" required /></div>
          <div class="field"><label for="new-pw">Mật khẩu mới (ít nhất 6 ký tự)</label><input type="password" id="new-pw" autocomplete="new-password" required /></div>
          <div class="field full"><button class="btn primary" style="justify-self:start">Đổi mật khẩu</button></div>
        </form>
      </section>

      <section class="card">
        <h3 class="row">${icon('download')} Dữ liệu</h3>
        <p class="muted">
          Chế độ lưu trữ hiện tại: <b>${store.storage === 'supabase' ? '☁️ Supabase (đám mây vĩnh viễn — không mất khi cập nhật)' : '💻 SQLite cục bộ (lưu trong thư mục data/)'}</b>.
        </p>
        <div class="row">
          <a class="btn" href="/api/export" download>${icon('download', 16)} Tải bản sao lưu</a>
          <label class="btn">${icon('upload', 16)} Khôi phục từ file<input type="file" id="import-file" accept="application/json,.json" hidden /></label>
        </div>
      </section>
    </div>
  `);
  if (keepScroll) window.scrollTo({ top: y });

  $$('[data-preset]').forEach((b) => b.addEventListener('click', () => {
    const p = PRESETS[b.dataset.preset];
    setTheme({ preset: b.dataset.preset, accent: '', mode: p.mode === 'dark' ? 'dark' : t.mode === 'dark' ? 'light' : t.mode, ...(p.effect ? { effect: p.effect } : {}) }, main, ctx);
  }));
  $$('[data-set]').forEach((b) => b.addEventListener('click', () => setTheme({ [b.dataset.set]: b.dataset.val }, main, ctx)));
  $$('[data-accent]').forEach((b) => b.addEventListener('click', () => setTheme({ accent: b.dataset.accent }, main, ctx)));
  $('#accent').addEventListener('input', debounce((e) => setTheme({ accent: e.target.value }, main, ctx), 150));
  for (const [id, out] of [['fontSize', 'fs-out'], ['radius', 'rd-out']]) {
    const el = $(`#${id}`);
    el.addEventListener('input', () => {
      $(`#${out}`).textContent = `${el.value}px`;
      const th = { ...store.theme, [id]: Number(el.value) };
      updateStore('theme', th); saveTheme(th);
    });
  }
  $('#bg-file')?.addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return;
    const url = await api.upload(await compressImage(f, 2400));
    setTheme({ bgImage: url }, main, ctx);
  });
  $('#reset-theme').addEventListener('click', () => setTheme({ preset: 'modern', mode: 'auto', accent: '', font: 'Be Vietnam Pro', fontSize: 16, radius: 16, background: 'gradient', effect: 'none' }, main, ctx));

  $$('[data-vis]').forEach((c) => c.addEventListener('change', async () => {
    const saved = await api.put('/settings/visibility', { [c.dataset.vis]: c.checked });
    updateStore('visibility', saved);
    c.parentElement.querySelector('small').textContent = c.checked ? 'Công khai' : 'Riêng tư';
    toast(c.checked ? 'Đã chuyển sang công khai' : 'Đã chuyển sang riêng tư');
  }));

  $('#pw-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api.post('/password', { oldPassword: $('#old-pw').value, newPassword: $('#new-pw').value });
      toast('Đã đổi mật khẩu 🔐'); e.target.reset();
    } catch { /* đã báo lỗi */ }
  });

  $('#import-file').addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return;
    if (!await confirmDialog('Khôi phục sẽ THAY THẾ toàn bộ dữ liệu hiện tại bằng dữ liệu trong file. Tiếp tục?', { okText: 'Khôi phục' })) { e.target.value = ''; return; }
    await api.post('/import', new Blob([await f.text()], { type: 'application/json' }));
    toast('Đã khôi phục dữ liệu ✅');
    await loadState(); render(main, ctx);
  });
}
