// Trang chủ: hồ sơ cá nhân
import { api } from '../api.js';
import { html, icon, $, openForm, toast, fmtDate, age, ymd, emptyState, safeUrl } from '../ui.js';
import { store, updateStore, canSee, year, avatarFallback } from '../app.js';

const SOCIALS = {
  facebook: ['Facebook', '📘'], instagram: ['Instagram', '📸'], tiktok: ['TikTok', '🎵'],
  youtube: ['YouTube', '▶️'], github: ['GitHub', '🐙'], linkedin: ['LinkedIn', '💼'],
};

const PROFILE_FIELDS = [
  { name: 'avatar', label: 'Ảnh đại diện', type: 'image', round: true },
  { name: 'cover', label: 'Ảnh bìa', type: 'image' },
  { name: 'fullName', label: 'Họ và tên', required: true },
  { name: 'nickname', label: 'Biệt danh' },
  { name: 'tagline', label: 'Câu giới thiệu ngắn', full: true, placeholder: 'VD: Sinh viên năm 3 · Yêu công nghệ & du lịch' },
  { name: 'birthday', label: 'Ngày sinh', type: 'date' },
  { name: 'job', label: 'Nghề nghiệp / Trường học' },
  { name: 'birthplace', label: 'Nơi sinh', placeholder: 'VD: Bệnh viện Từ Dũ, TP.HCM' },
  { name: 'hometown', label: 'Quê quán', placeholder: 'VD: Nam Định' },
  { name: 'address', label: 'Nơi ở hiện tại', full: true, placeholder: 'VD: Quận 7, TP. Hồ Chí Minh' },
  { name: 'email', label: 'Email', type: 'email' },
  { name: 'phone', label: 'Số điện thoại', type: 'tel' },
  { name: 'website', label: 'Website', type: 'url', full: true, placeholder: 'https://...' },
  { name: 'bio', label: 'Giới thiệu bản thân', type: 'textarea', rows: 5 },
  { name: 'motto', label: 'Châm ngôn sống', full: true },
  ...Object.entries(SOCIALS).map(([k, [label]]) => ({ name: `s_${k}`, label, type: 'url', placeholder: `Link ${label}` })),
];

function editProfile(refresh) {
  const p = store.profile;
  const values = { ...p };
  for (const k of Object.keys(SOCIALS)) values[`s_${k}`] = p.socials?.[k] || '';
  openForm({
    title: 'Chỉnh sửa hồ sơ', fields: PROFILE_FIELDS, values, wide: true,
    onSubmit: async (v) => {
      const socials = {};
      for (const k of Object.keys(SOCIALS)) { socials[k] = v[`s_${k}`]; delete v[`s_${k}`]; }
      const saved = await api.put('/settings/profile', { ...v, socials });
      updateStore('profile', saved);
      toast('Đã lưu hồ sơ ✨');
      refresh();
    },
  });
}

async function loadStats() {
  const safe = (url, section) => (canSee(section) ? api.get(url, { silent: true }).catch(() => null) : Promise.resolve(null));
  const today = ymd();
  const [skills, exps, albums, tracks, goals, steps, habits, logs, journal] = await Promise.all([
    safe('/skills', 'skills'), safe('/experiences', 'experience'), safe('/albums', 'gallery'), safe('/tracks', 'music'),
    safe('/goals', 'goals'), safe('/goal_steps', 'goals'), safe('/habits', 'discipline'),
    safe(`/habit_logs?from=${today}&to=${today}`, 'discipline'), safe('/journal', 'journal'),
  ]);
  return { skills, exps, albums, tracks, goals, steps, habits, logs, journal };
}

export async function render(main, { refresh }) {
  const p = store.profile;
  const y = year();
  const now = new Date();
  const start = new Date(y, 0, 1), end = new Date(y + 1, 0, 1);
  const yearPct = Math.max(0, Math.min(100, ((now - start) / (end - start)) * 100));
  const daysToNew = Math.ceil((start - now) / 86400000);
  const s = await loadStats();
  const a = age(p.birthday);

  const info = [
    ['cake', 'Ngày sinh', p.birthday ? `${fmtDate(p.birthday)}${a != null ? ` (${a} tuổi)` : ''}` : ''],
    ['map', 'Nơi sinh', p.birthplace],
    ['home2', 'Quê quán', p.hometown],
    ['home', 'Nơi ở hiện tại', p.address],
    ['briefcase', 'Nghề nghiệp', p.job],
    ['mail', 'Email', p.email, p.email && `mailto:${p.email}`],
    ['phone', 'Điện thoại', p.phone, p.phone && `tel:${p.phone}`],
    ['globe', 'Website', p.website, safeUrl(p.website)],
  ].filter((i) => i[2]);

  const socials = Object.entries(p.socials || {}).filter(([, v]) => v);
  const goalsActive = s.goals?.filter((g) => g.status !== 'done') || [];
  const goalPct = (g) => { const st = s.steps?.filter((x) => x.goal_id === g.id) || []; return st.length ? Math.round(st.filter((x) => x.done).length / st.length * 100) : 0; };
  const photoCount = s.albums?.reduce((n, al) => n + al.photo_count, 0) ?? 0;

  main.innerHTML = String(html`
    <section class="hero">
      <div class="hero-cover" style="${p.cover ? `background-image:url('${p.cover}')` : ''}"><div class="hero-year">${y}</div></div>
      <div class="hero-body">
        <img class="hero-avatar" src="${p.avatar || avatarFallback(p.fullName)}" alt="Ảnh đại diện" />
        <div class="hero-info">
          <h1>${p.fullName} ${p.nickname ? html`<span class="nick">(${p.nickname})</span>` : ''}</h1>
          ${p.tagline ? html`<p class="tagline">${p.tagline}</p>` : ''}
          ${socials.length ? html`<div class="socials">${socials.map(([k, v]) => html`<a href="${safeUrl(v)}" target="_blank" rel="noopener">${SOCIALS[k]?.[1]} ${SOCIALS[k]?.[0] || k}</a>`)}</div>` : ''}
        </div>
        ${store.authed ? html`<div class="hero-actions"><button class="btn primary" id="edit-profile">${icon('edit', 16)} Sửa hồ sơ</button></div>` : ''}
      </div>
    </section>

    <div class="profile-grid">
      <div class="stack">
        <div class="card">
          <h3 class="row">${icon('user')} Giới thiệu</h3>
          <p class="bio">${p.bio || 'Chưa có lời giới thiệu.'}</p>
        </div>
        ${p.motto ? html`<div class="motto">${p.motto}</div>` : ''}
        <div class="card">
          <h3 class="row">${icon('sparkles')} Năm ${y}</h3>
          ${daysToNew > 0
            ? html`<p>Còn <b>${daysToNew}</b> ngày nữa là bước sang năm ${y}. Sẵn sàng chưa? 🎆</p>`
            : html`<div class="year-bar"><div class="progress"><span style="--p:${yearPct.toFixed(1)}%"></span></div><b>${yearPct.toFixed(1)}%</b></div>
                   <p class="muted" style="margin-top:8px">Đã đi qua ${Math.floor((now - start) / 86400000)} ngày, còn ${Math.ceil((end - now) / 86400000)} ngày để biến mục tiêu thành hiện thực.</p>`}
        </div>
      </div>
      <div class="card">
        <h3 class="row">${icon('map')} Thông tin cá nhân</h3>
        ${info.length ? html`<div class="info-list">${info.map(([ic, label, v, href]) => html`
          <div class="info-item"><span class="ic-box">${icon(ic, 18)}</span>
            <div><small>${label}</small><b>${href ? html`<a href="${href}" target="_blank" rel="noopener">${v}</a>` : v}</b></div></div>`)}
        </div>` : emptyState('📝', 'Chưa có thông tin', store.authed ? 'Bấm "Sửa hồ sơ" để thêm ngày sinh, nơi sinh, nơi ở...' : '')}
      </div>
    </div>

    <h2 class="section-title">${icon('flame')} Tổng quan</h2>
    <div class="stats">
      ${s.skills ? html`<a class="stat" href="#/skills"><div class="emo">⭐</div><div class="num">${s.skills.length}</div><div class="lbl">Kỹ năng</div></a>` : ''}
      ${s.exps ? html`<a class="stat" href="#/experience"><div class="emo">💼</div><div class="num">${s.exps.length}</div><div class="lbl">Kinh nghiệm</div></a>` : ''}
      ${s.albums ? html`<a class="stat" href="#/gallery"><div class="emo">📸</div><div class="num">${photoCount}</div><div class="lbl">Ảnh trong ${s.albums.length} album</div></a>` : ''}
      ${s.tracks ? html`<a class="stat" href="#/music"><div class="emo">🎵</div><div class="num">${s.tracks.length}</div><div class="lbl">Bài hát trong kho nhạc</div></a>` : ''}
      ${s.goals ? html`<a class="stat" href="#/goals"><div class="emo">🎯</div><div class="num">${s.goals.filter((g) => g.status === 'done').length}/${s.goals.length}</div><div class="lbl">Mục tiêu hoàn thành</div></a>` : ''}
      ${s.habits ? html`<a class="stat" href="#/discipline"><div class="emo">🔥</div><div class="num">${s.logs.length}/${s.habits.length}</div><div class="lbl">Thói quen hôm nay</div></a>` : ''}
      ${s.journal ? html`<a class="stat" href="#/journal"><div class="emo">📖</div><div class="num">${s.journal.length}</div><div class="lbl">Trang nhật ký & bài học</div></a>` : ''}
    </div>

    ${goalsActive.length ? html`
      <h2 class="section-title">${icon('target')} Mục tiêu đang theo đuổi</h2>
      <div class="grid cols-3">${goalsActive.slice(0, 3).map((g) => html`
        <a class="card hover row" href="#/goals" style="text-decoration:none;color:inherit;--c:${g.color || 'var(--accent)'};flex-wrap:nowrap">
          <div class="ring" style="--p:${goalPct(g)}"><span>${goalPct(g)}%</span></div>
          <div style="min-width:0"><b>${g.icon} ${g.title}</b><div class="muted" style="font-size:.85rem">${g.deadline ? `Hạn: ${fmtDate(g.deadline)}` : g.category}</div></div>
        </a>`)}</div>` : ''}

    ${s.skills?.length ? html`
      <h2 class="section-title">${icon('star')} Kỹ năng nổi bật</h2>
      <div class="card stack">${[...s.skills].sort((a1, b) => b.level - a1.level).slice(0, 5).map((k) => html`
        <div><div class="row" style="justify-content:space-between"><b>${k.icon} ${k.name}</b><span class="muted">${k.level}%</span></div>
        <div class="progress"><span style="--p:${k.level}%"></span></div></div>`)}</div>` : ''}
  `);

  $('#edit-profile')?.addEventListener('click', () => editProfile(refresh));
}
