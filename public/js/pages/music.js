// Kho nhạc lưu trữ: tải file nhạc, thêm bằng link, phát nhạc liên tục
import { api } from '../api.js';
import { html, icon, $, $$, openForm, toast, emptyState, debounce, safeUrl } from '../ui.js';
import { store } from '../app.js';
import { playTrack, playerState, onPlayerChange, syncQueue } from '../player.js';

const ALBUMS = ['Chill', 'Tập trung', 'Vui vẻ', 'Buồn', 'Tập thể dục', 'Yêu thích', 'Nhạc Việt', 'Nhạc US-UK', 'Lo-fi'];

const trackFields = (isEdit) => [
  { name: 'title', label: 'Tên bài hát', required: true, placeholder: 'VD: Lạc Trôi' },
  { name: 'artist', label: 'Ca sĩ / Nghệ sĩ', placeholder: 'VD: Sơn Tùng M-TP' },
  { name: 'album', label: 'Danh sách phát / Thể loại', list: ALBUMS, placeholder: 'VD: Chill, Tập trung...' },
  { name: 'favorite', label: '', type: 'checkbox', text: 'Đánh dấu yêu thích ❤️' },
  { name: 'url', label: 'Đường link file nhạc (.mp3, .m4a, .wav, .ogg)', required: true, full: true, placeholder: isEdit ? '' : 'https://.../bai-hat.mp3', hint: 'Hoặc dùng nút "Tải nhạc từ máy" để tự tải file lên.' },
  { name: 'cover', label: 'Ảnh bìa bài hát (không bắt buộc)', type: 'image', round: true },
  { name: 'note', label: 'Cảm nhận / Kỷ niệm / Lời hay', type: 'textarea', rows: 3 },
];

// Tự tách "Ca sĩ - Tên bài.mp3" thành { artist, title }
function parseFilename(name) {
  const base = name.replace(/\.[^.]+$/, '').replace(/_/g, ' ').trim();
  const parts = base.split(/\s+[-–—]\s+/);
  if (parts.length >= 2) return { artist: parts[0].trim(), title: parts.slice(1).join(' - ').trim() };
  return { artist: '', title: base || 'Bài hát chưa đặt tên' };
}

let filter = 'all';
let query = '';
let unsub = null;

export async function render(main, ctx) {
  const tracks = await api.get('/tracks');
  syncQueue(tracks);
  const rerender = () => render(main, ctx);

  const albums = [...new Set(tracks.map((t) => t.album).filter(Boolean))];
  const favCount = tracks.filter((t) => t.favorite).length;
  const q = query.toLowerCase();
  const shown = tracks.filter((t) => {
    if (filter === 'fav' && !t.favorite) return false;
    if (filter !== 'all' && filter !== 'fav' && t.album !== filter) return false;
    if (q && !`${t.title} ${t.artist} ${t.album} ${t.note}`.toLowerCase().includes(q)) return false;
    return true;
  });

  const ps = playerState();

  main.innerHTML = String(html`
    <div class="page-head">
      <div><h1>🎵 Kho nhạc</h1><p>${tracks.length} bài hát${favCount ? ` · ${favCount} yêu thích` : ''} · phát liên tục khi lướt trang</p></div>
      ${store.authed ? html`<div class="row">
        <button class="btn" id="add-link">${icon('plus', 18)} Thêm link nhạc</button>
        <label class="btn primary">${icon('upload', 18)} Tải nhạc từ máy<input type="file" id="audio-in" accept="audio/*,.mp3,.m4a,.wav,.ogg,.flac,.aac" multiple hidden /></label>
      </div>` : ''}
    </div>

    ${store.authed ? html`<div class="dropzone" id="audio-drop">${icon('music', 28)}<div><b>Kéo & thả file nhạc vào đây</b> hoặc bấm để chọn (MP3, M4A, WAV, OGG, FLAC · tối đa 35MB/bài)</div><div id="audio-status" class="muted"></div></div>` : ''}

    ${tracks.length ? html`
      <div class="journal-tools">
        <div class="tabs">
          <button data-f="all" class="${filter === 'all' ? 'active' : ''}">Tất cả (${tracks.length})</button>
          ${favCount ? html`<button data-f="fav" class="${filter === 'fav' ? 'active' : ''}">❤️ Yêu thích (${favCount})</button>` : ''}
          ${albums.map((a) => html`<button data-f="${a}" class="${filter === a ? 'active' : ''}">${a} (${tracks.filter((t) => t.album === a).length})</button>`)}
        </div>
        <div class="search-box">${icon('search', 18)}<input type="search" id="mq" placeholder="Tìm tên bài, ca sĩ..." value="${query}" /></div>
      </div>

      ${shown.length ? html`<div class="track-list">${shown.map((t, i) => {
        const isCur = ps.track?.id === t.id;
        const isPlaying = isCur && ps.playing;
        return html`<div class="card track ${isCur ? 'playing' : ''}" data-track="${t.id}" data-idx="${i}">
          <button class="track-play" data-play="${i}" aria-label="${isPlaying ? 'Tạm dừng' : 'Phát'}">
            ${t.cover ? html`<img src="${t.cover}" alt="" />` : html`<span class="track-emo">🎵</span>`}
            <span class="track-ov">${isPlaying ? icon('pause', 18) : icon('play', 18)}</span>
          </button>
          <div class="track-info" data-play="${i}">
            <div class="row" style="gap:8px">
              <strong>${t.title}</strong>
              ${isPlaying ? html`<span class="eq" aria-hidden="true"><i></i><i></i><i></i></span>` : ''}
            </div>
            <div class="muted track-sub">
              ${t.artist || 'Không rõ ca sĩ'}
              ${t.album ? html` · <span class="chip gray" style="padding:1px 8px;font-size:.74rem">${t.album}</span>` : ''}
            </div>
            ${t.note ? html`<div class="track-note">${t.note}</div>` : ''}
          </div>
          <div class="track-actions">
            ${store.authed ? html`<button class="btn ghost icon-only sm fav-btn ${t.favorite ? 'on' : ''}" data-fav="${t.id}" title="Yêu thích">${icon('heart', 17)}</button>` : (t.favorite ? html`<span class="fav-btn on" style="padding:6px">${icon('heart', 17)}</span>` : '')}
            <a class="btn ghost icon-only sm" href="${safeUrl(t.url)}" download title="Tải về">${icon('download', 16)}</a>
            ${store.authed ? html`<button class="btn ghost icon-only sm" data-edit="${t.id}" title="Sửa">${icon('edit', 16)}</button>` : ''}
          </div>
        </div>`;
      })}</div>` : emptyState('🔍', 'Không tìm thấy bài hát nào', 'Thử từ khóa hoặc danh sách phát khác nhé.')}`
    : emptyState('🎧', 'Kho nhạc đang trống', store.authed ? 'Tải lên những bài hát yêu thích của bạn hoặc dán link nhạc trực tiếp.' : 'Chưa có bài hát nào trong kho nhạc.')}
  `);

  // đồng bộ trạng thái đang phát khi bấm ở thanh player phía dưới
  unsub?.();
  unsub = onPlayerChange((st) => {
    $$('.track', main).forEach((row) => {
      const id = Number(row.dataset.track);
      const isCur = st.track?.id === id;
      const isPlaying = isCur && st.playing;
      row.classList.toggle('playing', isCur);
      const ov = $('.track-ov', row);
      if (ov) ov.innerHTML = String(isPlaying ? icon('pause', 18) : icon('play', 18));
      const eq = $('.eq', row);
      if (isPlaying && !eq) $('.track-info .row', row)?.insertAdjacentHTML('beforeend', '<span class="eq" aria-hidden="true"><i></i><i></i><i></i></span>');
      if (!isPlaying && eq) eq.remove();
    });
  });

  $$('[data-f]', main).forEach((b) => b.addEventListener('click', () => { filter = b.dataset.f; rerender(); }));
  $('#mq', main)?.addEventListener('input', debounce(async (e) => {
    query = e.target.value; await rerender();
    const inp = $('#mq'); if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
  }, 250));
  $$('[data-play]', main).forEach((el) => el.addEventListener('click', () => playTrack(shown, Number(el.dataset.play))));

  if (!store.authed) return;

  $('#add-link').addEventListener('click', () => openForm({
    title: 'Thêm bài hát bằng link', fields: trackFields(false), values: { album: filter !== 'all' && filter !== 'fav' ? filter : '' }, wide: true,
    onSubmit: async (v) => {
      v.url = safeUrl(v.url);
      await api.post('/tracks', v);
      toast('Đã thêm bài hát 🎵'); rerender();
    },
  }));

  $$('[data-fav]', main).forEach((b) => b.addEventListener('click', async () => {
    const t = tracks.find((x) => x.id === Number(b.dataset.fav));
    await api.put(`/tracks/${t.id}`, { favorite: t.favorite ? 0 : 1 });
    rerender();
  }));

  $$('[data-edit]', main).forEach((b) => b.addEventListener('click', () => {
    const t = tracks.find((x) => x.id === Number(b.dataset.edit));
    openForm({
      title: 'Sửa thông tin bài hát', fields: trackFields(true), values: t, wide: true,
      onSubmit: async (v) => { await api.put(`/tracks/${t.id}`, v); toast('Đã lưu'); rerender(); },
      onDelete: async () => { await api.del(`/tracks/${t.id}`); toast('Đã xóa bài hát'); rerender(); },
    });
  }));

  const uploadAudio = async (files) => {
    const audioExts = /\.(mp3|m4a|wav|ogg|flac|aac|webm)$/i;
    files = [...files].filter((f) => f.type.startsWith('audio/') || audioExts.test(f.name));
    if (!files.length) return toast('Vui lòng chọn file nhạc (MP3, M4A, WAV, OGG, FLAC)', 'err');
    const st = $('#audio-status');
    let done = 0;
    const defaultAlbum = filter !== 'all' && filter !== 'fav' ? filter : '';
    for (const f of files) {
      st.textContent = `Đang tải ${done + 1}/${files.length}: ${f.name}...`;
      try {
        let blob = f;
        // Đảm bảo luôn có Content-Type audio hợp lệ nếu trình duyệt để trống
        if (!f.type) {
          const ext = f.name.split('.').pop().toLowerCase();
          const map = { mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', ogg: 'audio/ogg', flac: 'audio/flac', aac: 'audio/aac', webm: 'audio/webm' };
          blob = new Blob([f], { type: map[ext] || 'audio/mpeg' });
        }
        const url = await api.upload(blob);
        const { artist, title } = parseFilename(f.name);
        await api.post('/tracks', { title, artist, album: defaultAlbum, url });
        done++;
      } catch { /* lỗi đã được báo */ }
    }
    if (done) toast(`Đã tải lên ${done} bài hát 🎵`);
    rerender();
  };

  $('#audio-in').addEventListener('change', (e) => uploadAudio(e.target.files));
  const drop = $('#audio-drop');
  drop.addEventListener('click', () => $('#audio-in').click());
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('drag'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('drag'));
  drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('drag'); uploadAudio(e.dataTransfer.files); });
}
