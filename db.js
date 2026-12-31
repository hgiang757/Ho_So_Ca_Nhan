// Cơ sở dữ liệu SQLite (dùng module có sẵn của Node.js, không cần cài thêm)
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

export const DATA_DIR = process.env.DATA_DIR || path.join(import.meta.dirname, 'data');
export const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

export const db = new DatabaseSync(path.join(DATA_DIR, 'hoso.db'));

db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token   TEXT PRIMARY KEY,
  expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS skills (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  level INTEGER NOT NULL DEFAULT 50,
  category TEXT NOT NULL DEFAULT '',
  icon TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  sort INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS experiences (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL DEFAULT 'work',
  title TEXT NOT NULL,
  org TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  start_date TEXT NOT NULL DEFAULT '',
  end_date TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS albums (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  cover TEXT NOT NULL DEFAULT '',
  is_public INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS photos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  album_id INTEGER NOT NULL REFERENCES albums(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  caption TEXT NOT NULL DEFAULT '',
  taken_at TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS goals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT '',
  deadline TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT '',
  icon TEXT NOT NULL DEFAULT '🎯',
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS goal_steps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  goal_id INTEGER NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  done INTEGER NOT NULL DEFAULT 0,
  sort INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS habits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT '✅',
  color TEXT NOT NULL DEFAULT '',
  sort INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS habit_logs (
  habit_id INTEGER NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  PRIMARY KEY (habit_id, date)
);
CREATE TABLE IF NOT EXISTS journal (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL DEFAULT 'diary',
  title TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL DEFAULT '',
  mood TEXT NOT NULL DEFAULT '',
  tags TEXT NOT NULL DEFAULT '',
  date TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS tracks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  artist TEXT NOT NULL DEFAULT '',
  album TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL,
  cover TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  favorite INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
`);

// Cấu hình các bảng dùng cho API CRUD chung.
// section: phần trang tương ứng (để kiểm tra quyền xem công khai / riêng tư)
export const TABLES = {
  skills: {
    section: 'skills', required: ['name'],
    cols: { name: 'str', level: 'int', category: 'str', icon: 'str', note: 'str', sort: 'int' },
    order: 't.sort, t.id',
  },
  experiences: {
    section: 'experience', required: ['title'],
    cols: { type: 'str', title: 'str', org: 'str', location: 'str', start_date: 'str', end_date: 'str', description: 'str' },
    order: 't.start_date DESC, t.id DESC',
  },
  albums: {
    section: 'gallery', required: ['title'],
    cols: { title: 'str', description: 'str', cover: 'str', is_public: 'bool' },
    order: 't.id DESC',
    select: `t.*,
      (SELECT COUNT(*) FROM photos p WHERE p.album_id = t.id) AS photo_count,
      (SELECT p.url FROM photos p WHERE p.album_id = t.id ORDER BY p.id DESC LIMIT 1) AS last_photo`,
    publicFilter: 't.is_public = 1',
  },
  photos: {
    section: 'gallery', required: ['album_id', 'url'],
    cols: { album_id: 'int', url: 'str', caption: 'str', taken_at: 'str' },
    order: 't.id DESC',
    publicFilter: 'EXISTS (SELECT 1 FROM albums a WHERE a.id = t.album_id AND a.is_public = 1)',
  },
  goals: {
    section: 'goals', required: ['title'],
    cols: { title: 'str', description: 'str', category: 'str', deadline: 'str', color: 'str', icon: 'str', status: 'str' },
    order: "CASE t.status WHEN 'done' THEN 1 ELSE 0 END, CASE WHEN t.deadline = '' THEN 1 ELSE 0 END, t.deadline, t.id",
  },
  goal_steps: {
    section: 'goals', required: ['goal_id', 'title'],
    cols: { goal_id: 'int', title: 'str', done: 'bool', sort: 'int' },
    order: 't.sort, t.id',
  },
  habits: {
    section: 'discipline', required: ['name'],
    cols: { name: 'str', icon: 'str', color: 'str', sort: 'int' },
    order: 't.sort, t.id',
  },
  journal: {
    section: 'journal', required: [],
    cols: { kind: 'str', title: 'str', content: 'str', mood: 'str', tags: 'str', date: 'str' },
    order: 't.date DESC, t.id DESC',
  },
  tracks: {
    section: 'music', required: ['title', 'url'],
    cols: { title: 'str', artist: 'str', album: 'str', url: 'str', cover: 'str', note: 'str', favorite: 'bool' },
    order: 't.favorite DESC, t.id DESC',
  },
};

export function getSetting(key, fallback = null) {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  if (!row) return fallback;
  try { return JSON.parse(row.value); } catch { return fallback; }
}

export function setSetting(key, value) {
  db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
    .run(key, JSON.stringify(value));
}

export const DEFAULT_PROFILE = {
  fullName: 'Tên của bạn',
  nickname: '',
  tagline: 'Sẵn sàng cho một năm bứt phá ✨',
  bio: 'Hãy viết vài dòng giới thiệu về bản thân: bạn là ai, bạn đam mê điều gì và bạn muốn trở thành người như thế nào trong năm mới.',
  birthday: '',
  birthplace: '',
  hometown: '',
  address: '',
  job: '',
  email: '',
  phone: '',
  website: '',
  motto: 'Kỷ luật là cầu nối giữa mục tiêu và thành tựu.',
  avatar: '',
  cover: '',
  socials: { facebook: '', instagram: '', tiktok: '', youtube: '', github: '', linkedin: '' },
};

export const DEFAULT_THEME = {
  preset: 'modern',
  mode: 'auto',
  accent: '',
  font: 'Be Vietnam Pro',
  fontSize: 16,
  radius: 16,
  background: 'gradient',
  bgImage: '',
  effect: 'snow',
};

export const DEFAULT_VISIBILITY = {
  skills: true, experience: true, gallery: true, music: true,
  goals: false, discipline: false, journal: false,
};

// Dữ liệu mẫu cho lần chạy đầu tiên (bạn có thể xóa / sửa thoải mái)
export function seedIfEmpty() {
  if (getSetting('seeded')) return;
  const now = new Date();
  const year = now.getMonth() === 11 ? now.getFullYear() + 1 : now.getFullYear();
  const ins = (sql, ...p) => db.prepare(sql).run(...p).lastInsertRowid;

  setSetting('profile', DEFAULT_PROFILE);
  setSetting('theme', DEFAULT_THEME);
  setSetting('visibility', DEFAULT_VISIBILITY);

  [
    ['Giao tiếp', 75, 'Kỹ năng mềm', '💬'],
    ['Quản lý thời gian', 60, 'Kỹ năng mềm', '⏰'],
    ['Tiếng Anh', 55, 'Ngoại ngữ', '🌏'],
    ['Tin học văn phòng', 80, 'Công nghệ', '💻'],
  ].forEach(([name, level, category, icon], i) =>
    ins('INSERT INTO skills (name, level, category, icon, sort) VALUES (?, ?, ?, ?, ?)', name, level, category, icon, i));

  ins(`INSERT INTO experiences (type, title, org, start_date, description) VALUES (?, ?, ?, ?, ?)`,
    'achievement', `Bắt đầu hành trình ${year}`, 'Bản thân', `${year}-01`,
    'Xây dựng trang hồ sơ cá nhân, đặt ra những mục tiêu lớn và rèn luyện kỷ luật mỗi ngày.');

  [
    ['Ngủ đúng giờ trước 11h15', '🌙', '#6366f1'],
    ['Vận động 30-45 phút', '🏃', '#16a34a'],
    ['Hoàn thành 3 việc quan trọng nhất mỗi sáng', '🎯', '#f59e0b'],
    ['Ghi chép thu chi hằng ngày', '💰', '#0ea5e9'],
    ['Dừng 5 giây trước khi phản bác lúc nóng giận', '🧘', '#ec4899'],
  ].forEach(([name, icon, color], i) =>
    ins('INSERT INTO habits (name, icon, color, sort) VALUES (?, ?, ?, ?)', name, icon, color, i));

  const g1 = ins('INSERT INTO goals (title, description, category, deadline, color, icon) VALUES (?, ?, ?, ?, ?, ?)',
    '1. Kỷ luật & Thể chất', 'Duy trì nền tảng sức khỏe và nhịp sinh học kỷ luật trong suốt năm 2027.',
    'Sức khỏe', `${year}-12-31`, '#16a34a', '💪');
  [
    'Ngủ đúng giờ (trước 11h15, 5 ngày/tuần)',
    'Vận động 3 buổi/tuần (30-45 phút)',
    'Không nghỉ quá 2 ngày liên tiếp',
  ].forEach((t, i) => ins('INSERT INTO goal_steps (goal_id, title, sort) VALUES (?, ?, ?)', g1, t, i));

  const g2 = ins('INSERT INTO goals (title, description, category, deadline, color, icon) VALUES (?, ?, ?, ?, ?, ?)',
    '2. Năng lực lõi', 'Tập trung phát triển chuyên môn, ngoại ngữ và thành tích học tập tại UET.',
    'Học tập', `${year}-12-31`, '#6366f1', '🧠');
  [
    'Đào sâu 1-2 kỹ năng cốt lõi & làm dự án thực tế',
    'Đạt 7.0 IELTS',
    'Đạt học bổng khuyến khích học tập UET',
    'Hoàn thành 3 việc quan trọng nhất mỗi sáng',
  ].forEach((t, i) => ins('INSERT INTO goal_steps (goal_id, title, sort) VALUES (?, ?, ?)', g2, t, i));

  const g3 = ins('INSERT INTO goals (title, description, category, deadline, color, icon) VALUES (?, ?, ?, ?, ?, ?)',
    '3. Tài chính cá nhân', 'Xây dựng thói quen quản lý tiền bạc thông minh và tư duy tài chính vững vàng.',
    'Tài chính', `${year}-12-31`, '#f59e0b', '💰');
  [
    'Ghi chép thu chi & chờ 24h trước khi mua sắm',
    'Trích tích lũy cố định 10-20% thu nhập',
    'Học kiến thức tài chính & kinh doanh nền tảng',
  ].forEach((t, i) => ins('INSERT INTO goal_steps (goal_id, title, sort) VALUES (?, ?, ?)', g3, t, i));

  const g4 = ins('INSERT INTO goals (title, description, category, deadline, color, icon) VALUES (?, ?, ?, ?, ?, ?)',
    '4. Con người & Giao tiếp', 'Mở rộng kết nối chất lượng, kiểm soát cảm xúc và gắn kết hơn với gia đình.',
    'Các mối quan hệ', `${year}-12-31`, '#ec4899', '🤝');
  [
    'Tham gia ít nhất 1 môi trường mới',
    'Dừng 5 giây trước khi phản bác lúc nóng giận',
    'Gọi điện hỏi thăm gia đình mỗi tuần',
  ].forEach((t, i) => ins('INSERT INTO goal_steps (goal_id, title, sort) VALUES (?, ?, ?)', g4, t, i));

  ins('INSERT INTO journal (kind, title, content, mood, tags, date) VALUES (?, ?, ?, ?, ?, ?)',
    'lesson', `Bài học khi bước sang năm ${year}`,
    'Mục tiêu lớn chỉ thành hiện thực khi được chia thành những việc nhỏ làm mỗi ngày.\n\nĐừng chờ có động lực mới bắt đầu. Hãy bắt đầu, rồi động lực sẽ đến.',
    '🙏', 'năm mới, kỷ luật', `${year - 1}-12-31`);

  ins('INSERT INTO albums (title, description, is_public) VALUES (?, ?, ?)',
    `Kỷ niệm ${year}`, 'Những khoảnh khắc đáng nhớ trong năm.', 1);

  setSetting('seeded', true);
}
