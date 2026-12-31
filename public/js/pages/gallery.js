// Kho ảnh lưu trữ: album + ảnh + trình xem ảnh
import { api } from '../api.js';
import { html, icon, $, $$, openForm, toast, emptyState, compressImage, confirmDialog, fmtDate } from '../ui.js';
import { store } from '../app.js';

const albumFields = [
  { name: 'title', label: 'Tên album', required: true, placeholder: 'VD: Du lịch Đà Lạt' },
  { name: 'description', label: 'Mô tả', type: 'textarea', rows: 3 },
  { name: 'cover', label: 'Ảnh bìa album (không bắt buộc)', type: 'image' },
  { name: 'is_public', label: '', type: 'checkbox', text: 'Công khai album này (khách xem được)' },
];

export async function render(main, ctx) {
  if (ctx.params[0]) return renderAlbum(main, ctx, Number(ctx.params[0]));
  const albums = await api.get('/albums');
  const total = albums.reduce((n, a) => n + a.photo_count, 0);

  main.innerHTML = String(html`
    <div class="page-head">
      <div><h1>📸 Kho ảnh</h1><p>${albums.length} album · ${total} ảnh kỷ niệm</p></div>
      ${store.authed ? html`<button class="btn primary" id="add">${icon('plus', 18)} Tạo album</button>` : ''}
    </div>
    ${albums.length ? html`<div class="grid cols-3">${albums.map((a) => {
      const cover = a.cover || a.last_photo;
      return html`<a class="card album hover" href="#/gallery/${a.id}">
        <div class="album-cover" style="${cover ? `background-image:url('${cover}')` : ''}">
          ${cover ? '' : '🖼️'}
          ${store.authed && !a.is_public ? html`<span class="chip">${icon('lock', 12)} Riêng tư</span>` : ''}
        </div>
        <div class="album-body"><h3>${a.title}</h3><div class="muted" style="font-size:.85rem">${a.photo_count} ảnh${a.description ? ` · ${a.description}` : ''}</div></div>
      </a>`;
    })}</div>`
    : emptyState('🖼️', 'Chưa có album nào', 'Tạo album đầu tiên để lưu giữ những khoảnh khắc đáng nhớ.',
        store.authed ? html`<button class="btn primary" id="add2">${icon('plus', 18)} Tạo album</button>` : '')}
  `);

  const add = () => openForm({
    title: 'Tạo album mới', fields: albumFields, values: { is_public: 1 },
    onSubmit: async (v) => { const a = await api.post('/albums', v); toast('Đã tạo album'); location.hash = `#/gallery/${a.id}`; },
  });
  $('#add')?.addEventListener('click', add);
  $('#add2')?.addEventListener('click', add);
}

async function renderAlbum(main, ctx, id) {
  const [albums, photos] = await Promise.all([api.get('/albums'), api.get(`/photos?album_id=${id}`)]);
  const album = albums.find((a) => a.id === id);
  if (!album) { main.innerHTML = String(emptyState('🤔', 'Không tìm thấy album', '', html`<a class="btn" href="#/gallery">Quay lại kho ảnh</a>`)); return; }
  const rerender = () => renderAlbum(main, ctx, id);

  main.innerHTML = String(html`
    <div class="page-head">
      <div>
        <a href="#/gallery" class="btn ghost sm" style="margin-bottom:6px">${icon('left', 16)} Kho ảnh</a>
        <h1>${album.title} ${!album.is_public && store.authed ? html`<span class="chip">${icon('lock', 12)} Riêng tư</span>` : ''}</h1>
        <p>${photos.length} ảnh${album.description ? ` · ${album.description}` : ''}</p>
      </div>
      ${store.authed ? html`<div class="row">
        <button class="btn" id="edit-album">${icon('edit', 16)} Sửa album</button>
        <label class="btn primary">${icon('upload', 18)} Tải ảnh lên<input type="file" id="file-in" accept="image/*" multiple hidden /></label>
      </div>` : ''}
    </div>
    ${store.authed ? html`<div class="dropzone" id="drop">${icon('upload', 28)}<div><b>Kéo & thả ảnh vào đây</b> hoặc bấm để chọn (có thể chọn nhiều ảnh)</div><div id="up-status" class="muted"></div></div>` : ''}
    ${photos.length ? html`<div class="masonry">${photos.map((p, i) => html`
      <figure class="photo" data-i="${i}" style="margin:0 0 12px"><img src="${p.url}" alt="${p.caption}" loading="lazy" decoding="async" />${p.caption ? html`<figcaption>${p.caption}</figcaption>` : ''}</figure>`)}</div>`
    : emptyState('🌄', 'Album đang trống', store.authed ? 'Tải những bức ảnh đầu tiên lên nhé!' : 'Chưa có ảnh nào trong album này.')}
  `);

  $$('.photo').forEach((el) => el.addEventListener('click', () => lightbox(photos, Number(el.dataset.i), album, rerender)));
  if (!store.authed) return;

  $('#edit-album').addEventListener('click', () => openForm({
    title: 'Sửa album', fields: albumFields, values: album,
    onSubmit: async (v) => { await api.put(`/albums/${id}`, v); toast('Đã lưu'); rerender(); },
    onDelete: async () => { await api.del(`/albums/${id}`); toast('Đã xóa album'); location.hash = '#/gallery'; },
  }));

  const upload = async (files) => {
    files = [...files].filter((f) => f.type.startsWith('image/'));
    if (!files.length) return;
    const st = $('#up-status');
    let done = 0;
    for (const f of files) {
      st.textContent = `Đang tải ${done + 1}/${files.length}...`;
      try {
        const url = await api.upload(await compressImage(f));
        const taken = f.lastModified ? new Date(f.lastModified).toISOString().slice(0, 10) : '';
        await api.post('/photos', { album_id: id, url, caption: '', taken_at: taken });
        done++;
      } catch { /* đã báo lỗi */ }
    }
    toast(`Đã tải lên ${done} ảnh 🎉`);
    rerender();
  };
  $('#file-in').addEventListener('change', (e) => upload(e.target.files));
  const drop = $('#drop');
  drop.addEventListener('click', () => $('#file-in').click());
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('drag'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('drag'));
  drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('drag'); upload(e.dataTransfer.files); });
}

function lightbox(photos, index, album, onChange) {
  let i = index;
  const el = document.createElement('div');
  el.className = 'lightbox';
  document.body.append(el);
  document.body.classList.add('no-scroll');
  let changed = false;

  const draw = () => {
    const p = photos[i];
    el.innerHTML = String(html`
      <div class="lb-top">
        <span>${i + 1} / ${photos.length}</span><span class="grow"></span>
        ${store.authed ? html`
          <button class="btn ghost sm" data-a="caption">${icon('edit', 16)} Chú thích</button>
          <button class="btn ghost sm" data-a="cover">${icon('image', 16)} Đặt làm bìa</button>
          <button class="btn ghost sm" data-a="delete">${icon('trash', 16)} Xóa</button>` : ''}
        <a class="btn ghost icon-only" href="${p.url}" download title="Tải về">${icon('download')}</a>
        <button class="btn ghost icon-only" data-a="close" title="Đóng (Esc)">${icon('x')}</button>
      </div>
      <div class="lb-stage">
        ${photos.length > 1 ? html`<button class="btn icon-only lb-nav prev" data-a="prev">${icon('left', 26)}</button>` : ''}
        <img src="${p.url}" alt="${p.caption}" />
        ${photos.length > 1 ? html`<button class="btn icon-only lb-nav next" data-a="next">${icon('right', 26)}</button>` : ''}
      </div>
      <div class="lb-caption">${p.caption || ''}${p.taken_at ? html` <span style="opacity:.6">· ${fmtDate(p.taken_at)}</span>` : ''}</div>`);
  };
  const close = () => {
    el.remove(); document.body.classList.remove('no-scroll');
    document.removeEventListener('keydown', onKey);
    if (changed) onChange();
  };
  const go = (d) => { i = (i + d + photos.length) % photos.length; draw(); };
  const onKey = (e) => {
    if ($('.modal-wrap')) return;
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowLeft') go(-1);
    if (e.key === 'ArrowRight') go(1);
  };
  document.addEventListener('keydown', onKey);
  let sx = null;
  el.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; }, { passive: true });
  el.addEventListener('touchend', (e) => { if (sx == null) return; const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1); sx = null; });

  el.addEventListener('click', async (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (!a && e.target.classList.contains('lb-stage')) return close();
    const p = photos[i];
    if (a === 'close') close();
    if (a === 'prev') go(-1);
    if (a === 'next') go(1);
    if (a === 'cover') { await api.put(`/albums/${album.id}`, { cover: p.url }); album.cover = p.url; changed = true; toast('Đã đặt làm ảnh bìa album'); }
    if (a === 'caption') openForm({
      title: 'Chú thích ảnh',
      fields: [{ name: 'caption', label: 'Chú thích', type: 'textarea', rows: 2 }, { name: 'taken_at', label: 'Ngày chụp', type: 'date' }],
      values: p,
      onSubmit: async (v) => { Object.assign(p, await api.put(`/photos/${p.id}`, v)); changed = true; draw(); },
    });
    if (a === 'delete' && await confirmDialog('Xóa ảnh này khỏi album?')) {
      await api.del(`/photos/${p.id}`);
      photos.splice(i, 1); changed = true; toast('Đã xóa ảnh');
      if (!photos.length) return close();
      i = Math.min(i, photos.length - 1); draw();
    }
  });
  draw();
}
