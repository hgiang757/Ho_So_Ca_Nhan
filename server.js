// Server hồ sơ cá nhân: chỉ dùng module có sẵn của Node.js (không cần npm install)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  db, TABLES, UPLOAD_DIR, getSetting, setSetting, seedIfEmpty,
  DEFAULT_PROFILE, DEFAULT_THEME, DEFAULT_VISIBILITY,
} from './db.js';

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(import.meta.dirname, 'public');
const MAX_UPLOAD = 35 * 1024 * 1024; // 35MB (hỗ trợ cả ảnh và nhạc)
const SESSION_DAYS = 30;

seedIfEmpty();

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
function hasPassword() { return !!getSetting('password_hash'); }

function isAuthed(req) {
  const token = parseCookies(req).sid;
  if (!token) return false;
  const row = db.prepare('SELECT expires FROM sessions WHERE token = ?').get(token);
  return !!row && row.expires > Date.now();
}
function createSession(req, res) {
  const token = crypto.randomBytes(32).toString('hex');
  const expires = Date.now() + SESSION_DAYS * 86400000;
  db.prepare('DELETE FROM sessions WHERE expires < ?').run(Date.now());
  db.prepare('INSERT INTO sessions (token, expires) VALUES (?, ?)').run(token, expires);
  const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `sid=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${secure}`);
}
function requireAuth(req) { if (!isAuthed(req)) throw new HttpError(401, 'Bạn cần đăng nhập để thực hiện thao tác này'); }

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
function canRead(req, table) {
  if (isAuthed(req)) return true;
  const vis = { ...DEFAULT_VISIBILITY, ...getSetting('visibility', {}) };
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

function listRows(req, table, query) {
  const cfg = TABLES[table];
  const where = []; const params = [];
  for (const [k, v] of query) if (k in cfg.cols) { where.push(`t.${k} = ?`); params.push(v); }
  if (!isAuthed(req) && cfg.publicFilter) where.push(cfg.publicFilter);
  const sql = `SELECT ${cfg.select || 't.*'} FROM ${table} t ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY ${cfg.order}`;
  return db.prepare(sql).all(...params);
}

function removeUploadedFile(url) {
  if (typeof url !== 'string' || !url.startsWith('/uploads/')) return;
  const file = path.join(UPLOAD_DIR, path.basename(url));
  // Chỉ xóa nếu không còn nơi nào khác dùng file này
  const used = db.prepare('SELECT COUNT(*) AS n FROM photos WHERE url = ?').get(url).n
    + db.prepare("SELECT COUNT(*) AS n FROM albums WHERE cover = ?").get(url).n
    + db.prepare('SELECT COUNT(*) AS n FROM tracks WHERE url = ? OR cover = ?').get(url, url).n;
  const inSettings = db.prepare('SELECT COUNT(*) AS n FROM settings WHERE value LIKE ?').get(`%${url}%`).n;
  if (!used && !inSettings) fs.rm(file, { force: true }, () => {});
}

// ---------- Định tuyến API ----------
async function handleApi(req, res, url) {
  const parts = url.pathname.split('/').filter(Boolean).slice(1); // bỏ "api"
  const [resource, idStr] = parts;
  const method = req.method;
  const ip = req.headers['x-forwarded-for']?.split(',')[0].trim() || req.socket.remoteAddress;

  // Trạng thái chung + cài đặt
  if (resource === 'state' && method === 'GET') {
    return send(res, 200, {
      hasPassword: hasPassword(),
      authed: isAuthed(req),
      profile: { ...DEFAULT_PROFILE, ...getSetting('profile', {}) },
      theme: { ...DEFAULT_THEME, ...getSetting('theme', {}) },
      visibility: { ...DEFAULT_VISIBILITY, ...getSetting('visibility', {}) },
    });
  }

  if (resource === 'setup' && method === 'POST') {
    if (hasPassword()) throw new HttpError(403, 'Mật khẩu đã được thiết lập');
    const { password } = await readJson(req);
    if (!password || password.length < 6) throw new HttpError(400, 'Mật khẩu cần ít nhất 6 ký tự');
    setSetting('password_hash', hashPassword(password));
    createSession(req, res);
    return send(res, 200, { ok: true });
  }

  if (resource === 'login' && method === 'POST') {
    checkRate(ip);
    const { password } = await readJson(req);
    if (!verifyPassword(String(password || ''), getSetting('password_hash'))) {
      failAttempt(ip);
      throw new HttpError(401, 'Mật khẩu không đúng');
    }
    createSession(req, res);
    return send(res, 200, { ok: true });
  }

  if (resource === 'logout' && method === 'POST') {
    const token = parseCookies(req).sid;
    if (token) db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return send(res, 200, { ok: true }, { 'Set-Cookie': 'sid=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0' });
  }

  if (resource === 'password' && method === 'POST') {
    requireAuth(req);
    checkRate(ip);
    const { oldPassword, newPassword } = await readJson(req);
    if (!verifyPassword(String(oldPassword || ''), getSetting('password_hash'))) { failAttempt(ip); throw new HttpError(400, 'Mật khẩu cũ không đúng'); }
    if (!newPassword || newPassword.length < 6) throw new HttpError(400, 'Mật khẩu mới cần ít nhất 6 ký tự');
    setSetting('password_hash', hashPassword(newPassword));
    db.prepare('DELETE FROM sessions').run();
    createSession(req, res);
    return send(res, 200, { ok: true });
  }

  if (resource === 'settings' && method === 'PUT') {
    requireAuth(req);
    const defaults = { profile: DEFAULT_PROFILE, theme: DEFAULT_THEME, visibility: DEFAULT_VISIBILITY };
    if (!defaults[idStr]) throw new HttpError(404, 'Không tìm thấy');
    const body = await readJson(req);
    const old = getSetting(idStr, {});
    const merged = { ...defaults[idStr], ...old, ...body };
    setSetting(idStr, merged);
    // dọn ảnh cũ không còn dùng (ảnh đại diện / ảnh bìa / hình nền)
    for (const k of ['avatar', 'cover', 'bgImage']) if (old[k] && old[k] !== merged[k]) removeUploadedFile(old[k]);
    return send(res, 200, merged);
  }

  // Tải ảnh / nhạc lên: gửi trực tiếp nội dung file trong body
  if (resource === 'upload' && method === 'POST') {
    requireAuth(req);
    const type = (req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
    const ext = UPLOAD_EXT[type];
    if (!ext) throw new HttpError(400, 'Chỉ hỗ trợ ảnh (JPG, PNG, WEBP, GIF) hoặc nhạc (MP3, M4A, WAV, OGG, FLAC)');
    const buf = await readBody(req, MAX_UPLOAD);
    if (!buf.length) throw new HttpError(400, 'File rỗng');
    const name = `${Date.now().toString(36)}-${crypto.randomBytes(6).toString('hex')}${ext}`;
    await fs.promises.writeFile(path.join(UPLOAD_DIR, name), buf);
    return send(res, 200, { url: `/uploads/${name}` });
  }

  // Lịch kỷ luật: nhật ký đánh dấu thói quen
  if (resource === 'habit_logs') {
    if (method === 'GET') {
      if (!canRead(req, 'habits')) throw new HttpError(403, 'Mục này đang ở chế độ riêng tư');
      const from = url.searchParams.get('from') || '0000-01-01';
      const to = url.searchParams.get('to') || '9999-12-31';
      return send(res, 200, db.prepare('SELECT habit_id, date FROM habit_logs WHERE date BETWEEN ? AND ? ORDER BY date').all(from, to));
    }
    if (method === 'POST') {
      requireAuth(req);
      const { habit_id, date, done } = await readJson(req);
      if (!habit_id || !/^\d{4}-\d{2}-\d{2}$/.test(date || '')) throw new HttpError(400, 'Dữ liệu không hợp lệ');
      const exists = db.prepare('SELECT 1 FROM habit_logs WHERE habit_id = ? AND date = ?').get(habit_id, date);
      const want = done === undefined ? !exists : !!done;
      if (want && !exists) db.prepare('INSERT INTO habit_logs (habit_id, date) VALUES (?, ?)').run(habit_id, date);
      if (!want && exists) db.prepare('DELETE FROM habit_logs WHERE habit_id = ? AND date = ?').run(habit_id, date);
      return send(res, 200, { habit_id, date, done: want });
    }
  }

  // Sao lưu / khôi phục toàn bộ dữ liệu
  if (resource === 'export' && method === 'GET') {
    requireAuth(req);
    const data = { version: 1, exported_at: new Date().toISOString(), settings: {}, tables: {} };
    for (const k of ['profile', 'theme', 'visibility']) data.settings[k] = getSetting(k, {});
    for (const t of [...Object.keys(TABLES), 'habit_logs']) data.tables[t] = db.prepare(`SELECT * FROM ${t}`).all();
    return send(res, 200, data, { 'Content-Disposition': `attachment; filename="ho-so-backup-${new Date().toISOString().slice(0, 10)}.json"` });
  }
  if (resource === 'import' && method === 'POST') {
    requireAuth(req);
    const buf = await readBody(req, 50 * 1024 * 1024);
    let data; try { data = JSON.parse(buf.toString('utf8')); } catch { throw new HttpError(400, 'File sao lưu không hợp lệ'); }
    if (!data?.tables) throw new HttpError(400, 'File sao lưu không hợp lệ');
    const order = ['albums', 'photos', 'skills', 'experiences', 'goals', 'goal_steps', 'habits', 'habit_logs', 'journal', 'tracks'];
    db.exec('BEGIN');
    try {
      for (const t of [...order].reverse()) db.exec(`DELETE FROM ${t}`);
      for (const t of order) {
        for (const row of data.tables[t] || []) {
          const cols = Object.keys(row).filter((c) => /^[a-z_]+$/.test(c));
          if (!cols.length) continue;
          db.prepare(`INSERT INTO ${t} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`).run(...cols.map((c) => row[c]));
        }
      }
      for (const k of ['profile', 'theme', 'visibility']) if (data.settings?.[k]) setSetting(k, data.settings[k]);
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw new HttpError(400, 'Khôi phục thất bại: ' + e.message); }
    return send(res, 200, { ok: true });
  }

  // CRUD chung cho các bảng
  if (TABLES[resource]) {
    const cfg = TABLES[resource];
    const id = idStr ? Number(idStr) : null;
    if (method === 'GET') {
      if (!canRead(req, resource)) throw new HttpError(403, 'Mục này đang ở chế độ riêng tư');
      return send(res, 200, listRows(req, resource, url.searchParams));
    }
    requireAuth(req);
    if (method === 'POST' && !id) {
      const row = cleanRow(cfg, await readJson(req), false);
      const cols = Object.keys(row);
      const info = cols.length
        ? db.prepare(`INSERT INTO ${resource} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`).run(...Object.values(row))
        : db.prepare(`INSERT INTO ${resource} DEFAULT VALUES`).run();
      return send(res, 201, db.prepare(`SELECT * FROM ${resource} WHERE id = ?`).get(info.lastInsertRowid));
    }
    if (method === 'PUT' && id) {
      const before = db.prepare(`SELECT * FROM ${resource} WHERE id = ?`).get(id);
      if (!before) throw new HttpError(404, 'Không tìm thấy');
      const row = cleanRow(cfg, await readJson(req), true);
      const cols = Object.keys(row);
      if (cols.length) db.prepare(`UPDATE ${resource} SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`).run(...Object.values(row), id);
      if (resource === 'albums' && before.cover && before.cover !== row.cover && 'cover' in row) removeUploadedFile(before.cover);
      if (resource === 'tracks') {
        if (before.cover && before.cover !== row.cover && 'cover' in row) removeUploadedFile(before.cover);
        if (before.url && before.url !== row.url && 'url' in row) removeUploadedFile(before.url);
      }
      return send(res, 200, db.prepare(`SELECT * FROM ${resource} WHERE id = ?`).get(id));
    }
    if (method === 'DELETE' && id) {
      // gom danh sách file ảnh/nhạc cần dọn trước khi xóa
      let files = [];
      if (resource === 'photos') files = db.prepare('SELECT url FROM photos WHERE id = ?').all(id).map((r) => r.url);
      if (resource === 'tracks') files = db.prepare('SELECT url, cover FROM tracks WHERE id = ?').all(id).flatMap((r) => [r.url, r.cover]);
      if (resource === 'albums') files = [
        ...db.prepare('SELECT url FROM photos WHERE album_id = ?').all(id).map((r) => r.url),
        ...db.prepare('SELECT cover AS url FROM albums WHERE id = ?').all(id).map((r) => r.url),
      ];
      db.prepare(`DELETE FROM ${resource} WHERE id = ?`).run(id);
      files.forEach(removeUploadedFile);
      return send(res, 200, { ok: true });
    }
  }

  throw new HttpError(404, 'Không tìm thấy API');
}

// ---------- File tĩnh ----------
function serveStatic(req, res, url) {
  let rel = decodeURIComponent(url.pathname);
  let base = PUBLIC_DIR;
  if (rel.startsWith('/uploads/')) { base = UPLOAD_DIR; rel = rel.slice('/uploads'.length); }
  let file = path.normalize(path.join(base, rel));
  if (!file.startsWith(base)) { res.writeHead(403); return res.end(); }
  fs.stat(file, (err, st) => {
    if (!err && st.isDirectory()) { file = path.join(file, 'index.html'); }
    fs.stat(file, (err2, st2) => {
      if (err2 || !st2.isFile()) {
        if (base === UPLOAD_DIR) { res.writeHead(404); return res.end('Not found'); }
        file = path.join(PUBLIC_DIR, 'index.html'); // điều hướng phía trình duyệt
      }
      const ext = path.extname(file).toLowerCase();
      const cache = base === UPLOAD_DIR ? 'public, max-age=31536000, immutable' : 'no-cache';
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

server.listen(PORT, () => {
  console.log(`\n  ✨ Hồ sơ cá nhân đang chạy tại: http://localhost:${PORT}\n`);
  if (!hasPassword()) console.log('  👉 Lần đầu mở trang, bạn sẽ được yêu cầu tạo mật khẩu quản trị.\n');
});
