# Dựng thế giới 3D riêng cho một video

Một video có thể tự dựng thế giới 3D của nó: vật thể, ánh sáng, máy quay và lối vẽ đều do code của chính dự án quyết. Core
không có mẫu cảnh 3D nào, để không video nào giống video nào. Quyết định: [ADR 0030](../adr/0030-project-worlds.md).

| Core lo | Dự án (hoặc kênh) tự viết |
|---|---|
| Một renderer three.js, đồng hồ và mốc lời đọc | Có gì trong cảnh, hình khối, chất liệu |
| Phụ đề, tiêu đề, nhãn, bản đồ, giọng, nhạc | Ánh sáng, màu, máy quay, lối vẽ |
| Kiểm tra luật, bản nháp, chia đoạn khi dựng | Chuyển động theo thời gian |

## Storyboard đề xuất thế giới

`vedee new` tạo dự án với `"form": "own"` ([ADR 0032](../adr/0032-own-form-by-default.md)): storyboard đề xuất một thế giới cho riêng
video đó, ghi bản mô tả vào `6-world.json` và khai cảnh cùng tên trong `catalog.json`. Người chạy dự án viết
`scenes/<tên>.tsx` theo bản đó và đăng ký trong `index.tsx` (import từ `./scenes/<tên>`); chưa viết thì `vedee check` chặn
render (check `form-built`). Props của cảnh luôn là `part`, `title`, `labels` (chữ trên màn, hiện theo `at`), `moves`; mọi chữ
người xem đọc lấy từ props. Muốn dựng từ cảnh có sẵn: `vedee new "..." --form catalog`.

## Viết một cảnh

Trong `projects/<id>/scenes/alley.tsx`:

```tsx
import React from "react";
import { defineWorld, THREE, Title, useScene, World } from "@vedee/core";

type Props = { title: string; at: string };

const alley = defineWorld<{ scene: THREE.Scene; camera: THREE.PerspectiveCamera; lamp: THREE.PointLight }, Props>({
  // Chạy một lần trong mỗi tab: mọi thứ đứng yên.
  build: ({ width, height }) => {
    const scene = new THREE.Scene();
    const lamp = new THREE.PointLight("#ffb066", 40);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(2, 4, 0.2), new THREE.MeshStandardMaterial({ color: "#8a7a58" }));
    scene.add(lamp, wall);
    return { scene, lamp, camera: new THREE.PerspectiveCamera(50, width / height, 0.1, 100) };
  },
  // Vẽ một thời điểm: mọi thứ chuyển động đều tính từ `time`.
  draw: ({ scene, camera, lamp }, { renderer, time, cue, props }) => {
    camera.position.set(0, 0.5, 6 - time * 0.3);
    lamp.position.set(Math.sin(time), 1, time >= cue(props.at) ? 1 : 3);
    renderer.render(scene, camera);
  },
});

export const Alley: React.FC<Props> = (props) => {
  const { cue } = useScene();
  return (
    <>
      <World world={alley} props={props} />
      <Title y={300} size={84} p={1} at={cue(props.at)}>{props.title}</Title>
    </>
  );
};
```

Rồi đăng ký như mọi cảnh riêng của dự án: `scenes: { alley: Alley }` trong `index.tsx`, và khai tên, cách dùng, props
trong `projects/<id>/catalog.json`. Trong storyboard đặt `"motion": "none"` cho cảnh, vì thế giới có máy quay riêng.

`draw` nhận: `time` (giây từ đầu cảnh), `duration`, `videoTime` (giây từ đầu video, cho thứ chạy xuyên qua chỗ cắt cảnh),
`cue(at)` (giây mà cụm chữ được đọc), `props`, `renderer`, `width`, `height`, `scale`. Nhiều cảnh dùng chung một thế giới được:
gọi `World` với cùng `world` và props khác nhau.

Dùng thêm được từ `@vedee/core`: `Reflector`, `mergeGeometries`, `bakeNoise` và `NOISE_GLSL`, `wordTexture`.

## Khoảng lặng và tiếng riêng

Muốn hình chạy tiếp khi không có lời (một câu hát, một tiếng máy), đặt `"hold": 6` ở chương trong `4-script.json`: cảnh cuối của
chương ở lại thêm 6 giây sau chữ cuối ([ADR 0031](../adr/0031-held-silence.md)). Trong khoảng đó `time` vẫn chạy.

Tiếng riêng để trong `media/sound/` và phát ngay trong cảnh, `Audio` và `staticFile` lấy từ `remotion`:

```tsx
<Sequence from={cue("chữ cuối") + 20} layout="none"><Audio src={staticFile("sound/call.wav")} /></Sequence>
```

Không máy nào đo tiếng riêng so với giọng đọc: đặt nó vào khoảng lặng, và nghe lại.

## Quy tắc

- **`draw` là hàm thuần của thời gian.** Nhiều trình duyệt vẽ các khung không theo thứ tự. Đặt lại mọi thứ chuyển động ở mỗi lần
  vẽ, không cộng dồn từ khung trước, không `Math.random()`.
- **Chữ người xem cần đọc nằm trên thế giới**, bằng `Title`, `Chip` hoặc phụ đề, đặt sau `<World>`. Kiểm tra bố cục (L-005) chỉ
  đo được chữ ở đó. Chữ là một phần của hình (câu rao bay trong ngõ, biển hiệu) thì dùng `wordTexture`; không máy nào kiểm chữ
  này, đạo diễn phải nhìn.
- **Phụ đề có nền riêng.** `World` tự phủ một mảng mềm màu `paper` sau phụ đề khi có lời, vì hình 3D có thể sáng hay rối ở đúng chỗ
  đó. Chọn `paper` gần màu tối (hay sáng) chung của thế giới để mảng này không lộ.
- **Không vẽ bản đồ trong thế giới 3D** (L-001). Bản đồ chỉ qua cảnh `map` của core. Chưa có máy nào nhìn được vào hình 3D để
  kiểm điều này.
- **Kích thước tính từ `width`, `height`.** Bản nháp vẽ ở nửa cỡ; một render target ghi cứng 1080 sẽ chậm và lệch.

## Nháp và dựng

```
vedee render <dự án> --draft                       # nửa cỡ, ra out/<id>.draft.mp4
vedee render <dự án> --draft --frames=0-299        # chỉ một đoạn (khung đầu - khung cuối)
vedee render <dự án>                               # đầy đủ, qua mọi kiểm tra
```

Bản nháp vẫn qua `vedee check` (phạm luật thì không dựng), nhưng bỏ đo bố cục và chỉnh âm lượng. Nó không đổi trạng thái dự án
và không bao giờ thay được video chờ duyệt.

Dự án có `defineWorld` được dựng theo đoạn 5 giây trong nhiều trình duyệt cùng lúc, rồi nối lại mà không nén lại hình.

| Biến môi trường | Tác dụng |
|---|---|
| `VEDEE_CONCURRENCY` | Số trình duyệt chạy cùng lúc (mặc định: số CPU, tối đa 4; mỗi trình duyệt khoảng 1 GB RAM) |
| `VEDEE_BROWSER` | Đường dẫn tới một Chrome khác để dựng dự án 3D |
| `VEDEE_GL` | `angle` để vẽ bằng card đồ hoạ khi máy có; bỏ trống thì Chrome tự chọn |

Không có card đồ hoạ thì chính trình duyệt vẽ 3D bằng CPU, và mỗi bản Chrome nhanh chậm khác nhau: đo ngày 24/12/2026 trên
máy cloud 4 CPU, cùng một cảnh, Chrome đi kèm Remotion mất khoảng 450 ms một khung và tốn gấp ba, bốn lần CPU so với
Chrome của máy cloud (270 ms). Trên máy cloud của Claude Code:

```
export VEDEE_BROWSER=$(ls /opt/pw-browsers/chromium_headless_shell-*/chrome-headless-shell-linux64/chrome-headless-shell)
```

Một video chỉ ra đúng cùng một file khi dựng lại bằng cùng một trình duyệt, nên giữ một lựa chọn cho cả video.

## Vẽ nhanh khi không có card đồ hoạ

Phần tốn nhất là tính màu cho từng điểm ảnh. Những cách đã giúp nhiều nhất:

- Nhiễu (vết bẩn, vũng nước, mây): nướng sẵn bằng `bakeNoise`, đọc một lần thay vì tính nhiều lớp ở mỗi điểm ảnh.
- Gộp vật đứng yên bằng `mergeGeometries`, chia theo ô để phần ngoài khung không phải vẽ.
- Quầng sáng, hơi nước, sương: vẽ vào render target một phần tư cỡ rồi phủ lên.
- Phản chiếu dùng chất liệu đơn giản; đèn có cường độ 0 thì tắt hẳn (`visible = false`).
