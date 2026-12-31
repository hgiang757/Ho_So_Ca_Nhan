// Server hồ sơ cá nhân: chỉ dùng module có sẵn của Node.js (không cần npm install)
// Tự động dùng Supabase (khi có SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY) hoặc SQLite cục bộ
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  storage, TABLES, DEFAULT_PROFILE, DEFAULT_THEME, DEFAULT_VISIBILITY,
} from './storage.js';

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(import.meta.dirname, 'public');
const MAX_UPLOAD = 35 * 1024 * 1024; // 35MB (hỗ trợ cả ảnh và nhạc)
const SESSION_DAYS = 30;

await storage.init();

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.ico': 'image/x-icon', '.avif': 'image/avif',
  '.webmanifest': 'application/manifest+json',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.flac': 'audio/flac', '.webm': 'audio/webm',
};
const UPLOAD_EXT = {
  'image/jpeg': '.jpg', 'image/png': '.png', 'image/gif': '.gif', 'image/webp': '.webp', 'image/avif': '.avif',
  'audio/mpeg': '.mp3', 'audio/mp3': '.mp3', 'audio/mp4': '.m4a', 'audio/x-m4a': '.m4a', 'audio/aac': '.aac',
  'audio/wav': '.wav', 'audio/x-wav': '.wav', 'audio/ogg': '.ogg', 'audio/webm': '.webm', 'audio/flac': '.flac', 'audio/x-flac': '.flac',
};

// ---------- Tiện ích ----------
class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }

function send(res, status, data, headers = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(body);
}

function readBody(req, limit = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(new HttpError(413, 'Dữ liệu quá lớn')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function readJson(req) {
  const buf = await readBody(req);
  if (!buf.length) return {};
  try { return JSON.parse(buf.toString('utf8')); } catch { throw new HttpError(400, 'JSON không hợp lệ'); }
}

function parseCookies(req) {
  const out = {};
  (req.headers.cookie || '').split(';').forEach((p) => {
    const i = p.indexOf('=');
    if (i > 0) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim());
  });
  return out;
}

// ---------- Xác thực ----------
function hashPassword(pw, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(pw, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}
function verifyPassword(pw, stored) {
  if (!stored) return false;
  const [salt, hash] = stored.split(':');
  const test = crypto.scryptSync(pw, salt, 64);
  const real = Buffer.from(hash, 'hex');
  return real.length === test.length && crypto.timingSafeEqual(real, test);
}
async function hasPassword() { return !!(await storage.getSetting('password_hash')); }

async function isAuthed(req) {
  const token = parseCookies(req).sid;
  if (!token) return false;
  const row = await storage.getSession(token);
  return !!row && Number(row.expires) > Date.now();
}
async function createSession(req, res) {
  const token = crypto.randomBytes(32).toString('hex');
  const expires = Date.now() + SESSION_DAYS * 86400000;
  await storage.createSession(token, expires);
  const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `sid=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${secure}`);
}
async function requireAuth(req) {
  if (!(await isAuthed(req))) throw new HttpError(401, 'Bạn cần đăng nhập để thực hiện thao tác này');
}

// Chống dò mật khẩu: tối đa 10 lần sai / 15 phút cho mỗi IP
const attempts = new Map();
function checkRate(ip) {
  const now = Date.now();
  const a = (attempts.get(ip) || []).filter((t) => now - t < 15 * 60000);
  attempts.set(ip, a);
  if (a.length >= 10) throw new HttpError(429, 'Bạn nhập sai quá nhiều lần, vui lòng thử lại sau 15 phút');
}
function failAttempt(ip) { (attempts.get(ip) || attempts.set(ip, []).get(ip)).push(Date.now()); }

// ---------- CRUD chung ----------
async function canRead(authed, table) {
  if (authed) return true;
  const vis = { ...DEFAULT_VISIBILITY, ...(await storage.getSetting('visibility', {})) };
  return !!vis[TABLES[table].section];
}

function cleanRow(cfg, body, partial) {
  const row = {};
  for (const [col, type] of Object.entries(cfg.cols)) {
    if (!(col in body)) continue;
    let v = body[col];
    if (type === 'int') v = Number.parseInt(v, 10) || 0;
    else if (type === 'bool') v = v ? 1 : 0;
    else v = v == null ? '' : String(v).slice(0, 20000);
    row[col] = v;
  }
  if (!partial) for (const r of cfg.required) if (row[r] === undefined || row[r] === '') throw new HttpError(400, `Thiếu trường "${r}"`);
  return row;
}

// ---------- Định tuyến API ----------
async function handleApi(req, res, url) {
  const parts = url.pathname.split('/').filter(Boolean).slice(1); // bỏ "api"
  const [resource, idStr] = parts;
  const method = req.method;
  const ip = req.headers['x-forwarded-for']?.split(',')[0].trim() || req.socket.remoteAddress;

  // Trạng thái chung + cài đặt
  if (resource === 'state' && method === 'GET') {
    const [hasPw, authed, profile, theme, visibility] = await Promise.all([
      hasPassword(),
      isAuthed(req),
      storage.getSetting('profile', {}),
      storage.getSetting('theme', {}),
      storage.getSetting('visibility', {}),
    ]);
    return send(res, 200, {
      storage: storage.mode,
      hasPassword: hasPw,
      authed,
      profile: { ...DEFAULT_PROFILE, ...profile },
      theme: { ...DEFAULT_THEME, ...theme },
      visibility: { ...DEFAULT_VISIBILITY, ...visibility },
    });
  }

  // Gộp toàn bộ dữ liệu trang chủ trong 1 yêu cầu duy nhất (giảm từ 9 request xuống 1)
  if (resource === 'dashboard' && method === 'GET') {
    const authed = await isAuthed(req);
    const vis = { ...DEFAULT_VISIBILITY, ...(await storage.getSetting('visibility', {})) };
    const allow = (sec) => authed || !!vis[sec];
    const today = url.searchParams.get('today') || new Date().toISOString().slice(0, 10);
    const [skills, exps, albums, tracks, goals, steps, habits, logs, journal] = await Promise.all([
      allow('skills') ? storage.listRows('skills', { authed }) : null,
      allow('experience') ? storage.listRows('experiences', { authed }) : null,
      allow('gallery') ? storage.listRows('albums', { authed }) : null,
      allow('music') ? storage.listRows('tracks', { authed }) : null,
      allow('goals') ? storage.listRows('goals', { authed }) : null,
      allow('goals') ? storage.listRows('goal_steps', { authed }) : null,
      allow('discipline') ? storage.listRows('habits', { authed }) : null,
      allow('discipline') ? storage.listHabitLogs(today, today) : null,
      allow('journal') ? storage.listRows('journal', { authed }) : null,
    ]);
    return send(res, 200, { skills, exps, albums, tracks, goals, steps, habits, logs, journal });
  }

  if (resource === 'setup' && method === 'POST') {
    if (await hasPassword()) throw new HttpError(403, 'Mật khẩu đã được thiết lập');
    const { password } = await readJson(req);
    if (!password || password.length < 6) throw new HttpError(400, 'Mật khẩu cần ít nhất 6 ký tự');
    await storage.setSetting('password_hash', hashPassword(password));
    await createSession(req, res);
    return send(res, 200, { ok: true });
  }

  if (resource === 'login' && method === 'POST') {
    checkRate(ip);
    const { password } = await readJson(req);
    if (!verifyPassword(String(password || ''), await storage.getSetting('password_hash'))) {
      failAttempt(ip);
      throw new HttpError(401, 'Mật khẩu không đúng');
    }
    await createSession(req, res);
    return send(res, 200, { ok: true });
  }

  if (resource === 'logout' && method === 'POST') {
    const token = parseCookies(req).sid;
    if (token) await storage.deleteSession(token);
    return send(res, 200, { ok: true }, { 'Set-Cookie': 'sid=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0' });
  }

  if (resource === 'password' && method === 'POST') {
    await requireAuth(req);
    checkRate(ip);
    const { oldPassword, newPassword } = await readJson(req);
    if (!verifyPassword(String(oldPassword || ''), await storage.getSetting('password_hash'))) {
      failAttempt(ip);
      throw new HttpError(400, 'Mật khẩu cũ không đúng');
    }
    if (!newPassword || newPassword.length < 6) throw new HttpError(400, 'Mật khẩu mới cần ít nhất 6 ký tự');
    await storage.setSetting('password_hash', hashPassword(newPassword));
    await storage.clearSessions();
    await createSession(req, res);
    return send(res, 200, { ok: true });
  }

  if (resource === 'settings' && method === 'PUT') {
    await requireAuth(req);
    const defaults = { profile: DEFAULT_PROFILE, theme: DEFAULT_THEME, visibility: DEFAULT_VISIBILITY };
    if (!defaults[idStr]) throw new HttpError(404, 'Không tìm thấy');
    const body = await readJson(req);
    const old = await storage.getSetting(idStr, {});
    const merged = { ...defaults[idStr], ...old, ...body };
    await storage.setSetting(idStr, merged);
    for (const k of ['avatar', 'cover', 'bgImage']) if (old[k] && old[k] !== merged[k]) await storage.removeUploadedFile(old[k]);
    return send(res, 200, merged);
  }

  // Tải ảnh / nhạc lên: gửi trực tiếp nội dung file trong body
  if (resource === 'upload' && method === 'POST') {
    await requireAuth(req);
    const type = (req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
    const ext = UPLOAD_EXT[type];
    if (!ext) throw new HttpError(400, 'Chỉ hỗ trợ ảnh (JPG, PNG, WEBP, GIF) hoặc nhạc (MP3, M4A, WAV, OGG, FLAC)');
    const buf = await readBody(req, MAX_UPLOAD);
    if (!buf.length) throw new HttpError(400, 'File rỗng');
    const uploadedUrl = await storage.uploadFile(buf, type, ext);
    return send(res, 200, { url: uploadedUrl });
  }

  // Lịch kỷ luật: nhật ký đánh dấu thói quen
  if (resource === 'habit_logs') {
    if (method === 'GET') {
      const authed = await isAuthed(req);
      if (!(await canRead(authed, 'habits'))) throw new HttpError(403, 'Mục này đang ở chế độ riêng tư');
      const from = url.searchParams.get('from') || '';
      const to = url.searchParams.get('to') || '';
      return send(res, 200, await storage.listHabitLogs(from, to));
    }
    if (method === 'POST') {
      await requireAuth(req);
      const { habit_id, date, done } = await readJson(req);
      if (!habit_id || !/^\d{4}-\d{2}-\d{2}$/.test(date || '')) throw new HttpError(400, 'Dữ liệu không hợp lệ');
      return send(res, 200, await storage.toggleHabitLog(habit_id, date, done));
    }
  }

  // Sao lưu / khôi phục toàn bộ dữ liệu
  if (resource === 'export' && method === 'GET') {
    await requireAuth(req);
    const data = await storage.exportAll();
    return send(res, 200, data, { 'Content-Disposition': `attachment; filename="ho-so-backup-${new Date().toISOString().slice(0, 10)}.json"` });
  }
  if (resource === 'import' && method === 'POST') {
    await requireAuth(req);
    const buf = await readBody(req, 50 * 1024 * 1024);
    let data; try { data = JSON.parse(buf.toString('utf8')); } catch { throw new HttpError(400, 'File sao lưu không hợp lệ'); }
    if (!data?.tables) throw new HttpError(400, 'File sao lưu không hợp lệ');
    try { await storage.importAll(data); } catch (e) { throw new HttpError(400, 'Khôi phục thất bại: ' + e.message); }
    return send(res, 200, { ok: true });
  }

  // CRUD chung cho các bảng
  if (TABLES[resource]) {
    const cfg = TABLES[resource];
    const id = idStr ? Number(idStr) : null;
    if (method === 'GET') {
      const authed = await isAuthed(req);
      if (!(await canRead(authed, resource))) throw new HttpError(403, 'Mục này đang ở chế độ riêng tư');
      const filters = [...url.searchParams].filter(([k]) => k in cfg.cols);
      return send(res, 200, await storage.listRows(resource, { filters, authed }));
    }
    await requireAuth(req);
    if (method === 'POST' && !id) {
      const row = cleanRow(cfg, await readJson(req), false);
      return send(res, 201, await storage.insertRow(resource, row));
    }
    if (method === 'PUT' && id) {
      const before = await storage.getRow(resource, id);
      if (!before) throw new HttpError(404, 'Không tìm thấy');
      const row = cleanRow(cfg, await readJson(req), true);
      const updated = await storage.updateRow(resource, id, row);
      if (resource === 'albums' && before.cover && before.cover !== row.cover && 'cover' in row) await storage.removeUploadedFile(before.cover);
      if (resource === 'tracks') {
        if (before.cover && before.cover !== row.cover && 'cover' in row) await storage.removeUploadedFile(before.cover);
        if (before.url && before.url !== row.url && 'url' in row) await storage.removeUploadedFile(before.url);
      }
      return send(res, 200, updated);
    }
    if (method === 'DELETE' && id) {
      let files = [];
      if (resource === 'photos') {
        const p = await storage.getRow('photos', id);
        if (p?.url) files.push(p.url);
      }
      if (resource === 'tracks') {
        const t = await storage.getRow('tracks', id);
        if (t?.url) files.push(t.url);
        if (t?.cover) files.push(t.cover);
      }
      if (resource === 'albums') {
        const [al, ps] = await Promise.all([
          storage.getRow('albums', id),
          storage.listRows('photos', { filters: [['album_id', id]], authed: true }),
        ]);
        if (al?.cover) files.push(al.cover);
        files.push(...ps.map((p) => p.url));
      }
      await storage.deleteRow(resource, id);
      for (const f of files) await storage.removeUploadedFile(f);
      return send(res, 200, { ok: true });
    }
  }

  throw new HttpError(404, 'Không tìm thấy API');
}

// ---------- File tĩnh ----------
function serveStatic(req, res, url) {
  let rel = decodeURIComponent(url.pathname);
  let base = PUBLIC_DIR;
  if (rel.startsWith('/uploads/') && storage.uploadDir) { base = storage.uploadDir; rel = rel.slice('/uploads'.length); }
  let file = path.normalize(path.join(base, rel));
  if (!file.startsWith(base)) { res.writeHead(403); return res.end(); }
  fs.stat(file, (err, st) => {
    if (!err && st.isDirectory()) { file = path.join(file, 'index.html'); }
    fs.stat(file, (err2, st2) => {
      if (err2 || !st2.isFile()) {
        if (storage.uploadDir && base === storage.uploadDir) { res.writeHead(404); return res.end('Not found'); }
        file = path.join(PUBLIC_DIR, 'index.html');
      }
      const ext = path.extname(file).toLowerCase();
      const cache = storage.uploadDir && base === storage.uploadDir ? 'public, max-age=31536000, immutable' : 'no-cache';
      const contentType = MIME[ext] || 'application/octet-stream';
      const range = req.headers.range;
      if (range && st2.size > 0) {
        const m = /bytes=(\d*)-(\d*)/.exec(range);
        const start = m && m[1] ? Number(m[1]) : 0;
        const end = m && m[2] ? Math.min(Number(m[2]), st2.size - 1) : st2.size - 1;
        if (start > end || start >= st2.size) {
          res.writeHead(416, { 'Content-Range': `bytes */${st2.size}` });
          return res.end();
        }
        res.writeHead(206, {
          'Content-Type': contentType, 'Content-Range': `bytes ${start}-${end}/${st2.size}`,
          'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1, 'Cache-Control': cache, 'X-Content-Type-Options': 'nosniff',
        });
        return fs.createReadStream(file, { start, end }).pipe(res);
      }
      res.writeHead(200, { 'Content-Type': contentType, 'Content-Length': st2.size, 'Accept-Ranges': 'bytes', 'Cache-Control': cache, 'X-Content-Type-Options': 'nosniff' });
      fs.createReadStream(file).pipe(res);
    });
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  try {
    if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);
    if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'Method not allowed');
    serveStatic(req, res, url);
  } catch (e) {
    const status = e.status || 500;
    if (status === 500) console.error(e);
    if (!res.headersSent) send(res, status, { error: e.message || 'Lỗi máy chủ' });
  }
});

server.listen(PORT, async () => {
  console.log(`\n  ✨ Hồ sơ cá nhân đang chạy tại: http://localhost:${PORT}`);
  console.log(`  💾 Chế độ lưu trữ: ${storage.mode === 'supabase' ? 'Supabase (đám mây vĩnh viễn)' : 'SQLite cục bộ'}\n`);
  if (!(await hasPassword())) console.log('  👉 Lần đầu mở trang, bạn sẽ được yêu cầu tạo mật khẩu quản trị.\n');
});
