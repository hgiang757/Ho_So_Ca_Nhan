// Lớp lưu trữ thống nhất: tự động dùng Supabase (nếu có SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY)
// hoặc SQLite cục bộ (khi chạy trên máy cá nhân)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  TABLES, DEFAULT_PROFILE, DEFAULT_THEME, DEFAULT_VISIBILITY,
} from './db.js';

export { TABLES, DEFAULT_PROFILE, DEFAULT_THEME, DEFAULT_VISIBILITY };

const SUPABASE_URL = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const BUCKET = process.env.SUPABASE_BUCKET || 'media';
export const IS_SUPABASE = !!(SUPABASE_URL && SUPABASE_KEY);

// ---------- Dữ liệu khởi tạo (chỉ chạy 1 lần khi DB hoàn toàn trống) ----------
async function seed(store) {
  if (await store.getSetting('seeded')) return;
  const now = new Date();
  const year = now.getMonth() === 11 ? now.getFullYear() + 1 : now.getFullYear();

  await store.setSetting('profile', DEFAULT_PROFILE);
  await store.setSetting('theme', DEFAULT_THEME);
  await store.setSetting('visibility', DEFAULT_VISIBILITY);

  const skills = [
    ['Giao tiếp', 75, 'Kỹ năng mềm', '💬'],
    ['Quản lý thời gian', 60, 'Kỹ năng mềm', '⏰'],
    ['Tiếng Anh', 55, 'Ngoại ngữ', '🌏'],
    ['Tin học văn phòng', 80, 'Công nghệ', '💻'],
  ];
  for (let i = 0; i < skills.length; i++) {
    const [name, level, category, icon] = skills[i];
    await store.insertRow('skills', { name, level, category, icon, sort: i });
  }

  await store.insertRow('experiences', {
    type: 'achievement', title: `Bắt đầu hành trình ${year}`, org: 'Bản thân', start_date: `${year}-01`,
    description: 'Xây dựng trang hồ sơ cá nhân, đặt ra những mục tiêu lớn và rèn luyện kỷ luật mỗi ngày.',
  });

  const habits = [
    ['Ngủ đúng giờ trước 11h15', '🌙', '#6366f1'],
    ['Vận động 30-45 phút', '🏃', '#16a34a'],
    ['Hoàn thành 3 việc quan trọng nhất mỗi sáng', '🎯', '#f59e0b'],
    ['Ghi chép thu chi hằng ngày', '💰', '#0ea5e9'],
    ['Dừng 5 giây trước khi phản bác lúc nóng giận', '🧘', '#ec4899'],
  ];
  for (let i = 0; i < habits.length; i++) {
    const [name, icon, color] = habits[i];
    await store.insertRow('habits', { name, icon, color, sort: i });
  }

  const goalDefs = [
    ['1. Kỷ luật & Thể chất', 'Duy trì nền tảng sức khỏe và nhịp sinh học kỷ luật trong suốt năm 2027.', 'Sức khỏe', '#16a34a', '💪', [
      'Ngủ đúng giờ (trước 11h15, 5 ngày/tuần)',
      'Vận động 3 buổi/tuần (30-45 phút)',
      'Không nghỉ quá 2 ngày liên tiếp',
    ]],
    ['2. Năng lực lõi', 'Tập trung phát triển chuyên môn, ngoại ngữ và thành tích học tập tại UET.', 'Học tập', '#6366f1', '🧠', [
      'Đào sâu 1-2 kỹ năng cốt lõi & làm dự án thực tế',
      'Đạt 7.0 IELTS',
      'Đạt học bổng khuyến khích học tập UET',
      'Hoàn thành 3 việc quan trọng nhất mỗi sáng',
    ]],
    ['3. Tài chính cá nhân', 'Xây dựng thói quen quản lý tiền bạc thông minh và tư duy tài chính vững vàng.', 'Tài chính', '#f59e0b', '💰', [
      'Ghi chép thu chi & chờ 24h trước khi mua sắm',
      'Trích tích lũy cố định 10-20% thu nhập',
      'Học kiến thức tài chính & kinh doanh nền tảng',
    ]],
    ['4. Con người & Giao tiếp', 'Mở rộng kết nối chất lượng, kiểm soát cảm xúc và gắn kết hơn với gia đình.', 'Các mối quan hệ', '#ec4899', '🤝', [
      'Tham gia ít nhất 1 môi trường mới',
      'Dừng 5 giây trước khi phản bác lúc nóng giận',
      'Gọi điện hỏi thăm gia đình mỗi tuần',
    ]],
  ];
  for (const [title, description, category, color, icon, steps] of goalDefs) {
    const g = await store.insertRow('goals', { title, description, category, deadline: `${year}-12-31`, color, icon });
    for (let i = 0; i < steps.length; i++) {
      await store.insertRow('goal_steps', { goal_id: g.id, title: steps[i], sort: i });
    }
  }

  await store.insertRow('journal', {
    kind: 'lesson', title: `Bài học khi bước sang năm ${year}`,
    content: 'Mục tiêu lớn chỉ thành hiện thực khi được chia thành những việc nhỏ làm mỗi ngày.\n\nĐừng chờ có động lực mới bắt đầu. Hãy bắt đầu, rồi động lực sẽ đến.',
    mood: '🙏', tags: 'năm mới, kỷ luật', date: `${year - 1}-12-31`,
  });

  await store.insertRow('albums', {
    title: `Kỷ niệm ${year}`, description: 'Những khoảnh khắc đáng nhớ trong năm.', is_public: 1,
  });

  await store.setSetting('seeded', true);
}

// =========================================================
// 1. SUPABASE ADAPTER (PostgreSQL REST + Storage REST)
// =========================================================
function createSupabaseStore() {
  const baseHeaders = {
    apikey: SUPABASE_KEY,
    Authorization: `Bearer ${SUPABASE_KEY}`,
  };

  async function rest(pathname, { method = 'GET', body, headers = {} } = {}) {
    const init = {
      method,
      headers: { ...baseHeaders, ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...headers },
    };
    if (body !== undefined) init.body = JSON.stringify(body);
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${pathname}`, init);
    const text = await res.text();
    if (!res.ok) throw new Error(`Supabase (${res.status}): ${text.slice(0, 300)}`);
    return text ? JSON.parse(text) : null;
  }

  const ORDER = {
    skills: 'sort.asc,id.asc',
    experiences: 'start_date.desc,id.desc',
    albums: 'id.desc',
    photos: 'id.desc',
    goals: 'id.asc',
    goal_steps: 'sort.asc,id.asc',
    habits: 'sort.asc,id.asc',
    journal: 'date.desc,id.desc',
    tracks: 'favorite.desc,id.desc',
  };

  const storagePrefix = `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/`;

  // Bộ nhớ đệm RAM trên server: đọc cực nhanh (<1ms), tự xóa cache khi có thay đổi ghi/xóa
  const cache = {
    settings: new Map(),
    sessions: new Map(),
    tables: new Map(),
    habitLogs: null,
  };
  const dropTable = (t) => {
    cache.tables.delete(t);
    if (t === 'photos' || t === 'albums') { cache.tables.delete('albums'); cache.tables.delete('photos'); }
    if (t === 'habits') cache.habitLogs = null;
  };
  const dropAll = () => {
    cache.settings.clear();
    cache.sessions.clear();
    cache.tables.clear();
    cache.habitLogs = null;
  };

  async function getTableAll(table) {
    if (cache.tables.has(table)) return cache.tables.get(table);
    const params = new URLSearchParams({ select: '*' });
    if (ORDER[table]) params.set('order', ORDER[table]);
    const rows = await rest(`${table}?${params.toString()}`);
    cache.tables.set(table, rows);
    return rows;
  }

  const store = {
    mode: 'supabase',
    uploadDir: null,

    async init() {
      await seed(store);
    },

    async getSetting(key, fallback = null) {
      if (cache.settings.has(key)) return cache.settings.get(key);
      const rows = await rest(`settings?key=eq.${encodeURIComponent(key)}&select=value`);
      if (!rows?.length) { cache.settings.set(key, fallback); return fallback; }
      let val = fallback;
      try { val = JSON.parse(rows[0].value); } catch { /* ignore */ }
      cache.settings.set(key, val);
      return val;
    },

    async setSetting(key, value) {
      await rest('settings?on_conflict=key', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: { key, value: JSON.stringify(value) },
      });
      cache.settings.set(key, value);
    },

    async getSession(token) {
      if (cache.sessions.has(token)) return cache.sessions.get(token);
      const rows = await rest(`sessions?token=eq.${encodeURIComponent(token)}&select=expires`);
      const row = rows?.[0] || null;
      if (row) cache.sessions.set(token, row);
      return row;
    },

    async createSession(token, expires) {
      await rest(`sessions?expires=lt.${Date.now()}`, { method: 'DELETE' });
      await rest('sessions', {
        method: 'POST',
        headers: { Prefer: 'return=minimal' },
        body: { token, expires },
      });
      cache.sessions.set(token, { expires });
    },

    async deleteSession(token) {
      cache.sessions.delete(token);
      await rest(`sessions?token=eq.${encodeURIComponent(token)}`, { method: 'DELETE' });
    },

    async clearSessions() {
      cache.sessions.clear();
      await rest('sessions?token=neq.__none__', { method: 'DELETE' });
    },

    async listRows(table, { filters = [], authed = false } = {}) {
      let rows = await getTableAll(table);
      if (filters.length) {
        rows = rows.filter((r) => filters.every(([k, v]) => String(r[k]) === String(v)));
      }
      if (table === 'albums') {
        if (!authed) rows = rows.filter((a) => a.is_public);
        const photos = await getTableAll('photos');
        const counts = {};
        const last = {};
        for (const p of photos) {
          counts[p.album_id] = (counts[p.album_id] || 0) + 1;
          if (!last[p.album_id]) last[p.album_id] = p.url;
        }
        return rows.map((a) => ({ ...a, photo_count: counts[a.id] || 0, last_photo: last[a.id] || null }));
      }
      if (table === 'photos' && !authed) {
        const albums = await getTableAll('albums');
        const pubIds = new Set(albums.filter((a) => a.is_public).map((a) => a.id));
        return rows.filter((p) => pubIds.has(p.album_id));
      }
      if (table === 'goals') {
        return [...rows].sort((a, b) => {
          const da = a.status === 'done' ? 1 : 0;
          const db = b.status === 'done' ? 1 : 0;
          if (da !== db) return da - db;
          const ea = a.deadline === '' ? 1 : 0;
          const eb = b.deadline === '' ? 1 : 0;
          if (ea !== eb) return ea - eb;
          if (a.deadline !== b.deadline) return a.deadline.localeCompare(b.deadline);
          return a.id - b.id;
        });
      }
      return rows;
    },

    async getRow(table, id) {
      if (cache.tables.has(table)) {
        return cache.tables.get(table).find((r) => Number(r.id) === Number(id)) || null;
      }
      const rows = await rest(`${table}?id=eq.${id}&select=*`);
      return rows?.[0] || null;
    },

    async insertRow(table, row) {
      const rows = await rest(table, {
        method: 'POST',
        headers: { Prefer: 'return=representation' },
        body: row,
      });
      dropTable(table);
      return rows[0];
    },

    async updateRow(table, id, row) {
      if (!Object.keys(row).length) return store.getRow(table, id);
      const rows = await rest(`${table}?id=eq.${id}`, {
        method: 'PATCH',
        headers: { Prefer: 'return=representation' },
        body: row,
      });
      dropTable(table);
      return rows[0];
    },

    async deleteRow(table, id) {
      await rest(`${table}?id=eq.${id}`, { method: 'DELETE' });
      dropTable(table);
    },

    async listHabitLogs(from, to) {
      if (!cache.habitLogs) {
        cache.habitLogs = await rest('habit_logs?select=habit_id,date&order=date.asc');
      }
      if (!from && !to) return cache.habitLogs;
      return cache.habitLogs.filter((l) => (!from || l.date >= from) && (!to || l.date <= to));
    },

    async toggleHabitLog(habit_id, date, done) {
      const all = await store.listHabitLogs('', '');
      const exists = all.some((l) => Number(l.habit_id) === Number(habit_id) && l.date === date);
      const want = done === undefined ? !exists : !!done;
      if (want && !exists) {
        await rest('habit_logs', {
          method: 'POST',
          headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
          body: { habit_id, date },
        });
        cache.habitLogs = [...all, { habit_id: Number(habit_id), date }].sort((a, b) => a.date.localeCompare(b.date));
      }
      if (!want && exists) {
        await rest(`habit_logs?habit_id=eq.${habit_id}&date=eq.${encodeURIComponent(date)}`, { method: 'DELETE' });
        cache.habitLogs = all.filter((l) => !(Number(l.habit_id) === Number(habit_id) && l.date === date));
      }
      return { habit_id, date, done: want };
    },

    async uploadFile(buf, contentType, ext) {
      const name = `${Date.now().toString(36)}-${crypto.randomBytes(6).toString('hex')}${ext}`;
      const res = await fetch(`${SUPABASE_URL}/storage/v1/object/${BUCKET}/${name}`, {
        method: 'POST',
        headers: { ...baseHeaders, 'Content-Type': contentType, 'x-upsert': 'true' },
        body: buf,
      });
      if (!res.ok) {
        const text = await res.text();
        throw new Error(`Tải file lên Supabase thất bại (${res.status}): ${text.slice(0, 200)}`);
      }
      return `${storagePrefix}${name}`;
    },

    async removeUploadedFile(url) {
      if (typeof url !== 'string' || !url.startsWith(storagePrefix)) return;
      const enc = encodeURIComponent(url);
      const [p, a, t, s] = await Promise.all([
        rest(`photos?url=eq.${enc}&select=id`),
        rest(`albums?cover=eq.${enc}&select=id`),
        rest(`tracks?or=(url.eq.${enc},cover.eq.${enc})&select=id`),
        rest(`settings?value=like.*${encodeURIComponent(url.slice(storagePrefix.length))}*&select=key`),
      ]);
      if (p.length || a.length || t.length || s.length) return;
      const objectPath = url.slice(storagePrefix.length);
      await fetch(`${SUPABASE_URL}/storage/v1/object/${BUCKET}/${objectPath}`, {
        method: 'DELETE',
        headers: baseHeaders,
      }).catch(() => {});
    },

    async exportAll() {
      const data = { version: 1, exported_at: new Date().toISOString(), settings: {}, tables: {} };
      for (const k of ['profile', 'theme', 'visibility']) data.settings[k] = await store.getSetting(k, {});
      for (const t of [...Object.keys(TABLES), 'habit_logs']) {
        data.tables[t] = await rest(`${t}?select=*`);
      }
      return data;
    },

    async importAll(data) {
      const order = ['albums', 'photos', 'skills', 'experiences', 'goals', 'goal_steps', 'habits', 'habit_logs', 'journal', 'tracks'];
      for (const t of [...order].reverse()) {
        const filter = t === 'habit_logs' ? 'date=neq.__none__' : 'id=gte.0';
        await rest(`${t}?${filter}`, { method: 'DELETE' });
      }
      for (const t of order) {
        const rows = data.tables[t] || [];
        if (!rows.length) continue;
        await rest(t, {
          method: 'POST',
          headers: { Prefer: 'return=minimal' },
          body: rows,
        });
      }
      for (const k of ['profile', 'theme', 'visibility']) {
        if (data.settings?.[k]) await store.setSetting(k, data.settings[k]);
      }
      await rest('rpc/sync_sequences', { method: 'POST', body: {} }).catch(() => {});
      dropAll();
    },
  };

  return store;
}

// =========================================================
// 2. LOCAL SQLITE ADAPTER (dùng khi chạy trên máy tính)
// =========================================================
async function createSqliteStore() {
  const { db, UPLOAD_DIR, getSetting, setSetting } = await import('./db.js');

  const store = {
    mode: 'sqlite',
    uploadDir: UPLOAD_DIR,

    async init() {
      await seed(store);
    },

    async getSetting(key, fallback = null) { return getSetting(key, fallback); },
    async setSetting(key, value) { setSetting(key, value); },

    async getSession(token) {
      return db.prepare('SELECT expires FROM sessions WHERE token = ?').get(token) || null;
    },
    async createSession(token, expires) {
      db.prepare('DELETE FROM sessions WHERE expires < ?').run(Date.now());
      db.prepare('INSERT INTO sessions (token, expires) VALUES (?, ?)').run(token, expires);
    },
    async deleteSession(token) {
      db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    },
    async clearSessions() {
      db.prepare('DELETE FROM sessions').run();
    },

    async listRows(table, { filters = [], authed = false } = {}) {
      const cfg = TABLES[table];
      const where = [];
      const params = [];
      for (const [k, v] of filters) { where.push(`t.${k} = ?`); params.push(v); }
      if (!authed && cfg.publicFilter) where.push(cfg.publicFilter);
      const sql = `SELECT ${cfg.select || 't.*'} FROM ${table} t ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY ${cfg.order}`;
      return db.prepare(sql).all(...params);
    },

    async getRow(table, id) {
      return db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(id) || null;
    },

    async insertRow(table, row) {
      const cols = Object.keys(row);
      const info = cols.length
        ? db.prepare(`INSERT INTO ${table} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`).run(...Object.values(row))
        : db.prepare(`INSERT INTO ${table} DEFAULT VALUES`).run();
      return db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(info.lastInsertRowid);
    },

    async updateRow(table, id, row) {
      const cols = Object.keys(row);
      if (cols.length) {
        db.prepare(`UPDATE ${table} SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`).run(...Object.values(row), id);
      }
      return db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(id);
    },

    async deleteRow(table, id) {
      db.prepare(`DELETE FROM ${table} WHERE id = ?`).run(id);
    },

    async listHabitLogs(from, to) {
      return db.prepare('SELECT habit_id, date FROM habit_logs WHERE date BETWEEN ? AND ? ORDER BY date')
        .all(from || '0000-01-01', to || '9999-12-31');
    },

    async toggleHabitLog(habit_id, date, done) {
      const exists = db.prepare('SELECT 1 FROM habit_logs WHERE habit_id = ? AND date = ?').get(habit_id, date);
      const want = done === undefined ? !exists : !!done;
      if (want && !exists) db.prepare('INSERT INTO habit_logs (habit_id, date) VALUES (?, ?)').run(habit_id, date);
      if (!want && exists) db.prepare('DELETE FROM habit_logs WHERE habit_id = ? AND date = ?').run(habit_id, date);
      return { habit_id, date, done: want };
    },

    async uploadFile(buf, _contentType, ext) {
      const name = `${Date.now().toString(36)}-${crypto.randomBytes(6).toString('hex')}${ext}`;
      await fs.promises.writeFile(path.join(UPLOAD_DIR, name), buf);
      return `/uploads/${name}`;
    },

    async removeUploadedFile(url) {
      if (typeof url !== 'string' || !url.startsWith('/uploads/')) return;
      const file = path.join(UPLOAD_DIR, path.basename(url));
      const used = db.prepare('SELECT COUNT(*) AS n FROM photos WHERE url = ?').get(url).n
        + db.prepare('SELECT COUNT(*) AS n FROM albums WHERE cover = ?').get(url).n
        + db.prepare('SELECT COUNT(*) AS n FROM tracks WHERE url = ? OR cover = ?').get(url, url).n;
      const inSettings = db.prepare('SELECT COUNT(*) AS n FROM settings WHERE value LIKE ?').get(`%${url}%`).n;
      if (!used && !inSettings) fs.rm(file, { force: true }, () => {});
    },

    async exportAll() {
      const data = { version: 1, exported_at: new Date().toISOString(), settings: {}, tables: {} };
      for (const k of ['profile', 'theme', 'visibility']) data.settings[k] = getSetting(k, {});
      for (const t of [...Object.keys(TABLES), 'habit_logs']) data.tables[t] = db.prepare(`SELECT * FROM ${t}`).all();
      return data;
    },

    async importAll(data) {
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
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },
  };

  return store;
}

export const storage = IS_SUPABASE ? createSupabaseStore() : await createSqliteStore();
