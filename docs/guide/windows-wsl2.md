# Dựng video phát hành trên Windows (WSL2)

Video phát hành dựng trên Linux, vì Chrome trên Windows vẽ khung hình không giống nhau giữa các lần dựng (quyết
định O17). Trên máy Windows, Windows chỉ để viết, xem thử, `vedee check` và `vedee lint`; `vedee render` cho bản
phát hành chạy trong Ubuntu qua WSL2.

1. Bật WSL2 và cài Ubuntu (PowerShell chạy bằng quyền quản trị, rồi khởi động lại máy):

   ```powershell
   wsl --install -d Ubuntu
   ```

2. Trong Ubuntu, cài ffmpeg, Python và các thư viện Chrome cần để vẽ khung hình:

   ```bash
   sudo apt-get update
   sudo apt-get install -y ffmpeg python3 python3-venv git curl \
     libnss3 libdbus-1-3 libatk1.0-0 libasound2t64 libxrandr2 libxkbcommon0 libxfixes3 \
     libxcomposite1 libxdamage1 libgbm1 libcups2
   ```

   Ubuntu 22.04 gọi gói âm thanh là `libasound2`, không có đuôi `t64`.

3. Cài Node đúng phiên bản trong `package.json` (`engines`: 20.19+, 22.13+ hoặc 24+), ví dụ bằng nvm:

   ```bash
   curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.1/install.sh | bash
   source ~/.bashrc && nvm install 22
   ```

4. Đặt workspace (ví dụ vedee-studio) trong hệ file của Linux, như `~/vedee-studio`. Không đặt ở `/mnt/c`:
   đọc ghi qua ổ Windows chậm hơn nhiều lần và làm hỏng quyền file.

   ```bash
   git clone <địa chỉ vedee-studio> ~/vedee-studio && cd ~/vedee-studio
   git config core.autocrlf input
   npm ci
   ```

5. Cài giọng đọc VieNeu vào `.venv` của workspace (Vedee tự tìm ở đó; ở chỗ khác thì đặt `VEDEE_PYTHON` trỏ tới
   Python của venv):

   ```bash
   python3 -m venv .venv && .venv/bin/pip install -r node_modules/vedee/core/pipeline/requirements.txt
   ```

6. Chrome cho Remotion: lần dựng đầu tiên Remotion tự tải Chrome Headless Shell về, nên chỉ cần có mạng. Nếu
   dựng báo thiếu thư viện, quay lại bước 2.

7. Kiểm tra máy:

   ```bash
   npx vedee doctor
   ```

   `doctor` báo workspace, Claude, công cụ ảnh, Python có VieNeu, ffmpeg, mô hình giọng đọc và ổ đĩa trống. Nó không
   kiểm Chrome: lỗi Chrome chỉ hiện khi dựng. Đăng nhập Claude Code trong Ubuntu bằng `claude` (đăng nhập bên Windows
   không dùng được ở đây), hoặc đặt `ANTHROPIC_API_KEY`.
