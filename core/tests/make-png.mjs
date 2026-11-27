/* global Buffer */
// Writes small test pictures without any image library: an 8-bit RGB PNG whose pixel colour comes from a function.
import fs from "node:fs";
import zlib from "node:zlib";

const CRC = [...Array(256)].map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc = (buf) => {
  let c = ~0;
  for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8);
  return ~c >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
  const sum = Buffer.alloc(4);
  sum.writeUInt32BE(crc(body));
  return Buffer.concat([len, body, sum]);
};
const rgb = (hex) => [0, 2, 4].map((i) => parseInt(hex.replace("#", "").slice(i, i + 2), 16));

const paeth = (a, b, c) => {
  const p = a + b - c;
  const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
};

/**
 * A PNG of width×height whose pixel at (x, y) is colourAt(x, y), a "#rrggbb" string. With `filters`, row y is
 * written with PNG filter y % 5 (none, sub, up, average, paeth), so a decoder is tried on all of them.
 */
export function makePng(file, width, height, colourAt, { filters = false } = {}) {
  const stride = width * 3;
  const px = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) px.set(rgb(colourAt(x, y)), y * stride + x * 3);
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const f = filters ? y % 5 : 0;
    raw[y * (stride + 1)] = f;
    for (let i = 0; i < stride; i++) {
      const a = i >= 3 ? px[y * stride + i - 3] : 0;
      const b = y > 0 ? px[(y - 1) * stride + i] : 0;
      const c = i >= 3 && y > 0 ? px[(y - 1) * stride + i - 3] : 0;
      const pred = [0, a, b, (a + b) >> 1, paeth(a, b, c)][f];
      raw[y * (stride + 1) + 1 + i] = (px[y * stride + i] - pred) & 255;
    }
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head[8] = 8;
  head[9] = 2;
  fs.writeFileSync(file, Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", head), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]));
  return file;
}

/** A picture of a subject on the page: a striped disc of colour `ink` in the middle of a `paper` background. */
export const subjectOn = (file, paper, { width = 1200, height = 1200, ink = "#c0392b" } = {}) =>
  makePng(file, width, height, (x, y) => {
    const dx = x - width / 2;
    const dy = y - height / 2;
    return Math.hypot(dx, dy) < Math.min(width, height) * 0.3 ? ((x >> 5) & 1 ? ink : "#222222") : paper;
  });
