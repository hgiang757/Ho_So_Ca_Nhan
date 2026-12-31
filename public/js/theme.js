// Hệ thống chủ đề: màu sắc, phông chữ, hình nền, hiệu ứng
export const PRESETS = {
  modern:  { name: 'Hiện đại',      emoji: '✨', accent: '#6366f1', accent2: '#ec4899', mode: 'light', light: '#f5f6fb', dark: '#0f1117' },
  lux:     { name: 'Sang trọng',    emoji: '🖤', accent: '#d4a44c', accent2: '#f5d79e', mode: 'dark',  light: '#f7f4ee', dark: '#0c0b09' },
  pastel:  { name: 'Tươi sáng',     emoji: '🍭', accent: '#ec4899', accent2: '#8b5cf6', mode: 'light', light: '#fff5fb', dark: '#1a1020' },
  tet:     { name: 'Tết rực rỡ',    emoji: '🧧', accent: '#dc2626', accent2: '#f59e0b', mode: 'light', light: '#fff8f0', dark: '#1a0c0a', effect: 'mai' },
  ocean:   { name: 'Đại dương',     emoji: '🌊', accent: '#0ea5e9', accent2: '#14b8a6', mode: 'light', light: '#f2f9fd', dark: '#07141c' },
  forest:  { name: 'Rừng xanh',     emoji: '🌿', accent: '#16a34a', accent2: '#84cc16', mode: 'light', light: '#f3faf4', dark: '#08130b' },
  sunset:  { name: 'Hoàng hôn',     emoji: '🌅', accent: '#f97316', accent2: '#e11d48', mode: 'light', light: '#fff7f2', dark: '#1a0f0a' },
  mono:    { name: 'Tối giản',      emoji: '⚫', accent: '#111827', accent2: '#6b7280', mode: 'light', light: '#fafafa', dark: '#0a0a0a', darkAccent: '#f3f4f6' },
};

export const FONTS = ['Be Vietnam Pro', 'Inter', 'Nunito', 'Montserrat', 'Quicksand', 'Roboto Slab', 'Lora', 'Playfair Display', 'Dancing Script'];

export const BACKGROUNDS = [
  ['plain', 'Trơn'], ['gradient', 'Loang màu'], ['dots', 'Chấm bi'], ['grid', 'Kẻ ô'], ['waves', 'Sóng'], ['image', 'Ảnh của tôi'],
];
export const EFFECTS = [
  ['none', 'Không'], ['snow', '❄️ Tuyết rơi'], ['mai', '🌼 Hoa mai'], ['dao', '🌸 Hoa đào'],
  ['confetti', '🎉 Pháo giấy'], ['stars', '⭐ Sao lấp lánh'], ['fireworks', '🎆 Pháo hoa'],
];

const mq = window.matchMedia('(prefers-color-scheme: dark)');
let current = null;

export function isDark(theme = current) {
  if (!theme) return false;
  const mode = theme.mode === 'auto' ? (PRESETS[theme.preset]?.mode === 'dark' ? 'dark' : mq.matches ? 'dark' : 'light') : theme.mode;
  return mode === 'dark';
}

export function applyTheme(theme) {
  current = theme;
  const p = PRESETS[theme.preset] || PRESETS.modern;
  const dark = isDark(theme);
  const root = document.documentElement;
  root.dataset.theme = dark ? 'dark' : 'light';
  root.dataset.preset = theme.preset;
  let accent = theme.accent || p.accent;
  if (dark && !theme.accent && p.darkAccent) accent = p.darkAccent;
  root.style.setProperty('--accent', accent);
  root.style.setProperty('--accent-2', theme.accent ? `color-mix(in oklab, ${accent} 55%, ${p.accent2})` : p.accent2);
  root.style.setProperty('--bg', dark ? p.dark : p.light);
  root.style.setProperty('--radius', `${theme.radius ?? 16}px`);
  root.style.setProperty('--font', `'${theme.font}', system-ui, -apple-system, 'Segoe UI', sans-serif`);
  root.style.fontSize = `${theme.fontSize || 16}px`;
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? p.dark : p.light);

  // phông chữ Google
  const fam = (theme.font || 'Be Vietnam Pro').replace(/ /g, '+');
  const href = `https://fonts.googleapis.com/css2?family=${fam}:wght@400;500;600;700;800&display=swap`;
  const link = document.getElementById('font-link');
  if (link.href !== href) link.href = href;

  // hình nền
  const bg = document.getElementById('bg-layer');
  bg.className = `bg-${theme.background || 'plain'}`;
  bg.style.backgroundImage = theme.background === 'image' && theme.bgImage ? `url('${theme.bgImage}')` : '';

  startEffect(theme.effect || 'none');
}
mq.addEventListener('change', () => current && current.mode === 'auto' && applyTheme(current));

// ---------- Hiệu ứng hạt trên canvas ----------
let raf = null; let particles = []; let fxName = 'none';
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function startEffect(name) {
  if (name === fxName) return;
  fxName = name;
  cancelAnimationFrame(raf);
  const canvas = document.getElementById('fx-canvas');
  const ctx = canvas.getContext('2d');
  const resize = () => {
    canvas.width = innerWidth; canvas.height = innerHeight;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  };
  resize();
  window.onresize = resize;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  particles = [];
  if (name === 'none' || reduce) return;

  const W = () => innerWidth, H = () => innerHeight;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const count = { snow: 75, mai: 26, dao: 26, confetti: 60, stars: 60, fireworks: 0 }[name] ?? 40;
  const colors = ['#f43f5e', '#f59e0b', '#22c55e', '#3b82f6', '#a855f7', '#ec4899', '#facc15'];
  const make = (initial) => {
    const flake = name === 'snow' && Math.random() < 0.25;
    return {
      x: rnd(0, W()), y: initial ? rnd(-H(), H()) : rnd(-60, -10),
      r: name === 'snow' ? (flake ? rnd(4.5, 7.5) : rnd(1.4, 3.6)) : rnd(10, 20),
      vy: name === 'snow' ? (flake ? rnd(0.8, 1.8) : rnd(0.45, 1.35)) : rnd(0.6, 1.6),
      vx: rnd(-0.35, 0.45), rot: rnd(0, Math.PI * 2), vr: rnd(-0.025, 0.025), sway: rnd(0, Math.PI * 2),
      a: name === 'snow' ? rnd(0.45, 0.92) : 0.9, flake,
      c: colors[(Math.random() * colors.length) | 0], tw: rnd(0, Math.PI * 2),
    };
  };
  if (name === 'stars') for (let i = 0; i < count; i++) particles.push({ x: rnd(0, W()), y: rnd(0, H()), r: rnd(0.6, 2), tw: rnd(0, 6.28), s: rnd(0.01, 0.04) });
  else for (let i = 0; i < count; i++) particles.push(make(true));

  let sparks = []; let lastBurst = 0; let lastFrame = 0;
  const glyph = { mai: '🌼', dao: '🌸' }[name];

  const frame = (t) => {
    raf = requestAnimationFrame(frame);
    if (document.hidden || t - lastFrame < 32) return; // ~30fps & tạm dừng khi ẩn tab
    lastFrame = t;
    ctx.clearRect(0, 0, W(), H());
    if (name === 'stars') {
      const dark = document.documentElement.dataset.theme === 'dark';
      for (const p of particles) {
        p.tw += p.s;
        ctx.globalAlpha = 0.25 + Math.abs(Math.sin(p.tw)) * 0.75;
        ctx.fillStyle = dark ? '#fff' : getComputedStyle(document.documentElement).getPropertyValue('--accent');
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.28); ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else if (name === 'fireworks') {
      if (t - lastBurst > rnd(900, 1800)) {
        lastBurst = t;
        const cx = rnd(W() * 0.15, W() * 0.85), cy = rnd(H() * 0.1, H() * 0.45), c = colors[(Math.random() * colors.length) | 0];
        for (let i = 0; i < 60; i++) {
          const a = (i / 60) * 6.28, sp = rnd(1.5, 4);
          sparks.push({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, c });
        }
      }
      sparks = sparks.filter((s) => s.life > 0);
      for (const s of sparks) {
        s.x += s.vx; s.y += s.vy; s.vy += 0.04; s.vx *= 0.985; s.vy *= 0.985; s.life -= 0.012;
        ctx.globalAlpha = Math.max(0, s.life); ctx.fillStyle = s.c;
        ctx.beginPath(); ctx.arc(s.x, s.y, 2, 0, 6.28); ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else {
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.sway += 0.02; p.y += p.vy; p.x += p.vx + Math.sin(p.sway) * 0.5; p.rot += p.vr;
        if (p.y > H() + 30) particles[i] = make(false);
        if (p.x > W() + 20) p.x = -20;
        if (p.x < -20) p.x = W() + 20;
        if (name === 'snow') {
          const dark = document.documentElement.dataset.theme === 'dark';
          ctx.globalAlpha = p.a;
          ctx.fillStyle = dark ? '#ffffff' : '#93c5fd';
          ctx.strokeStyle = dark ? '#e0f2fe' : '#60a5fa';
          if (p.flake) {
            ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.lineWidth = 1.2;
            ctx.beginPath();
            for (let k = 0; k < 3; k++) {
              const ang = (k * Math.PI) / 3;
              const dx = Math.cos(ang) * p.r, dy = Math.sin(ang) * p.r;
              ctx.moveTo(-dx, -dy); ctx.lineTo(dx, dy);
            }
            ctx.stroke(); ctx.restore();
          } else {
            ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.28); ctx.fill();
          }
        } else if (name === 'confetti') {
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.c; ctx.globalAlpha = 0.9;
          ctx.fillRect(-4, -2, 8, 4 + Math.abs(Math.sin(p.sway)) * 4); ctx.restore();
        } else {
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.globalAlpha = 0.9;
          ctx.font = `${p.r}px serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(glyph, 0, 0); ctx.restore();
        }
      }
      ctx.globalAlpha = 1;
    }
  };
  raf = requestAnimationFrame(frame);
}

// Bắn pháo giấy một lần (khi hoàn thành mục tiêu / thói quen)
export function celebrate() {
  if (reduce) return;
  const c = document.createElement('canvas');
  c.className = 'celebrate'; c.width = innerWidth; c.height = innerHeight;
  document.body.append(c);
  const ctx = c.getContext('2d');
  const colors = ['#f43f5e', '#f59e0b', '#22c55e', '#3b82f6', '#a855f7', '#ec4899', '#facc15'];
  const ps = Array.from({ length: 140 }, () => ({
    x: innerWidth / 2, y: innerHeight * 0.6, vx: (Math.random() - 0.5) * 16, vy: -Math.random() * 16 - 4,
    r: Math.random() * 6.28, c: colors[(Math.random() * colors.length) | 0], life: 1,
  }));
  const tick = () => {
    ctx.clearRect(0, 0, c.width, c.height);
    let alive = false;
    for (const p of ps) {
      p.x += p.vx; p.y += p.vy; p.vy += 0.35; p.vx *= 0.99; p.r += 0.1; p.life -= 0.008;
      if (p.life > 0 && p.y < c.height + 20) alive = true;
      ctx.save(); ctx.globalAlpha = Math.max(0, p.life); ctx.translate(p.x, p.y); ctx.rotate(p.r);
      ctx.fillStyle = p.c; ctx.fillRect(-5, -3, 10, 6); ctx.restore();
    }
    if (alive) requestAnimationFrame(tick); else c.remove();
  };
  tick();
}
