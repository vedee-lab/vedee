"""Writes core/renderer/assets/grain.png: a paper-grain overlay tile (seeded, so it never changes).

Usage: python core/pipeline/make_grain.py
"""
import struct
import zlib
from pathlib import Path

import numpy as np

W, H = 360, 640
rng = np.random.default_rng(11)
# Dark specks on transparent: the alpha channel carries the noise, quantised so the file stays small.
alpha = (np.clip(rng.normal(0.32, 0.22, (H, W)), 0, 1) * 15).round() * 17
rgba = np.zeros((H, W, 4), dtype=np.uint8)
rgba[..., 0], rgba[..., 1], rgba[..., 2], rgba[..., 3] = 59, 42, 29, alpha.astype(np.uint8)
raw = b"".join(b"\x00" + rgba[y].tobytes() for y in range(H))
chunk = lambda tag, data: struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data))
png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", W, H, 8, 6, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")
out = Path(__file__).resolve().parent.parent / "renderer" / "assets" / "grain.png"
out.write_bytes(png)
print(out, len(png) // 1024, "KB")
