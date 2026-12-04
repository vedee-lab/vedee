# 0009. Mọi hình và tiếng của video đi qua một danh mục loại tài sản và một phiếu giao việc chung

> **Số hiệu luật trong tài liệu này là số cũ** (trước 29/11/2026, khi 16 luật gộp thành chín luật L-001…L-009). Bảng cũ → mới: [`docs/laws-v2.md`](../laws-v2.md). Giữ nguyên để đọc lịch sử.

Trạng thái: đã duyệt (28/11/2026, chủ kênh, cùng [kế hoạch chuẩn hoá hợp đồng](../archive/contracts-plan.md))
Ngày: 28/11/2026

Liên quan: [ADR 0008](0008-provider-registry-and-router.md) (provider và router), [ADR 0010](0010-agent-contracts.md)
(phong bì đầu vào và đầu ra chung cho mọi vai). Thứ tự làm, brief từng việc: [contracts-plan.md](../archive/contracts-plan.md).

## Bối cảnh

Vedee đặt hàng hình và tiếng cho một video theo năm đường riêng. Mỗi đường giữ quy ước của nó ở một chỗ khác nhau:
trong tên file, trong câu mô tả viết bằng văn xuôi, hay trong một chuỗi được so khớp.

| Thứ cần làm | Ai đặt | Quy ước nằm ở đâu | Máy kiểm | Ai nghiệm thu |
|---|---|---|---|---|
| Minh hoạ vector | Dựng cảnh, `newArt` với `medium: "vector"` | prompt trong `art()` (`core/pipeline/phases.mjs:1747`) | `checkSvg` | `reviewArt` |
| Minh hoạ raster | Dựng cảnh, `medium: "raster"` | `rasterPrompt()` (`phases.mjs:1692`), `image-request.schema.json` | `checkRasterImage` (`raster.mjs`) | `reviewArt` |
| Phông cảnh | Đạo diễn, `backdrops` | tiền tố tên `backdrop-` (`phases.mjs:1634`); khung 1080×1920 và dải trống y 1040–1720 chỉ được viết trong câu mô tả gửi hoạ sĩ | `checkSvg` kiểm khung; dải trống chưa máy nào kiểm ở pha art (nhánh `feat/backdrop-layout`, Q4b, đang thử ở bước bố cục) | `reviewArt` |
| Hoạ tiết nền | Đạo diễn, `background.texture` | tên cố định `background-tile` (`phases.mjs:1633`); "lặp liền mạch" chỉ là lời dặn | `checkSvg`; không kiểm mép nối | `reviewArt` |
| Hình biến dạng (`morph`) | Dựng cảnh, gián tiếp qua kiểu cảnh | chuỗi `MORPH_SILHOUETTE` chèn vào `usedIn` rồi so khớp lại (`phases.mjs:1207`, `:1860`) | `checkSilhouette` | `reviewArt` |
| Vật chứa của `tableau` (G3, sắp có) | Dựng cảnh, `cast` | quy ước tên `<tên>-back`, `<tên>-front` ([animation.md](../plan/animation.md)) | chưa có | `reviewArt` |
| Nhạc nền, tiếng động | Đạo diễn, `music`, `sound` | prompt trong `sound()` (`phases.mjs:1925`) | `checkMusic`, khoảng số; làm lại 1 lần (art: 2 lần) | **không ai**: `PHASE_INFO.sound.acceptor` ghi `director` nhưng không có hàm nghiệm thu; tai chủ kênh ở cổng 3 là lần nghe đầu tiên |

Sáu chỗ hở theo sau:

- **A1. Quy ước ẩn.** Loại của một hình được suy ra từ tiền tố tên, từ câu văn hay từ so khớp chuỗi. Thêm một loại
  (vật chứa của `tableau`, lớp tiền cảnh `parallax` ở D) là sửa 4–5 chỗ trong `phases.mjs` (làn P), `raster.mjs`
  (làn M) và renderer (làn R), và không có test nào nói đã sửa đủ chỗ.
- **A2. Hai hình dạng phiếu.** Hoạ sĩ vector được biết cỡ hiển thị và nhãn đi kèm (`usedIn`), phiếu raster thì
  không. Phiếu raster mang `forbidden` và `laws` dưới dạng dữ liệu; phiếu vector chỉ có chúng trong văn xuôi.
- **A3. Trả lại chỉ bằng cách vẽ lại.** Hình bị đạo diễn trả lại được vẽ lại từ đầu, ghi chú nối vào prompt, nên
  phần đã đạt thường mất. `references` trong phiếu raster luôn rỗng, nên không có gì giữ cả bộ hình đồng bộ ngoài
  câu style brief. Số liệu từ `work/review-art.json` của 4 video vedee-studio: cùng một hình bị trả nhiều lần
  (`flower-whisk-stick` 3 lần, `faceless-barman`, `hand-holding-short-loaf`, `bat-pho-bo` mỗi hình 2 lần), và cả 4
  video không có hình raster nào. Vậy chỗ đau hiện nay là sửa **hình vector**, chưa phải raster.
- **A1, bằng chứng.** Bánh mì có hình `backdrop-backdrop-alley-bread-stall-saigon-1950s`: tên trong định hướng đã có
  tiền tố, code thêm một lần nữa, không kiểm tra nào bắt.
- **A4. Tiếng không có người nghiệm thu.** `blueprint.md` đã ghi đúng: không tác nhân nào nghe được, chỉ có số đo và
  tai chủ kênh ở cổng 3. Nhưng `PHASE_INFO.sound.acceptor` vẫn ghi `director`, và các tiêu chí âm thanh trong phiếu
  không ai chấm.
- **A5. Router chỉ biết "vẽ được ảnh".** `needsOf` (`providers/router.mjs`) có một năng lực `image-generation`.
  Tài liệu chủ kênh gửi ngày 28/11/2026, đối chiếu GPT Image và Gemini Nano Banana, cho thấy hai nhà cung cấp đều
  có tạo ảnh, sửa ảnh từ ảnh nguồn và nhận nhiều ảnh tham chiếu, nhưng mức hỗ trợ khác nhau theo model. Từ #73, `ask()` đi
  qua router khi workspace bật nó, nhưng pha `art` thì chưa.
- **A6. Không có đường truy vết lưu lại.** Hình nào phục vụ cảnh nào, beat nào được tính lại lúc vẽ (`artUsage`),
  không ghi vào đơn hàng. Ghi chú của đạo diễn về một cảnh không tự đi tới đúng hình.

Ràng buộc giữ nguyên: L-001/L-002 (không hoạ sĩ nào vẽ bản đồ), L-010 (chữ và số chỉ do renderer viết, nên hình
không có chữ), khung hình là hàm thuần của số khung, ảnh raster hiện như tấm thẻ trên nền giấy (không tách alpha,
[providers.md](../plan/providers.md)), dấu vân tay và `project.lock.json`, người làm không tự duyệt,
công cụ ngoài chỉ nộp qua `vedee submit`. Giọng đọc, giấy WebGL, bản đồ và ảnh bìa (khung hình đạo diễn chọn) không bao giờ được
đặt hàng.

## Các phương án

| Phương án | Được | Mất |
|---|---|---|
| Giữ nguyên, vá từng chỗ: thêm `usedIn` vào `rasterPrompt`, thêm một bước nghe nhạc | Nhỏ, nhanh | Mỗi loại mới của G và D lại thêm một quy ước ẩn; hai hình dạng phiếu vẫn lệch |
| Lấy nguyên schema chung kiểu GPT Image / Nano Banana (`asset_type` marketing, logo, infographic; `overlay`; 5 tỷ lệ khung; nền trong suốt) | Sẵn cho hai nhà cung cấp | Phần lớn loại không có chỗ trong video; chữ trong ảnh trái L-010; nền trong suốt trái quyết định "ảnh là thẻ"; schema đi theo nhà cung cấp chứ không theo mạch nội dung |
| **Danh mục loại tài sản trong core, một phiếu giao việc chung, bộ chuyển đổi theo nhà cung cấp** | Thêm loại là thêm một mục dữ liệu; mọi người làm (Claude, công cụ ảnh, chủ nhà, provider) nhận cùng một phiếu; có sửa ảnh và ảnh tham chiếu; có truy vết | Thay `image-request` v1 (cần tag); chạm ba làn |

## Quyết định

Chọn phương án thứ ba. Một tài sản đi theo đúng mạch nội dung, và mỗi bước đọc cùng một định nghĩa loại:

```
dữ kiện → beat → cảnh (storyboard) ──┐
định hướng (style, bảng màu, brief) ──┼─► phiếu tài sản ─► người làm (router chọn) ─► nộp ─► máy kiểm theo loại
luật ─────────────────────────────────┘                                                    │
                       renderer vẽ theo loại ◄─ manifest + lock ◄─ đạo diễn nghiệm thu theo loại
```

1. **Danh mục loại tài sản `core/kinds.json`** là nơi duy nhất định nghĩa một loại: ai đặt, medium, khung, vùng để
   trống, máy kiểm, cách nghiệm thu, đoạn chỉ dẫn riêng, có được sửa từ ảnh nguồn hay không. Các loại ban đầu:
   `subject`, `backdrop`, `background-tile`, `morph-silhouette`, `container-back`, `container-front`, `music`,
   `sfx` (bảng ở [contracts-plan.md](../archive/contracts-plan.md) mục 3.8). Loại là một trường, không phải tiền tố tên;
   phông cảnh giữ tiền tố `backdrop-` vì video đã khoá giữ tên hình.
2. **Phiếu tài sản là phiếu giao việc chung `work-order` v1 cộng khối `asset`** (ADR 0010), không phải một hợp đồng
   thứ ba. Khối `asset` lấy từ tài liệu đối chiếu GPT Image và Nano Banana mà chủ kênh gửi: `operation` (`generate`
   hoặc `edit`), `images[]` có vai trò `source` hoặc `reference` kèm lời dặn, `preserve`, `composition`; thêm
   `kind`, `medium`, `output` (`square` hoặc `tall`) và `usedIn`. Không lấy: loại marketing, logo, infographic; chữ
   trong ảnh (L-010, L-016); nền trong suốt; năm tỷ lệ khung.
3. **Hình bị trả lại được sửa, không vẽ lại từ đầu.** Với vector, hoạ sĩ nhận SVG cũ cùng ghi chú (việc P3, làm trước
   vì đây là chỗ đau đo được). Với raster, phiếu `edit` có ảnh hiện tại làm `source` (việc P10). Mỗi hình bị trả tối
   đa 2 lần trong cả video.
4. **Ảnh tham chiếu do code chọn**, không khai trong art brief: các hình cùng medium của cùng video đã được nhận, ưu
   tiên hình ở cảnh liền kề.
5. **Năng lực ảnh của router tách ba**: `image-generation`, `image-edit`, `image-reference`, mỗi năng lực chỉ tính sau
   khi probe chạy thật. Bộ chuyển đổi OpenAI và Google nhận khối `asset`.
6. **Tiếng chỉ có máy kiểm và tai chủ kênh ở cổng 3** (chủ kênh, Q5). `PHASE_INFO.sound.acceptor` ghi `machine`; thêm
   các check nhạc thay cho một người nghe.
7. **Truy vết cảnh → hình** ghi trong `work/`, không ghi vào file nằm trong lock, để ghi chú của đạo diễn về một cảnh
   tới đúng hình.

## Hệ quả

- `artFingerprint` giữ nguyên công thức; văn bản mẫu của phông cảnh và hoạ tiết nền chuyển vào danh mục giữ đúng từng
  byte. Không video đã khoá nào thành cũ; test `fingerprints.test.mjs` (X3) giữ điều này.
- `image-request` v1 được thay bằng phiếu chung ở P10. Muse, bên đọc duy nhất, đã gỡ (vedee-studio#49), nên không phải
  phát song song hai bản.
- Không đổi renderer, không dời `picture`. Các check mới dùng key `CHECK_SINCE` mới, video cũ chỉ bị cảnh báo.
- Việc chia theo làn P, K, M, X; thứ tự và brief ở [contracts-plan.md](../archive/contracts-plan.md) mục 6, 7, 9.
- Sau tag G chỉ thêm loại vào `kinds.json`, không đổi hình dạng phiếu.
- Xem lại nếu phiếu `edit` không làm giảm số lượt trả lại so với vẽ lại, đo trên các video sau P3.
