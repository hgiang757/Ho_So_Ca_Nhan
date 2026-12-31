# ✨ Hồ Sơ Cá Nhân 2027

Trang web hồ sơ cá nhân đầy đủ tính năng cho năm mới:
- **Hồ sơ cá nhân**: Ảnh đại diện, ảnh bìa, họ tên, biệt danh, ngày sinh, nơi sinh, quê quán, nơi ở, nghề nghiệp, châm ngôn, mạng xã hội và thanh tiến độ năm.
- **Kỹ năng cá nhân**: Chia theo nhóm, thanh mức độ thành thạo, ghi chú/chứng chỉ.
- **Kinh nghiệm cá nhân**: Dòng thời gian (công việc, học tập, dự án, thành tích, hoạt động, trải nghiệm sống).
- **Kho ảnh lưu trữ**: Tạo album (công khai hoặc riêng tư), kéo thả tải nhiều ảnh cùng lúc, tự nén ảnh, xem ảnh lớn (lightbox).
- **Kho nhạc lưu trữ**: Tải file nhạc từ máy (MP3, M4A, WAV, OGG, FLAC) hoặc thêm link nhạc trực tiếp, chia danh sách phát, đánh dấu yêu thích ❤️ và trình phát nhạc nổi nghe xuyên suốt khi chuyển trang.
- **Mục tiêu lớn**: Chia mục tiêu thành các bước nhỏ, vòng tròn % tiến độ, hạn hoàn thành, hiệu ứng chúc mừng.
- **Lịch kỷ luật**: Đánh dấu thói quen hằng ngày, chuỗi ngày liên tục (streak), lịch tháng, bản đồ nhiệt cả năm kiểu GitHub, thống kê 7/30 ngày.
- **Nhật ký & Bài học**: Ghi nhật ký, bài học, điều biết ơn kèm tâm trạng, thẻ (tags) và tìm kiếm.
- **Tùy chỉnh giao diện tự do**: 8 chủ đề có sẵn (Hiện đại, Sang trọng, Tươi sáng, Tết rực rỡ, Đại dương, Rừng xanh, Hoàng hôn, Tối giản), sáng/tối, màu chủ đạo, 9 phông chữ, cỡ chữ, bo góc, hình nền (hoặc ảnh nền riêng) và 6 hiệu ứng (tuyết, hoa mai, hoa đào, pháo giấy, sao, pháo hoa).
- **Phân quyền công khai / riêng tư**: Có mật khẩu quản trị; khách chỉ xem được các mục bạn chọn công khai.
- **Sao lưu & khôi phục**: Xuất/nhập dữ liệu JSON.

## Yêu cầu
- Node.js **>= 22.13** (dùng SQLite tích hợp sẵn, **không cần `npm install`**).

## Chạy trên máy tính
```bash
node --disable-warning=ExperimentalWarning server.js
```
Mở trình duyệt tại: **http://localhost:3000**

Lần đầu mở trang, bạn sẽ được yêu cầu tạo **mật khẩu quản trị** (tối thiểu 6 ký tự).

> Nếu muốn chạy ở cổng khác, đặt biến môi trường `PORT` (ví dụ PowerShell: `$env:PORT=8080; node --disable-warning=ExperimentalWarning server.js`).

## Lưu trữ dữ liệu
Toàn bộ dữ liệu và ảnh tải lên nằm trong thư mục `data/`:
- `data/hoso.db` — cơ sở dữ liệu SQLite
- `data/uploads/` — các ảnh đã tải lên

## Đưa lên mạng chạy 24/7

Dự án đã có sẵn `Dockerfile`, `render.yaml` và `fly.toml`.

### Cách 1: Đưa lên Render (dễ nhất, không cần thẻ ngân hàng)
1. Tạo 1 repository mới trên [GitHub](https://github.com/new) (ví dụ `ho-so-2027`).
2. Đẩy mã nguồn từ thư mục này lên GitHub:
   ```bash
   git remote add origin https://github.com/<ten-github-cua-ban>/ho-so-2027.git
   git push -u origin main
   ```
3. Vào [Render.com](https://render.com) → Đăng nhập bằng GitHub → **New** → **Blueprint** → chọn repo `ho-so-2027` → **Apply**.
4. Chờ 1–2 phút là có link dạng `https://ho-so-2027.onrender.com`.

> **Lưu ý về gói Free của Render:** Khi server khởi động lại, ổ đĩa tạm sẽ bị xóa. Bạn nhớ dùng nút **Tải bản sao lưu** trong trang Cài đặt, hoặc gắn Persistent Disk (gói Starter) để lưu vĩnh viễn.

### Cách 2: Đưa lên Fly.io hoặc Railway (lưu dữ liệu SQLite + ảnh vĩnh viễn)
- **Railway**: Kết nối repo GitHub → Railway tự nhận `Dockerfile` → vào mục **Volumes** thêm 1 Volume gắn vào đường dẫn `/data` → bấm **Deploy** để nhận link `https://...up.railway.app`.
- **Fly.io**: Cài `flyctl`, chạy `fly auth login`, đổi tên `app` trong `fly.toml` cho không trùng rồi chạy `fly deploy`. Volume `hoso_data` sẽ tự gắn vào `/data`.
