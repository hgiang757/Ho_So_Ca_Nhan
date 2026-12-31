// Ứng dụng chính: trạng thái, điều hướng, đăng nhập
import { api } from './api.js';
import { html, icon, $, $$, toast, modal } from './ui.js';
import { applyTheme, isDark } from './theme.js';

export const store = { hasPassword: true, authed: false, profile: {}, theme: {}, visibility: {} };

const NAV = [
  { path: '', label: 'Hồ sơ', icon: 'home', page: 'home' },
  { path: 'skills', label: 'Kỹ năng', icon: 'star', page: 'skills', section: 'skills' },
  { path: 'experience', label: 'Kinh nghiệm', icon: 'briefcase', page: 'experience', section: 'experience' },
  { path: 'gallery', label: 'Kho ảnh', icon: 'image', page: 'gallery', section: 'gallery' },
  { path: 'music', label: 'Kho nhạc', icon: 'music', page: 'music', section: 'music' },
  { path: 'goals', label: 'Mục tiêu lớn', icon: 'target', page: 'goals', section: 'goals' },
  { path: 'discipline', label: 'Lịch kỷ luật', icon: 'calendar', page: 'discipline', section: 'discipline' },
  { path: 'journal', label: 'Nhật ký & Bài học', icon: 'book', page: 'journal', section: 'journal' },
  { path: 'settings', label: 'Cài đặt', icon: 'settings', page: 'settings', adminOnly: true },
];

export const canSee = (section) => store.authed || !section || store.visibility[section];
export const year = () => { const d = new Date(); return d.getMonth() === 11 && d.getDate() >= 25 ? d.getFullYear() + 1 : d.getFullYear(); };

// ---------- Trạng thái ----------
export async function loadState() {
  Object.assign(store, await api.get('/state'));
  applyTheme(store.theme);
  renderChrome();
}

export function updateStore(key, value) {
  store[key] = value;
  if (key === 'theme') applyTheme(value);
  renderChrome();
}

// ---------- Khung trang (menu, nút) ----------
function renderChrome() {
  const { profile } = store;
  const current = location.hash.replace(/^#\/?/, '').split('/')[0];
  $('#nav').innerHTML = String(html`${NAV.filter((n) => (n.adminOnly ? store.authed : canSee(n.section))).map((n) => html`
    <a href="#/${n.path}" class="${current === n.path ? 'active' : ''}">
      ${icon(n.icon)}<span>${n.label}</span>
      ${store.authed && n.section && !store.visibility[n.section] ? html`<span class="nav-lock" title="Chỉ mình bạn thấy">${icon('lock', 14)}</span>` : ''}
    </a>`)}`);
  $('#brand-name').textContent = profile.nickname || profile.fullName || 'Hồ sơ';
  $('#brand-year').textContent = `Hành trình ${year()}`;
  const av = $('#brand-avatar');
  av.src = profile.avatar || avatarFallback(profile.fullName);
  const modeIcon = String(icon(isDark() ? 'sun' : 'moon'));
  $('#mode-toggle').innerHTML = modeIcon;
  $('#mode-toggle-m').innerHTML = modeIcon;
  const snowOn = store.theme.effect === 'snow';
  $('#snow-toggle')?.classList.toggle('snow-on', snowOn);
  $('#snow-toggle-m')?.classList.toggle('snow-on', snowOn);
  $('#auth-btn').innerHTML = String(store.authed ? html`${icon('logout', 18)}<span>Đăng xuất</span>` : html`${icon('login', 18)}<span>Đăng nhập</span>`);
  const nav = NAV.find((n) => n.path === current);
  $('#topbar-title').textContent = nav?.label || 'Hồ sơ';
  document.title = `${nav && nav.path ? nav.label + ' · ' : ''}${profile.fullName || 'Hồ sơ cá nhân'}`;
}

export function avatarFallback(name = '?') {
  const ch = (name.trim().split(/\s+/).pop() || '?')[0].toUpperCase();
  const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#6366f1';
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="${accent}"/><text x="50" y="50" dy=".35em" text-anchor="middle" font-family="sans-serif" font-size="46" font-weight="700" fill="#fff">${ch}</text></svg>`)}`;
}

// ---------- Điều hướng ----------
let renderToken = 0;
async function route() {
  const [path, ...params] = location.hash.replace(/^#\/?/, '').split('/');
  const nav = NAV.find((n) => n.path === path) || NAV[0];
  const main = $('#app');
  document.body.classList.remove('menu-open');
  renderChrome();
  const token = ++renderToken;

  if ((nav.adminOnly && !store.authed) || !canSee(nav.section)) {
    main.innerHTML = String(html`<div class="card locked">
      <div class="empty-emoji">🔒</div><h2>Mục này đang ở chế độ riêng tư</h2>
      <p class="muted">Chỉ chủ nhân trang mới xem được. Nếu là bạn, hãy đăng nhập nhé.</p>
      <button class="btn primary" id="locked-login">${icon('login', 18)} Đăng nhập</button></div>`);
    $('#locked-login').onclick = showLogin;
    return;
  }
  main.classList.remove('enter');
  try {
    const mod = await import(`./pages/${nav.page}.js`);
    if (token !== renderToken) return;
    await mod.render(main, { params, refresh: route });
    void main.offsetWidth;
    main.classList.add('enter');
  } catch (e) {
    console.error(e);
    if (token === renderToken) main.innerHTML = String(html`<div class="card"><h2>Có lỗi xảy ra 😢</h2><p class="muted">${e.message}</p></div>`);
  }
}
export const refresh = route;

// ---------- Đăng nhập / Thiết lập ----------
function showLogin() {
  const m = modal({
    title: 'Đăng nhập quản trị',
    body: html`<form id="login-form" class="stack">
      <p class="muted">Đăng nhập để chỉnh sửa hồ sơ và xem các mục riêng tư.</p>
      <div class="field"><label for="pw">Mật khẩu</label><input id="pw" type="password" autocomplete="current-password" required /></div>
      <button class="btn primary block">${icon('login', 18)} Đăng nhập</button></form>`,
  });
  $('#login-form', m.el).addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api.post('/login', { password: $('#pw', m.el).value });
      m.close(); toast('Chào mừng bạn quay lại! 👋');
      await loadState(); route();
    } catch { $('#pw', m.el).select(); }
  });
}

function showSetup() {
  const m = modal({
    title: 'Chào mừng bạn! 🎉',
    body: html`<form id="setup-form" class="stack">
      <p>Đây là lần đầu bạn mở trang hồ sơ. Hãy tạo <b>mật khẩu quản trị</b> để chỉ mình bạn mới có thể chỉnh sửa nội dung.</p>
      <div class="field"><label for="pw1">Mật khẩu (ít nhất 6 ký tự)</label><input id="pw1" type="password" autocomplete="new-password" minlength="6" required /></div>
      <div class="field"><label for="pw2">Nhập lại mật khẩu</label><input id="pw2" type="password" autocomplete="new-password" required /></div>
      <button class="btn primary block">${icon('check', 18)} Tạo mật khẩu & bắt đầu</button></form>`,
  });
  $('#setup-form', m.el).addEventListener('submit', async (e) => {
    e.preventDefault();
    const a = $('#pw1', m.el).value, b = $('#pw2', m.el).value;
    if (a.length < 6) return toast('Mật khẩu cần ít nhất 6 ký tự', 'err');
    if (a !== b) return toast('Hai mật khẩu không khớp', 'err');
    try {
      await api.post('/setup', { password: a });
      m.close(); toast('Đã tạo mật khẩu. Bắt đầu xây dựng hồ sơ thôi! 🚀');
      await loadState(); route();
    } catch { /* đã báo lỗi */ }
  });
}

async function logout() {
  await api.post('/logout');
  toast('Đã đăng xuất');
  await loadState(); route();
}

// ---------- Khởi động ----------
async function toggleMode() {
  const theme = { ...store.theme, mode: isDark() ? 'light' : 'dark' };
  updateStore('theme', theme);
  if (store.authed) await api.put('/settings/theme', { mode: theme.mode });
}

async function toggleSnow() {
  const next = store.theme.effect === 'snow' ? 'none' : 'snow';
  const theme = { ...store.theme, effect: next };
  updateStore('theme', theme);
  toast(next === 'snow' ? 'Đã bật tuyết rơi ❄️' : 'Đã tắt tuyết rơi');
  if (store.authed) await api.put('/settings/theme', { effect: next });
}

async function init() {
  $('#menu-btn').innerHTML = String(icon('menu'));
  $('#menu-btn').onclick = () => document.body.classList.toggle('menu-open');
  $('#scrim').onclick = () => document.body.classList.remove('menu-open');
  $('#snow-toggle').onclick = toggleSnow;
  $('#snow-toggle-m').onclick = toggleSnow;
  $('#mode-toggle').onclick = toggleMode;
  $('#mode-toggle-m').onclick = toggleMode;
  $('#auth-btn').onclick = () => (store.authed ? logout() : showLogin());
  window.addEventListener('hashchange', () => { route(); window.scrollTo({ top: 0 }); });
  window.addEventListener('api-error', (e) => {
    toast(e.detail.message, 'err');
    if (e.detail.status === 401 && store.authed) loadState();
  });
  await loadState();
  await route();
  if (!store.hasPassword) showSetup();
}

init();
