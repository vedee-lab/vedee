# 0007. Mỗi phiên bản là một tag, do CI gắn

Trạng thái: đã duyệt (28/11/2026, chủ kênh)
Ngày: 28/11/2026

## Bối cảnh

Đến 28/11/2026, tag là việc người hoặc agent tự làm: `CLAUDE.md` liệt kê khi nào phải tag ngay, khi nào tag ở mốc,
khi nào không bao giờ tag, và workspace tạm ghim commit trong lúc chờ tag. Số đo ngày 28/11/2026:

- Tag mới nhất `v0.2.22`, `core/VERSION` là `0.2.27`, `main` đi trước tag 40 commit.
- vedee-studio ghim `github:vedee-lab/vedee#a934c3f` "until the v0.2.27 tag" (nhánh `chore/vedee-0-2-27`).
- Phiên Claude Code trên đám mây đẩy được nhánh, mở và gộp pull request, chạy workflow, nhưng không đẩy được tag
  và không xoá được nhánh (proxy git trả 403). Chủ kênh giao việc cho các phiên đó, nên tag không ai gắn được.
- Thứ giữ video đã duyệt là `core/VERSION` và `vedee stamp` (`picture`), không phải tag (`CLAUDE.md`, Shipping).

## Các phương án

| Phương án | Được | Mất |
|---|---|---|
| Giữ nguyên, người gắn tag ở mốc | Ít tag | Phiên đám mây không gắn được; ghim commit kéo dài; nhiều quy tắc về thời điểm tag |
| A. Bỏ tag, workspace ghim SHA của `main` | Một cách cài | `package.json` khó đọc; mất danh sách bản phát hành |
| **B. CI gắn `v` + `core/VERSION` khi version mới và CI xanh trên `main`** | Không ai phải đẩy tag; tên dễ đọc; quy tắc "khi nào tag" thành "khi nào nâng version" | Nhiều tag hơn (mỗi lần nâng version một tag) |

## Quyết định

Chọn B. Job `release` trong `.github/workflows/check.yml` chạy sau `check`, `render` và `e2e` trên mỗi lần đẩy
vào `main`; nếu chưa có tag `v<VERSION>` thì gắn tag có chú thích vào commit đó bằng token của workflow. Không ai
đẩy tag bằng tay. Phát hành nghĩa là nâng `core/VERSION` (và `package.json`). Version chỉ nâng cho thay đổi mà một
workspace có thể cần: renderer (bắt buộc, như trước), luật hoặc kiểm tra mới, thay đổi schema hay trường, bản sửa
để workspace chạy được, một mốc. Tài liệu, test hay CI một mình không nâng version, nên không ra tag.

## Hệ quả

- Việc "gom các lần đổi `picture` để mỗi video cũ chỉ lock một lần" chuyển sang phía workspace: workspace chọn tag
  nào để chuyển lên (ở mốc), không phải chuyển lên mọi tag. vedee-studio vẫn chỉ đổi tag qua một pull request riêng.
- Ghim commit chỉ còn cho trường hợp hiếm: cần một bản sửa chưa nâng version.
- Lần đầu job chạy trên `main` (`core/VERSION` 0.2.27) sẽ gắn `v0.2.27`; vedee-studio bỏ ghim `a934c3f` và cài theo
  tag đó (đúng kế hoạch O11 ở [roadmap.md](../roadmap.md): một tag sau Q1a).
- Nếu tổ chức GitHub chỉ cho token của workflow quyền đọc, job sẽ lỗi khi đẩy tag; khi đó bật quyền ghi cho
  workflow ở cài đặt của repo (Settings → Actions → General → Workflow permissions).
- Xoá nhánh sau khi gộp: bật "Automatically delete head branches" ở cài đặt repo, vì phiên đám mây không xoá được.
