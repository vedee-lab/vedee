# Tài liệu Vedee

Mục lục mọi tài liệu của Vedee: đọc gì trước, tài liệu nào mô tả hiện trạng, tài liệu nào là kế hoạch, và cập nhật
khi nào.

## Đọc gì trước

| Bạn là | Đọc |
|---|---|
| Chủ kênh | [vision.md](vision.md) (đi đâu, đo bằng gì) → [roadmap.md](roadmap.md) (làm gì trước) → [metrics.md](metrics.md) |
| Người viết code, agent làm việc trên Vedee | `CLAUDE.md` ở gốc kho vedee (quy tắc) → [`blueprint.md`](../blueprint.md) (cấu trúc trên một trang) → [`README.md`](../README.md) (vận hành) → [`glossary.md`](../glossary.md) (thuật ngữ) |
| Người làm phần hình động | [animation.md](animation.md) → [adr/](adr/README.md) |
| Agent của một provider, nộp việc bằng `vedee next` và `vedee submit` | [provider-guide.md](provider-guide.md) |
| Agent có shell lái cả một video, trả lời mọi lần hỏi bằng `vedee answer` (host-provider) | [host-guide.md](host-guide.md) |
| Phiên điều phối mới tiếp quản dự án | [agents.md](agents.md) → [handoff.md](handoff.md) → [coordinator-playbook.md](coordinator-playbook.md) → [roadmap.md](roadmap.md) → [contracts-plan.md](contracts-plan.md) |
| Người mới, muốn hiểu một video đi qua những file nào | [giai-phau-mot-du-an.md](giai-phau-mot-du-an.md); sơ đồ cả hệ thống trên một trang: [architecture.html](architecture.html) (mở bằng trình duyệt) |

## Danh sách tài liệu

**Hiện trạng** mô tả cái đang chạy và phải luôn đúng với code. **Ảnh chụp** đúng ở một bản phát hành ghi trên nó, không cập nhật theo từng thay đổi. **Kế hoạch** mô tả cái sẽ làm và có dòng trạng thái ở
đầu. **Quyết định** ghi lại vì sao chọn một hướng; ADR không viết lại, chỉ thay bằng ADR mới.

| Tài liệu | Loại | Nội dung | Cập nhật khi |
|---|---|---|---|
| `CLAUDE.md` | Quy tắc | Luật, ai kiểm gì, phát hành, quy ước code (tiếng Anh) | Đổi quy tắc làm việc |
| [`blueprint.md`](../blueprint.md) | Hiện trạng | Cấu trúc: 12 pha, 3 cổng, 8 vai, 10 lớp | Đổi pha, vai hoặc lớp (cùng thay đổi đó) |
| [`README.md`](../README.md) | Hiện trạng | Cài đặt, lệnh, tái lập, test (tiếng Anh) | Đổi lệnh, cài đặt, test |
| [`glossary.md`](../glossary.md) | Hiện trạng | Thuật ngữ Anh–Việt và vị trí trong code | Thêm khái niệm mới |
| [giai-phau-mot-du-an.md](giai-phau-mot-du-an.md) | Hiện trạng | Một thư mục dự án qua từng pha | Đổi file của dự án |
| [architecture.html](architecture.html) | Ảnh chụp | Trang kiến trúc và pipeline có sơ đồ, theo bản phát hành v0.2.53: ba tầng, 12 pha, 8 vai, 10 lớp, 9 luật, tái lập, provider, mã nguồn, phát hành. Không phải nguồn sự thật: khi lệch, `blueprint.md` và `README.md` đúng | Khi muốn chụp lại ở một bản phát hành sau (sửa số phiên bản và commit ở chân trang) |
| [provider-guide.md](provider-guide.md) | Hiện trạng | Hướng dẫn agent làm việc với Vedee, nộp bằng async-submission (phát hành cùng Vedee) | Đổi `next`, `submit`, `doctor` |
| [host-guide.md](host-guide.md) | Hiện trạng | Hướng dẫn agent lái Vedee: bật host, đọc phiếu (`next --json`), trả lời bằng `vedee answer`, song song và khoá, phát lại (phát hành cùng Vedee) | Đổi `answer`, `next`, phiếu, khoá |
| [vision.md](vision.md) | Kế hoạch | Tầm nhìn kỹ thuật: mục tiêu, nguyên tắc, đích đến, việc không làm | Chủ kênh đổi hướng |
| [roadmap.md](roadmap.md) | Kế hoạch | **Thứ tự làm việc duy nhất**: các giai đoạn, cổng, trạng thái | Mỗi khi một giai đoạn bắt đầu hoặc xong |
| [metrics.md](metrics.md) | Kế hoạch | Định nghĩa chỉ số, nguồn dữ liệu, mốc, mục tiêu | Có số đo mới, đổi mục tiêu |
| [host-mode.md](host-mode.md) | Kế hoạch | Chi tiết giai đoạn N (nền móng), Q (chất lượng), H (host-provider, provider, router), C (video cũ) | Đổi phạm vi N, Q, H, C |
| [contracts.md](contracts.md) | Hiện trạng | Kiểm kê hợp đồng giữa Vedee và các tác nhân: 15 call, phiếu và câu trả lời của chủ nhà, `next --json`, `submit`, phiếu ảnh, `vedee.tools.json`, router; chỗ trùng, chỗ trống | Đổi một call, schema, phiếu, `next`, `submit` hoặc router |
| [contracts-plan.md](contracts-plan.md) | Kế hoạch | Chuẩn hoá hợp đồng đầu vào, đầu ra của các tác nhân: kiểm kê, kiến trúc đích, bảng việc, brief cho từng phiên thợ | Khi một việc trong đó bắt đầu hoặc xong |
| [animation.md](animation.md) | Kế hoạch | Hệ thống kỹ thuật hình động và thiết kế cảnh `tableau` | Đổi danh mục kỹ thuật hoặc thiết kế |
| [kit-audit.md](kit-audit.md) | Kế hoạch | Rà API công khai `kit.ts` so với thiết kế `tableau`: đã có gì, thiếu gì cho làn R | Làn R đổi `kit.ts` hoặc thiết kế `tableau` đổi |
| [handoff.md](handoff.md) | Kế hoạch | Bàn giao điều phối (28/11/2026): ảnh chụp hiện trạng, việc tiếp theo theo thứ tự, vai điều phối, mẫu brief, lời giao cho phiên điều phối mới | Khi đổi người điều phối; xoá ảnh chụp khi đã cũ |
| [agents.md](agents.md) | Quy tắc | Giao thức Orchestrator – Builder – Reviewer: vai, file gói (`build/packages/`), phiếu giao việc, dạng báo cáo, vòng đời một đợt, kiểm `owns` | Đổi cách giao việc hay báo cáo giữa các phiên |
| [coordinator-playbook.md](coordinator-playbook.md) | Quy tắc | Quy tắc điều phối thực thi: chỉ bước gộp tuần tự, giữ mọi làn bận, kiểm song song, phản ứng theo sự kiện, tài nguyên, lời giao cho phiên điều phối | Đổi cách điều phối |
| [providers.md](providers.md) | Kế hoạch | Provider registry, capability-probe, router, ảnh raster qua sync-call và async-submission; các bước của làn M | Một bước của làn M bắt đầu hoặc xong |
| [adr/](adr/README.md) | Quyết định | Các quyết định kiến trúc, mỗi file một quyết định | Có quyết định mới |

Ngoài thư mục này: luật nằm trong [`core/laws.json`](../core/laws.json) (`vedee law list`); quy tắc cho workspace của
kênh nằm trong [`core/workspace/template/CLAUDE.md`](../core/workspace/template/CLAUDE.md).

## Quy ước

- **Ngôn ngữ.** Tài liệu trong `docs/` viết tiếng Việt. `CLAUDE.md` và `README.md` viết tiếng Anh. Tên file và thư
  mục viết tiếng Anh, kebab-case (`CLAUDE.md`, mục "Names are English"). `giai-phau-mot-du-an.md` là tên cũ, giữ
  nguyên để không gãy liên kết.
- **Dòng đầu của tài liệu kế hoạch** ghi trạng thái và ngày: `Trạng thái: đề xuất | đã duyệt | đang làm | xong (ngày)`.
  ADR dùng cùng bộ từ, bỏ hai bước giữa: `đề xuất | đã duyệt (ngày, ai) | thay bởi NNNN`.
- **Liên kết, không chép lại.** Một sự thật chỉ nằm ở một chỗ: thứ tự làm việc ở `roadmap.md`, chi tiết N/Q/H/C ở
  `host-mode.md`, định nghĩa chỉ số ở `metrics.md`. Tài liệu khác trỏ tới.
- **Hiện trạng đi cùng code.** Thay đổi nào làm một tài liệu hiện trạng sai thì sửa tài liệu đó trong cùng pull
  request.
- **Kế hoạch xong thì chuyển thành hiện trạng.** Khi một giai đoạn xong: cập nhật trạng thái trong `roadmap.md`,
  đưa phần đã thành sự thật vào `blueprint.md`, `README.md` hoặc `glossary.md`.
- **Quyết định kiến trúc** (chọn giữa nhiều hướng, khó đảo ngược, ảnh hưởng nhiều phần) thì viết một ADR theo mẫu ở
  [adr/README.md](adr/README.md).
- **Phát hành cùng gói npm.** Gói có `docs/`, `README.md`, `blueprint.md`, `glossary.md`, nên liên kết giữa chúng
  vẫn đúng trong `node_modules/vedee/`. `CLAUDE.md` cố ý không có trong gói (agent mở thư mục đó sẽ nạp nó như
  quy tắc của workspace), nên tài liệu nhắc tới nó bằng tên, không bằng liên kết.
- **Tài liệu không cần tag.** Theo `CLAUDE.md`, không bao giờ gắn tag chỉ vì tài liệu; gộp bằng pull request như
  mọi thay đổi khác.
