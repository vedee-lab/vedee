# 0008. Provider registry và router thay cho vệ tinh

Trạng thái: đã duyệt (28/11/2026, chủ kênh, qua điều phối)
Ngày: 28/11/2026

Thay: quyết định D1, D2, D3 ở [host-mode.md](../plan/host-mode.md) mục 3; sửa D11 và giai đoạn H4 ở đó; thay mục 1 và hai
chiều "đẩy/kéo" của [providers.md](../plan/providers.md) (trước là `satellites.md`).

## Bối cảnh

- Từ 27/11/2026, Vedee gọi mọi nền tảng AI là "vệ tinh", với hai chiều "đẩy" (Vedee gọi lệnh) và "kéo" (vệ tinh hỏi
  `vedee next`, nộp `vedee submit`). Muse được khai báo là vệ tinh vẽ ảnh raster của vedee-studio
  (`vedee.tools.json`: `{ "name": "muse", "satellite": true, "waitMinutes": 120 }`) và có quy trình riêng trong
  `CLAUDE.md` của studio (nhánh `muse/<project>-art`, pull request trên GitHub).
- Trên thực tế Muse chưa nộp ảnh nào: bánh mì không có hình raster (P7 ở host-mode.md); cơm tấm chờ Muse 2 hình từ
  07:47 tới khi chủ kênh cho vẽ vector lúc 07:50 (28/11). Vì Muse đứng đầu danh sách và mục vệ tinh luôn "có"
  (`core/pipeline/imagegen.mjs:31-41`), `agy` khai báo ngay sau nó không bao giờ được dùng (D3).
- `ask()` (`core/pipeline/llm.mjs`) chỉ biết Claude, qua `claude -p` hoặc Anthropic API; không biết model nào đang
  dùng, bằng gói đăng ký hay API, và không tách được người duyệt khỏi người làm theo model (D11).
- Các từ "vệ tinh", "đẩy/kéo", "chủ nhà" không phải thuật ngữ mà các nhà cung cấp và agent khác dùng; agent đọc
  tài liệu của Vedee phải đoán nghĩa.

## Các phương án

| Phương án | Được | Mất |
|---|---|---|
| Giữ vệ tinh, chờ Muse | Không phải làm gì | Ảnh raster phụ thuộc một nền tảng chưa nộp được ảnh nào; mỗi video chờ tới hạn rồi vẽ vector |
| Muse thành chủ nhà (D2 cũ, H4) | Muse IDE chạy trọn video | Vẫn gắn Vedee với một sản phẩm; ảnh raster vẫn không có đường tự động |
| Provider registry và router theo thuật ngữ chuẩn | Vedee tự nhận ra provider phổ biến (Anthropic, OpenAI, Google, Antigravity), biết subscription hay API, xác minh capability bằng probe thật, chọn theo capability và chất lượng, tách reviewer khỏi maker | Phải viết adapter cho từng provider; API tính tiền; tên model đổi nhanh |

## Quyết định

Chọn provider registry và router.

- **Thuật ngữ** theo [glossary.md](../../glossary.md): provider, model, access (`subscription` | `api`), interface
  (`cli` | `http` | `host`), endpoint, credential (chỉ từ biến môi trường), quota, capability (`text`,
  `structured-output`, `vision`, `image-generation`, `svg-generation`, `web-search`), sync-call (thay "đẩy"),
  async-submission (thay "kéo", qua `vedee next` và `vedee submit`), timeout (thay `waitMinutes`), fallback,
  capability-probe, router, routing-policy, host-provider. Không dùng "vệ tinh", "đẩy/kéo", "chủ nhà", "Muse" trong
  tài liệu và cấu hình mới.
- **Gỡ Muse** khỏi vai trò hạ tầng tạo ảnh: bỏ mục `muse` trong `vedee.tools.json` và quy trình Muse trong `CLAUDE.md`
  của vedee-studio (sau khi cơm tấm qua cổng video). Ảnh đã vẽ và file khoá của các video cũ không đổi.
- **Registry** (`core/pipeline/providers/`): bốn provider đã biết; capability chỉ được tính khi một capability-probe
  thật chạy trên máy đó (`vedee doctor --probe`); kết quả giữ ở `.vedee/providers.json` của workspace.
- **Router**: capability trước (research, verify cần `web-search`; ảnh cần `image-generation`), rồi quota, rồi D11
  (reviewer là provider khác maker khi có từ hai provider đủ capability), rồi chất lượng (O8), cùng chất lượng thì
  subscription trước API. Ảnh hết provider vẽ thì fallback `svg-generation`. Provider không vào dấu vân tay.
- **Ảnh raster** đi qua provider phổ biến (OpenAI, Google, Antigravity) bằng sync-call; async-submission
  (`vedee submit`) vẫn còn cho nơi không gọi trực tiếp được, chỉ dùng khi không còn provider vẽ trực tiếp, và đều qua
  `checkRasterImage`.
- **Tương thích**: giữ `raster` làm tên chính; `vedee.tools.json` cũ (`image[]`, `satellite`, `waitMinutes`) đọc được
  mãi qua alias; tên trường cũ trong schema và dữ liệu đã khoá giữ nguyên, nên 4 video cũ không phải lock lại.
- **Thứ tự**: H2 (registry) và H3 (router) làm ngay sau H1, trước G ([roadmap.md](../plan/roadmap.md)).

## Hệ quả

- Dễ hơn: một máy có khoá OpenAI hoặc Google, hay `agy` đã đăng nhập, có ảnh raster ngay; `vedee doctor --json` nói
  rõ provider nào dùng được, bằng access nào, đã xác minh capability nào; reviewer tách khỏi maker theo model.
- Khó hơn: chất lượng không đều giữa các model (chữ vẫn mặc định Anthropic tới khi có số đo; mọi đầu ra vẫn qua kiểm
  tra máy và đạo diễn); kết quả tìm web khác nhau (chỉ provider có `web-search` đã xác minh làm research, verify);
  chi phí API (probe chỉ chạy khi gọi rõ, ngân sách theo dự án trong `routing.budget`); tên model đổi nhanh (một bảng
  trong `registry.mjs`, đè được bằng cấu hình).
- Việc phải làm: các pull request của làn M ([roadmap.md](../plan/roadmap.md), mục "Làn"); `docs/plan/providers.md` và
  `docs/guide/provider-guide.md` thay hai tài liệu vệ tinh.
- Xem lại khi: có số đo pha × provider (số lần đạo diễn trả lại, chi phí), hoặc một provider phổ biến mới có API.
