// The characters a channel's font can draw, read from the font file's character map (its `cmap` table).
// Text the font cannot draw is drawn by whatever font the rendering machine falls back to, or as empty boxes, so the
// same video comes out differently on two machines (27/11/2026: 粿條 on a title, outside Lexend).
import fs from "node:fs";
import path from "node:path";
import { channelPath } from "./paths.mjs";

/**
 * The code point ranges a TrueType or OpenType font maps to glyphs, as sorted [first, last] pairs, or null when the
 * data is not such a font. Reads the Unicode subtables of `cmap` in format 4 (the Basic Multilingual Plane) and
 * format 12 (all planes); glyph 0 (.notdef, the empty box) does not count as drawn.
 */
export const fontRanges = (buf) => {
  const tag = buf.toString("latin1", 0, 4);
  if (!["\0\x01\0\0", "OTTO", "true"].includes(tag) || buf.length < 12) return null;
  const tables = buf.readUInt16BE(4);
  let cmap = -1;
  for (let i = 0; i < tables; i++) {
    const rec = 12 + i * 16;
    if (buf.toString("latin1", rec, rec + 4) === "cmap") cmap = buf.readUInt32BE(rec + 8);
  }
  if (cmap < 0) return null;
  const ranges = [];
  const add = (first, last, glyph) => {
    // A run starting at glyph 0 maps its first code point to .notdef.
    if (glyph === 0) first++;
    if (first <= last) ranges.push([first, last]);
  };
  const subtables = buf.readUInt16BE(cmap + 2);
  for (let i = 0; i < subtables; i++) {
    const platform = buf.readUInt16BE(cmap + 4 + i * 8);
    const encoding = buf.readUInt16BE(cmap + 6 + i * 8);
    // Unicode: platform 0 (any encoding), or Windows (3) with encoding 1 (BMP) or 10 (full repertoire).
    if (!(platform === 0 || (platform === 3 && (encoding === 1 || encoding === 10)))) continue;
    const at = cmap + buf.readUInt32BE(cmap + 8 + i * 8);
    const format = buf.readUInt16BE(at);
    if (format === 12) {
      const groups = buf.readUInt32BE(at + 12);
      for (let g = 0; g < groups; g++) {
        const rec = at + 16 + g * 12;
        add(buf.readUInt32BE(rec), buf.readUInt32BE(rec + 4), buf.readUInt32BE(rec + 8));
      }
    } else if (format === 4) {
      const segs = buf.readUInt16BE(at + 6) / 2;
      const ends = at + 14;
      const starts = ends + segs * 2 + 2;
      const deltas = starts + segs * 2;
      const offsets = deltas + segs * 2;
      for (let s = 0; s < segs; s++) {
        const end = buf.readUInt16BE(ends + s * 2);
        const start = buf.readUInt16BE(starts + s * 2);
        const delta = buf.readInt16BE(deltas + s * 2);
        const offset = buf.readUInt16BE(offsets + s * 2);
        if (start === 0xffff) continue;
        for (let c = start; c <= end; c++) {
          let glyph;
          if (offset === 0) glyph = (c + delta) & 0xffff;
          else {
            const g = buf.readUInt16BE(offsets + s * 2 + offset + (c - start) * 2);
            glyph = g === 0 ? 0 : (g + delta) & 0xffff;
          }
          if (glyph !== 0) ranges.push([c, c]);
        }
      }
    }
  }
  ranges.sort((a, b) => a[0] - b[0]);
  // Merge overlapping and touching runs, so a lookup is one binary search.
  const merged = [];
  for (const r of ranges) {
    const last = merged[merged.length - 1];
    if (last && r[0] <= last[1] + 1) last[1] = Math.max(last[1], r[1]);
    else merged.push([...r]);
  }
  return merged;
};

/** A test for whether a font of these ranges draws a code point. */
export const drawsWith = (ranges) => (cp) => {
  let lo = 0;
  let hi = ranges.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (cp < ranges[mid][0]) hi = mid - 1;
    else if (cp > ranges[mid][1]) lo = mid + 1;
    else return true;
  }
  return false;
};

/**
 * The font file a channel's renderer loads: the .ttf or .otf its `index.ts` imports as `fontUrl`. Null when the
 * channel loads no font of its own (it then has no glyph set to check against).
 */
export const channelFontFile = (workspace, channelId) => {
  const index = channelPath(workspace, channelId, "index.ts");
  if (!fs.existsSync(index)) return null;
  const src = fs.readFileSync(index, "utf8");
  const used = src.match(/fontUrl\s*:\s*([A-Za-z_$][\w$]*)/)?.[1] ?? (/\bfontUrl\s*[,}]/.test(src) ? "fontUrl" : null);
  if (!used) return null;
  const file = src.match(new RegExp(`import\\s+${used.replace(/\$/g, "\\$")}\\s+from\\s+["']([^"']+)["']`))?.[1];
  return file ? path.resolve(path.dirname(index), file) : null;
};

/**
 * What the channel's font draws, as a test on code points; null when there is no font file to read. Throws when
 * the channel names a font Vedee cannot read, so a channel never goes unchecked without saying so.
 */
export const channelGlyphs = (workspace, channelId) => {
  const file = channelFontFile(workspace, channelId);
  if (!file) return null;
  if (!/\.(ttf|otf)$/i.test(file)) throw new Error(`channel ${channelId}: font ${path.basename(file)} is not a .ttf or .otf file, so its glyphs cannot be checked (check "font-glyphs"); use the .ttf or .otf of the same font`);
  const ranges = fontRanges(fs.readFileSync(file));
  if (!ranges) throw new Error(`channel ${channelId}: ${path.basename(file)} is not a TrueType or OpenType font with a Unicode character map`);
  return drawsWith(ranges);
};

/**
 * Check "font-glyphs" (law L-004): the characters of `text` the font does not draw. Spaces are left to the
 * layout. A precomposed letter the font lacks still passes when the font draws its decomposed parts.
 */
export const missingGlyphs = (text, draws) => {
  const missing = new Set();
  for (const ch of text.normalize("NFC")) {
    if (/\s/u.test(ch) || draws(ch.codePointAt(0))) continue;
    const parts = [...ch.normalize("NFD")];
    if (parts.length > 1 && parts.every((p) => draws(p.codePointAt(0)))) continue;
    missing.add(ch);
  }
  return [...missing];
};

/** What a project's title font must draw: Basic Latin, every Vietnamese letter, and the punctuation a title uses. */
export const TITLE_FONT_SET = ` !"#%&'()*+,-./0123456789:;?@ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz–—‘’“”…°` + "ĂÂĐÊÔƠƯăâđêôơư" + "ÀÁẢÃẠẰẮẲẴẶẦẤẨẪẬÈÉẺẼẸỀẾỂỄỆÌÍỈĨỊÒÓỎÕỌỒỐỔỖỘỜỚỞỠỢÙÚỦŨỤỪỨỬỮỰỲÝỶỸỴ" + "àáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ";

/**
 * The font file a project's `index.tsx` gives as its title font: `titleFont: { family, url: <import> }`, the import being
 * a .ttf or .otf next to it. Null when the project has no title font of its own.
 */
export const projectTitleFontFile = (projectDir) => {
  const index = path.join(projectDir, "index.tsx");
  if (!fs.existsSync(index)) return null;
  const src = fs.readFileSync(index, "utf8");
  const block = src.match(/titleFont\s*:\s*\{([^}]*)\}/)?.[1];
  if (!block) return null;
  const used = block.match(/\burl\s*:\s*([A-Za-z_$][\w$]*)/)?.[1] ?? (/\burl\s*(,|$)/.test(block.trim()) ? "url" : null);
  if (!used) return null;
  const file = src.match(new RegExp(`import\\s+${used.replace(/\$/g, "\\$")}\\s+from\\s+["']([^"']+)["']`))?.[1];
  return file ? path.resolve(path.dirname(index), file) : null;
};

/**
 * Check "font-glyphs" (law L-004) for a project's own title font: a title or stamp word the font cannot draw would
 * come out in a fallback font, so the font must draw the whole of TITLE_FONT_SET. Empty when there is no title font.
 */
export const titleFontProblems = (projectDir, projectId) => {
  const file = projectTitleFontFile(projectDir);
  if (!file) return [];
  const where = `project ${projectId}: title font ${path.basename(file)}`;
  if (!fs.existsSync(file)) return [`${where} does not exist [law L-004] [check font-glyphs]`];
  if (!/\.(ttf|otf)$/i.test(file)) return [`${where} is not a .ttf or .otf file, so its glyphs cannot be checked [law L-004] [check font-glyphs]`];
  const ranges = fontRanges(fs.readFileSync(file));
  if (!ranges) return [`${where} is not a TrueType or OpenType font with a Unicode character map [law L-004] [check font-glyphs]`];
  const missing = missingGlyphs(TITLE_FONT_SET, drawsWith(ranges));
  return missing.length ? [`${where} cannot draw ${missing.slice(0, 12).map((c) => `"${c}"`).join(", ")}${missing.length > 12 ? ` and ${missing.length - 12} more` : ""} [law L-004] [check font-glyphs]; use a font with full Vietnamese`] : [];
};
