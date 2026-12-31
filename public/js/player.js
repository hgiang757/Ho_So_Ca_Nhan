// Trình phát nhạc nổi ở cuối trang (nghe xuyên suốt khi chuyển trang)
import { html, icon, $, toast } from './ui.js';

const audio = new Audio();
audio.preload = 'metadata';

const state = {
  queue: [],
  index: -1,
  loop: false,
  shuffle: false,
};

let bar = null;
const listeners = new Set();

export const playerState = () => ({
  track: state.queue[state.index] || null,
  playing: !audio.paused && !!state.queue[state.index],
  loop: state.loop,
  shuffle: state.shuffle,
});

export function onPlayerChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function notify() {
  renderBar();
  listeners.forEach((fn) => fn(playerState()));
}

function fmtTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function ensureBar() {
  if (bar) return bar;
  bar = document.createElement('div');
  bar.id = 'player-bar';
  bar.className = 'player-bar hidden';
  bar.innerHTML = String(html`
    <div class="player-info">
      <div class="player-cover" id="pl-cover">🎵</div>
      <div class="player-meta">
        <strong id="pl-title">—</strong>
        <small id="pl-artist" class="muted"></small>
      </div>
    </div>
    <div class="player-center">
      <div class="player-controls">
        <button class="btn ghost icon-only sm" id="pl-shuffle" title="Phát ngẫu nhiên">${icon('shuffle', 16)}</button>
        <button class="btn ghost icon-only sm" id="pl-prev" title="Bài trước">${icon('prev', 18)}</button>
        <button class="btn primary icon-only" id="pl-toggle" title="Phát / Tạm dừng">${icon('play', 18)}</button>
        <button class="btn ghost icon-only sm" id="pl-next" title="Bài tiếp">${icon('next', 18)}</button>
        <button class="btn ghost icon-only sm" id="pl-loop" title="Lặp lại bài này">${icon('repeat', 16)}</button>
      </div>
      <div class="player-seek">
        <span id="pl-cur">0:00</span>
        <input type="range" id="pl-range" min="0" max="100" value="0" step="0.1" aria-label="Tua nhạc" />
        <span id="pl-dur">0:00</span>
      </div>
    </div>
    <div class="player-right">
      ${icon('volume', 16)}
      <input type="range" id="pl-vol" min="0" max="1" step="0.02" value="0.9" aria-label="Âm lượng" />
      <button class="btn ghost icon-only sm" id="pl-close" title="Đóng trình phát">${icon('x', 16)}</button>
    </div>
  `);
  document.body.append(bar);

  $('#pl-toggle', bar).onclick = togglePlay;
  $('#pl-prev', bar).onclick = () => step(-1);
  $('#pl-next', bar).onclick = () => step(1);
  $('#pl-loop', bar).onclick = () => { state.loop = !state.loop; audio.loop = state.loop; notify(); };
  $('#pl-shuffle', bar).onclick = () => { state.shuffle = !state.shuffle; notify(); };
  $('#pl-close', bar).onclick = stopPlayer;
  $('#pl-vol', bar).oninput = (e) => { audio.volume = Number(e.target.value); };
  $('#pl-range', bar).oninput = (e) => {
    if (Number.isFinite(audio.duration) && audio.duration > 0) {
      audio.currentTime = (Number(e.target.value) / 100) * audio.duration;
    }
  };
  return bar;
}

function renderBar() {
  const track = state.queue[state.index];
  if (!track) {
    bar?.classList.add('hidden');
    document.body.classList.remove('has-player');
    return;
  }
  const el = ensureBar();
  el.classList.remove('hidden');
  document.body.classList.add('has-player');
  const cov = $('#pl-cover', el);
  cov.style.backgroundImage = track.cover ? `url('${track.cover}')` : '';
  cov.textContent = track.cover ? '' : '🎵';
  $('#pl-title', el).textContent = track.title;
  $('#pl-artist', el).textContent = track.artist || track.album || 'Kho nhạc cá nhân';
  $('#pl-toggle', el).innerHTML = String(icon(audio.paused ? 'play' : 'pause', 18));
  $('#pl-loop', el).classList.toggle('active-ctl', state.loop);
  $('#pl-shuffle', el).classList.toggle('active-ctl', state.shuffle);
}

audio.addEventListener('timeupdate', () => {
  if (!bar || bar.classList.contains('hidden')) return;
  const dur = audio.duration || 0;
  $('#pl-cur', bar).textContent = fmtTime(audio.currentTime);
  $('#pl-dur', bar).textContent = fmtTime(dur);
  if (dur > 0) $('#pl-range', bar).value = String((audio.currentTime / dur) * 100);
});
audio.addEventListener('play', notify);
audio.addEventListener('pause', notify);
audio.addEventListener('ended', () => {
  if (state.loop) return;
  step(1);
});
audio.addEventListener('error', () => {
  if (state.queue[state.index]) toast('Không phát được bài này (kiểm tra lại file hoặc đường link)', 'err');
  notify();
});

export function playTrack(queue, index) {
  const target = queue[index];
  if (!target) return;
  const cur = state.queue[state.index];
  state.queue = [...queue];
  state.index = index;
  if (cur && cur.id === target.id && audio.src) {
    togglePlay();
    return;
  }
  audio.src = target.url;
  audio.currentTime = 0;
  audio.play().catch(() => {});
  notify();
}

export function togglePlay() {
  if (!state.queue[state.index]) return;
  if (audio.paused) audio.play().catch(() => {});
  else audio.pause();
}

export function step(dir) {
  if (!state.queue.length) return;
  if (state.shuffle && state.queue.length > 1) {
    let next = state.index;
    while (next === state.index) next = Math.floor(Math.random() * state.queue.length);
    state.index = next;
  } else {
    state.index = (state.index + dir + state.queue.length) % state.queue.length;
  }
  audio.src = state.queue[state.index].url;
  audio.currentTime = 0;
  audio.play().catch(() => {});
  notify();
}

export function stopPlayer() {
  audio.pause();
  audio.removeAttribute('src');
  state.queue = [];
  state.index = -1;
  notify();
}

export function syncQueue(tracks) {
  const cur = state.queue[state.index];
  if (!cur) return;
  const updated = tracks.find((t) => t.id === cur.id);
  if (!updated) return stopPlayer();
  state.queue = [...tracks];
  state.index = tracks.findIndex((t) => t.id === cur.id);
  notify();
}
