---
id: AGY-01
title: Tổng quan & Kiến trúc Hệ thống AGY Remote Hub & Quota Pool Manager
project: AGY-Remote-Hub
owner: Ryan Truong
status: APPROVED
tags: [antigravity, agy-remote-hub, quota-pool, zero-proxy, auto-warm, auto-rotator, keychain, tmux, pwa]
---

# 1. Tổng Quan & Mục Tiêu Hệ Thống

**AGY Remote Hub & Quota Pool Manager** là hệ sinh thái không gian làm việc từ xa (Remote Hybrid Workspace) và quản lý hạn ngạch tài khoản Antigravity AI Pro vận hành 24/7 trên macOS. Hệ thống được thiết kế để phục vụ việc lập trình cặp (Pair Programming) liên tục, hỗ trợ lập trình viên điều khiển, giám sát và tương tác với các AI Agent mọi lúc mọi nơi từ cả máy tính và điện thoại thông minh (iPhone / Android).

### Các Trụ Cột Cốt Lõi:
- **Zero-Proxy Direct (100% Policy-Safe)**: Toàn bộ kết nối từ Antigravity CLI tới các endpoint Google Gemini/Claude đều là kết nối TLS nguyên bản trực tiếp từ IP máy Mac. Không sử dụng HTTP Proxy trung gian hoặc can thiệp MITM nhằm loại bỏ triệt để nguy cơ vi phạm chính sách Google Abuse Detection.
- **24/7 Persistent Workspace**: Sử dụng `tmux` kết hợp `caffeinate` và Cloudflare Zero-Trust Tunnel để duy trì phiên làm việc không bị gián đoạn khi gập máy hoặc mất kết nối mạng.
- **Autonomous Quota Pool**: Quản trị cụm 7 tài khoản Google AI Pro (Gemini 3.8 Flash, Gemini Pro, Claude Sonnet 5.5), tự động phát hiện cạn kiệt Quota, tự xoay tài khoản và tự tiếp tục tác vụ mà không cần người dùng thao tác thủ công.
- **Mobile-First PWA Console**: Bảng điều khiển Quota và Web Terminal Gateway tối ưu riêng cho mobile với giao diện Linear Dark Zinc 950, thời gian nạp dưới 0.1s, không giật lag và không đè phần tử.

---

# 2. Kiến Trúc Không Gian Làm Việc (Tmux 3-Window Layout)

Mỗi dự án (Hub) được khởi tạo độc lập qua lệnh `./scripts/hub.sh start <session_name> [profile] [project_dir]` với cấu trúc 3 cửa sổ chuẩn:

```text
+-----------------------------------------------------------------------------------+
|                           AGY Remote Hub Workspace Layout                         |
+-----------------------------------------------------------------------------------+
| Window 1: [agy]   | Phiên Antigravity CLI chính, GOMAXPROCS=2, auto-continue      |
| Window 2: [git]   | Quản lý version control: status, diff, log, commit, branch     |
| Window 3: [srv]   | Chạy tiến trình nền: backend servers, test runners, compilers |
+-----------------------------------------------------------------------------------+
```

- **Tối ưu hóa CPU Go Runtime**: Mọi phiên đều thiết lập `export GOMAXPROCS=2` để ngăn hiện tượng CPU 100% do tranh chấp Go runtime scheduler trên Apple Silicon.
- **Tách biệt Profile độc lập**: Hỗ trợ thư mục cấu hình riêng tại `~/.agy-profiles/<profile_name>` cho phép chạy song song nhiều hub mà không ghi đè cài đặt của nhau.

---

# 3. Cơ Chế Quản Lý Hạn Ngạch & Staggered Auto-Warm

Hệ thống quản lý cụm 7 tài khoản Pro thông qua daemon `scripts/agy-pool.py` (Port 7682):

### 3.1 Bảng Phân Bổ Tài Khoản Quota Pool
1. `ryantruong19122003@gmail.com`: Tài khoản Active mặc định (100% 5h, 99% tuần).
2. `dattruong19122003@gmail.com`: Standby 1 (100% 5h, 99% tuần).
3. `zerotrace.dev777@gmail.com`: Standby 2 (100% 5h, 56% tuần).
4. `ryantruong20031912@gmail.com`: Standby 3 (100% 5h, 99% tuần).
5. `dat19122003it@gmail.com`: Standby 4 (100% 5h, 99% tuần).
6. `ngothimyhuyen602@gmail.com`: Standby 5 (Đang phục hồi, tuần 0% - tạm khóa mồi).
7. `ryantruong1912@gmail.com`: Disabled (Tài khoản dự phòng khóa cứng).

### 3.2 Cơ Chế Làm Ấm So-Le Tự Động (Staggered Auto-Warm Daemon)
- **Chu kỳ thực thi**: Chạy ngầm mỗi 60 phút (`time.sleep(3600)`) trong một daemon thread độc lập.
- **Tiêu chí mồi an toàn**: Chỉ chọn các tài khoản Standby đang ở mức 100% 5h (chưa bắt đầu đếm giờ) VÀ hạn ngạch tuần $\ge 15\%$.
- **Mục tiêu**: Gửi 1 prompt tối thiểu (2 token) để kích hoạt đồng hồ đếm ngược 5 giờ (Rolling 5h Reset Window) trước khi người dùng cần tới, giúp tài khoản luôn trong trạng thái sẵn sàng xoay vòng.
- **Bảo vệ an toàn Quota tuần**: Tài khoản có Quota tuần dưới 15% sẽ tự động bị bỏ qua (`WEEKLY_CRITICAL`) để tránh lãng phí.

---

# 4. Cơ Chế Giám Sát & Xoay Tài Khoản Tự Động (Auto-Rotator Daemon)

File thực thi: `scripts/agy-watcher.sh all`

### 4.1 Quy Trình Xử Lý 6 Bước Tự Động (Hands-off 100%):
1. **Quét cục bộ (Tail-only)**: Mỗi 6 giây kiểm tra 20 dòng đuôi (`-S -20`) và 5 dòng đáy (`-S -5`) của cửa sổ `agy` trong toàn bộ các tmux session đang chạy (`mynotch`, `personal-kb-`, ...).
2. **Nhận diện lỗi Quota thực sự**: Khớp chính xác các chuỗi lỗi ngắt:
   - `⚠ Your AI credits balance is too low to continue.`
   - `RESOURCE_EXHAUSTED` / `Resource has been exhausted`
   - `Quota exceeded` / `429 Too Many Requests`
   *(Tuyệt đối bỏ qua nhãn trạng thái vô hại `AI: Out of credits` trên status bar và chỉ xử lý khi AI đang rảnh tại dấu nhắc `>`)*.
3. **Bỏ qua khi bận (Busy State Guard)**: Nếu phát hiện các cờ thực thi (`esc to cancel`, `Thinking...`, `Running command...`, `Reading file...`), watcher bỏ qua để không ngắt ngang tác vụ.
4. **Xoay Token Nguyên Tử**: Gọi `python3 scripts/agy-pool.py next` để chọn tài khoản Pro có Quota cao nhất và cập nhật đồng thời cả 6 kho lưu trữ (đặc biệt là macOS Keychain).
5. **Khởi động lại mượt mà (Seamless Relaunch)**:
   - Gửi tín hiệu `kill -TERM` tới tiến trình `agy`.
   - Xóa lịch sử terminal cũ (`tmux clear-history`).
   - Relaunch `agy --continue --dangerously-skip-permissions` để kết nối lại đúng conversation.
6. **Tự động Bơm Prompt Khôi Phục (Prompt Injection)**:
   - Chờ dấu nhắc lệnh `>` hiển thị sẵn sàng (tối đa 25 giây).
   - Tự động gửi phím: `Tiếp tục công việc đang dở.` + Enter.
   - AI tiếp tục lập trình ngay lập tức mà người dùng không cần chạm vào máy.

### 4.2 Chốt An Toàn Circuit Breaker
- Giới hạn tối đa **3 lần đổi / 300 giây**. Nếu vượt ngưỡng (toàn bộ pool cạn kiệt), daemon tự động ngủ 10 phút để bảo vệ hệ thống và gửi thông báo khẩn qua macOS Notification.

---

# 5. Kiến Trúc Xác Thực Chained Authentication & macOS Keychain

### 5.1 Thứ Tự Ưu Tiên Xác Thực Trong Antigravity CLI (macOS):
```text
1. keyringAuth (github.com/zalando/go_keyring) ──► macOS Keychain (Service: gemini, Account: antigravity)
2. fileAuth                                    ──► ~/.gemini/antigravity-cli/antigravity-oauth-token
```
Khi khởi động, `agy` luôn ưu tiên kiểm tra **macOS Keychain** trước. Nếu Keychain có token hợp lệ chưa hết hạn, `agy` sẽ sử dụng Keychain và hoàn toàn bỏ qua file token trên ổ đĩa.

### 5.2 Cơ Chế Đồng Bộ Nguyên Tử 6 Kho Lưu Trữ (`switch_to_account`):
Để đảm bảo UI Dashboard và Terminal không bao giờ bị lệch pha, mỗi thao tác đổi tài khoản bắt buộc đồng bộ đồng thời 6 vị trí:
1. **macOS Keychain**: Ghi đè bằng lệnh hệ thống `security add-generic-password -U -s gemini -a antigravity -w go-keyring-base64:<payload>`.
2. **CLI Active Token**: `~/.gemini/antigravity-cli/antigravity-oauth-token`.
3. **Workspace Profiles**: `~/.agy-profiles/*/antigravity-oauth-token`.
4. **Jetski Standalone**: `~/.gemini/jetski-standalone-oauth-token`.
5. **OAuth Credentials**: `~/.gemini/oauth_creds.json`.
6. **Google Accounts Meta**: `~/.gemini/google_accounts.json`.

---

# 6. Giao Diện Người Dùng & Bảng Điều Khiển PWA (Port 7682)

File: `docs/ACCOUNT_DASHBOARD.html`

- **Thẩm mỹ Linear Dark Zinc 950**: Nền tối `#09090b`, viền hairline 1px `#27272a`, font native `ui-monospace` (loại bỏ hoàn toàn CDN ngoài, triệt tiêu lỗi nhấp nháy font FOIT).
- **Responsive Tuyệt Đối (Zero-Collision Layout)**:
  - Header co giãn 1 hàng: `[AG] AGY Hub` bên trái, nút `[ ← Terminal ]` và `[ Làm mới ]` bên phải.
  - Bảng tài khoản dạng Card Stream trên màn hình nhỏ ($\le 640\text{px}$), ẩn hoàn toàn bảng table 800px để tránh tràn màn hình.
  - Khay hành động 3 nút tiện ích: `🔥 Warm Pool`, `🔄 Sync Quota`, `⚡ Auto-Next`.
- **Chuẩn PWA Standalone**: Hỗ trợ cài đặt trực tiếp ra màn hình chính điện thoại (Add to Home Screen) trên Safari iOS và Chrome Android, chạy toàn màn hình không có thanh địa chỉ trình duyệt.

---

# 7. Danh Mục Lệnh Thường Dùng & Vận Hành

| Tác vụ | Lệnh thực thi |
| :--- | :--- |
| **Khởi động Hub mới** | `./scripts/hub.sh start <session-name> [profile] [dir]` |
| **Kiểm tra trạng thái toàn hệ thống** | `./scripts/hub.sh status` |
| **Dừng hệ thống Web Gateway & Daemons**| `./scripts/hub.sh stop [session-name]` |
| **Xoay sang tài khoản có Quota cao nhất**| `python3 scripts/agy-pool.py next` |
| **Chuyển đổi thủ công tài khoản** | `python3 scripts/agy-pool.py switch <email>` |
| **Làm ấm thủ công 1 tài khoản** | `python3 scripts/agy-pool.py warm <email>` |
| **Kiểm tra log giám sát xoay tài khoản**| `tail -f logs/watcher.log` |
| **Kiểm tra log làm ấm tự động** | `tail -f logs/auto-warm.log` |
| **Reload nhanh trong terminal** | `/reload` (kết hợp tự đổi tài khoản và nạp lại) |
