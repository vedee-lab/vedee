# 0002. Cảnh `tableau` thay cho track vật xuyên cả video

> **Số hiệu luật trong tài liệu này là số cũ** (trước 29/11/2026, khi 16 luật gộp thành chín luật L-001…L-009). Bảng cũ → mới: [`docs/laws-v2.md`](../laws-v2.md). Giữ nguyên để đọc lịch sử.

Trạng thái: đã duyệt (28/11/2026, chủ kênh). `carry` đã bỏ (28/11/2026): vật chỉ sống trong một cảnh
Ngày: 27/11/2026

## Bối cảnh

Để làm kiểu hình "đồ vật của đề tài biến đổi theo lời đọc", đề xuất đầu tiên là một track vật chạy song song với các
cảnh, vẽ ở tầng chung trên toàn video. Ba agent thiết kế phản biện độc lập ngày 27/11/2026 và cùng chỉ ra rằng hướng
này va với cấu trúc hiện có:

- Máy quay (trôi, phóng tới 2 lần, rung) và chuyển cảnh gắn vào từng cảnh (`core/renderer/Video.tsx`). Một tầng
  ngoài cảnh không đi theo máy quay; một tầng trong cảnh mất khi cảnh hết; một tầng dưới cảnh bị chuyển cảnh kiểu
  phủ vẽ đè.
- Mốc lời tính theo từng cảnh và chỉ tìm trong lời của cảnh đó (`findCue` trong `core/renderer/timing.ts`). Một cảnh
  không được trải qua hai chương.
- Mọi bộ duyệt sẵn có (mốc, tên hình, L-010, tiếng động, danh sách hình cho đạo diễn) chỉ đọc trong `props` của cảnh.
  Vật nằm ngoài `props` sẽ lọt qua tất cả.
- Video mẫu cũng chỉ có 1 điểm cắt cảnh: sự liền mạch của nó đến từ một cảnh dài, không phải từ vật vượt qua ranh
  giới cảnh.

## Các phương án

| Phương án | Được | Mất |
|---|---|---|
| Track vật xuyên video | Vật đi qua mọi ranh giới | Va máy quay, chuyển cảnh, mốc lời; lọt mọi kiểm tra hiện có; đổi schema storyboard |
| **Cảnh `tableau`**: một cảnh trải nhiều câu, vật và các bước nằm trong `props` | Dùng lại mọi kiểm tra, mốc, tiếng động; schema không đổi | Vật không tự đi qua ranh giới cảnh |
| `tableau` cộng `carry` (nối hai `tableau` liền nhau) | Có cả hai | `carry` phải ép cắt cảnh và tắt máy quay |

## Quyết định

Làm cảnh `tableau` ([animation.md](../plan/animation.md)). Tên `stage` đã dùng cho lớp nền và một bước pipeline, nên dùng
`tableau`, `cast`, `steps`. `carry` chỉ làm khi thí điểm thật sự cần (bước G6 trong roadmap.md).

## Hệ quả

- Schema storyboard không đổi; thêm một mục catalog, một hàm kiểm tra chỉ chạy với `tableau`.
- 4 video cũ không bị kiểm tra mới chặn.
- Kết vòng (vật mở đầu trở lại cuối video) làm bằng một `tableau` khác dùng lại cùng hình, không phải bằng vật đi xuyên.
- Xem lại nếu có từ hai video cần vật đi qua ranh giới mà một cảnh dài không làm được.
