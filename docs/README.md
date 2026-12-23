# Tài liệu Vedee

Mục lục mọi tài liệu của Vedee. Mỗi tài liệu nằm đúng một thư mục theo mục đích; quy tắc viết ở cuối trang.

## Đọc gì trước

| Bạn là | Đọc |
|---|---|
| Chủ kênh | [plan/vision.md](plan/vision.md) → [plan/roadmap.md](plan/roadmap.md) → [plan/metrics.md](plan/metrics.md) |
| Người viết code, agent làm việc trên Vedee | `CLAUDE.md` ở gốc kho (quy tắc) → [`blueprint.md`](../blueprint.md) (cấu trúc một trang) → [`README.md`](../README.md) (vận hành) → [`glossary.md`](../glossary.md) |
| Người mới, muốn hiểu một video đi qua những file nào | [guide/project-anatomy.md](guide/project-anatomy.md) |
| Agent của một provider, nộp việc bằng `vedee next` / `vedee submit` | [guide/provider-guide.md](guide/provider-guide.md) |
| Agent có shell lái cả một video (`vedee answer`) | [guide/host-guide.md](guide/host-guide.md) |
| Người làm phần hình động | [plan/animation.md](plan/animation.md) → [adr/](adr/README.md) |

## Cấu trúc

| Thư mục | Chứa | Giữ đúng với code? |
|---|---|---|
| `guide/` | Hướng dẫn làm việc: cho agent, cho người mới | Có, sửa cùng pull request đổi lệnh |
| `reference/` | Tra cứu hợp đồng, schema, luật | Có |
| `plan/` | Hướng đi và việc sẽ làm: tầm nhìn, lộ trình, chỉ số, kế hoạch từng mảng | Dòng `Trạng thái` ở đầu phải đúng |
| `adr/` | Quyết định kiến trúc, mỗi file một quyết định, không viết lại | Chỉ thay bằng ADR mới |
| `archive/` | Đã xong hoặc đã thôi áp dụng, giữ để đọc lịch sử | Không cập nhật |

Ở gốc kho: `CLAUDE.md` (quy tắc), `blueprint.md` (cấu trúc), `README.md` (cài đặt, lệnh), `glossary.md` (thuật ngữ).
Luật nằm trong [`core/laws.json`](../core/laws.json) (`vedee law list`); quy tắc cho workspace của kênh nằm trong
[`core/workspace/template/CLAUDE.md`](../core/workspace/template/CLAUDE.md).

## Danh sách

### Hướng dẫn (`guide/`)

| Tài liệu | Nội dung |
|---|---|
| [guide/project-anatomy.md](guide/project-anatomy.md) | Một thư mục dự án qua từng pha: file nào do ai ghi |
| [guide/provider-guide.md](guide/provider-guide.md) | Agent làm việc với Vedee, nộp bằng async-submission; `next --json` trỏ tới trang này |
| [guide/host-guide.md](guide/host-guide.md) | Agent lái Vedee: bật host, đọc phiếu, `vedee answer`, song song và khoá, phát lại |
| [guide/world.md](guide/world.md) | Viết thế giới 3D riêng cho một video, dựng nháp, cho chạy nhanh |
| [guide/windows-wsl2.md](guide/windows-wsl2.md) | Dựng video phát hành trên Windows qua WSL2 |

### Tra cứu (`reference/` và luật)

| Tài liệu | Nội dung |
|---|---|
| [reference/pipeline.md](reference/pipeline.md) | Hai người dẫn và vòng làm việc, kênh và dự án chia nhau quyết định, bốn lớp dữ liệu |
| [reference/video-standard.md](reference/video-standard.md) | Bộ quy chuẩn video: năm lớp theo 12 pha, kiểm kê máy kiểm, hệ số mức trung bình (08/12/2026) |
| [reference/laws.md](reference/laws.md) | Cách luật được giữ: kiểm tra máy, `CHECK_SINCE`, luật bản đồ |
| [reference/renderer.md](reference/renderer.md) | Nền, âm thanh, hiệu ứng hình, thư viện cảnh và kiểm tra số liệu, chữ; nâng Remotion |
| [reference/raster-images.md](reference/raster-images.md) | Công cụ tạo ảnh, nộp ảnh từ ngoài, Antigravity CLI |
| [reference/reproducibility.md](reference/reproducibility.md) | Vân tay, khoá, vì sao dựng lại ra đúng một video |
| [reference/releasing.md](reference/releasing.md) | Nâng version, `vedee stamp`, tag (cho sản xuất) |
| [reference/contracts.md](reference/contracts.md) | Hợp đồng giữa Vedee và các tác nhân: 15 call, phiếu, `next --json`, `submit`, router. Đối chiếu với code ở core 0.2.57 (04/12/2026) |
| [laws-v2.md](laws-v2.md) | Bảng luật cũ (16) → mới (9), ngưỡng, ví dụ. Nằm ở gốc `docs/` vì `core/laws.json` trỏ tới |

### Kế hoạch (`plan/`)

| Tài liệu | Nội dung |
|---|---|
| [plan/vision.md](plan/vision.md) | Tầm nhìn kỹ thuật: mục tiêu, nguyên tắc, việc không làm |
| [plan/roadmap.md](plan/roadmap.md) | **Thứ tự làm việc duy nhất**: giai đoạn, cổng, trạng thái |
| [plan/metrics.md](plan/metrics.md) | Định nghĩa chỉ số, nguồn dữ liệu, mốc, mục tiêu |
| [plan/host-mode.md](plan/host-mode.md) | Chi tiết giai đoạn N, Q, H, C (nền móng, chất lượng, host-provider, video cũ) |
| [plan/providers.md](plan/providers.md) | Provider registry, capability-probe, router, ảnh raster qua sync-call và async-submission |
| [plan/animation.md](plan/animation.md) | Hệ thống hình động và thiết kế cảnh `tableau` |
| [plan/l008-drift.md](plan/l008-drift.md) | Đề xuất đưa số `drift` vào `tolerance` của L-008 (chờ chủ kênh) |

### Quyết định

[adr/](adr/README.md): 0001 đến 0029. ADR 0014 bị 0016 thay (bỏ giao thức Orchestrator/Builder/Reviewer); ADR 0015 còn đúng
phần luồng sự kiện, phần "một người giữ `main`" thôi áp dụng từ 0016.

### Lưu trữ (`archive/`)

| Tài liệu | Vì sao lưu trữ |
|---|---|
| [archive/handoff.md](archive/handoff.md) | Bàn giao điều phối 28/11/2026 (core 0.2.36); vai điều phối đã bỏ (ADR 0016) |
| [archive/coordinator-playbook.md](archive/coordinator-playbook.md) | Quy tắc điều phối; vai điều phối đã bỏ (ADR 0016) |
| [archive/contracts-plan.md](archive/contracts-plan.md) | Kế hoạch chuẩn hoá hợp đồng; đã thành [reference/contracts.md](reference/contracts.md) và ADR 0009, 0010 |
| [archive/kit-audit.md](archive/kit-audit.md) | Rà API `kit.ts` cho thí điểm P1; đã xong (28/11/2026) |

## Quy ước viết tài liệu

- **Ngắn, có cấu trúc.** Dòng đầu là tiêu đề, dòng thứ ba là `Trạng thái: …` (kế hoạch, ảnh chụp, lưu trữ) kèm ngày.
  Mở đầu bằng một đoạn nói tài liệu để làm gì và dành cho ai. Câu ngắn, bảng cho thứ có nhiều cột, danh sách cho
  bước; không chép lại đoạn của tài liệu khác. Một tài liệu quá khoảng 400 dòng thì tách hoặc cắt.
- **Một sự thật, một chỗ.** Thứ tự làm việc ở `plan/roadmap.md`, chi tiết N/Q/H/C ở `plan/host-mode.md`, định nghĩa
  chỉ số ở `plan/metrics.md`, thuật ngữ ở `glossary.md`. Chỗ khác chỉ trỏ tới bằng liên kết.
- **Hiện trạng đi cùng code.** Thay đổi nào làm một tài liệu `guide/` hoặc `reference/` sai thì sửa nó trong cùng
  pull request. Khi một kế hoạch xong, đưa phần đã thành sự thật vào `blueprint.md`, `README.md` hoặc `glossary.md`,
  rồi chuyển kế hoạch sang `archive/`.
- **Không giữ file chỉ để chuyển hướng.** Đổi tên hay chuyển thì sửa liên kết; chỉ giữ tên cũ khi mã đang chạy trỏ tới nó.
- **Ngôn ngữ.** Tài liệu trong `docs/` viết tiếng Việt; `CLAUDE.md`, `README.md` tiếng Anh. Tên file và thư mục tiếng
  Anh, kebab-case. Ví dụ và dữ liệu thử là dữ liệu tổng hợp, không có dữ liệu studio (xem
  `core/tests/no-studio-data.test.mjs`).
- **Số hiệu luật** trong tài liệu cũ là số trước 29/11/2026; bảng đổi ở [laws-v2.md](laws-v2.md). Tài liệu mới dùng
  L-001…L-009.
- **ADR** viết khi chọn giữa nhiều hướng, khó đảo ngược hoặc ảnh hưởng nhiều phần, theo mẫu ở [adr/README.md](adr/README.md).
- **Phát hành cùng gói npm.** Gói có `docs/`, `README.md`, `blueprint.md`, `glossary.md`, nên liên kết giữa chúng vẫn
  đúng trong `node_modules/vedee/`. `CLAUDE.md` cố ý không có trong gói, nên tài liệu nhắc tới nó bằng tên, không bằng
  liên kết. Tài liệu không bao giờ cần tag riêng.
- **Kiểm tra.** `npm test` (`core/tests/docs.test.mjs`) fail khi một liên kết tương đối gãy hoặc một tài liệu không có
  trong danh sách này.
