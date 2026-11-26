import { serializeSrt } from "@remotion/captions";

/**
 * Group a take's words into on-screen phrases: break at punctuation, keep ≤ 6 words, merge very short clauses.
 * The same rule as chunkWords() in core/renderer/chrome.tsx, so the .srt shows the phrases the video shows;
 * change both together.
 */
export const captionPhrases = (words) => {
  const clauses = [];
  let cur = [];
  for (const w of words) {
    cur.push(w);
    if (/[,.?!:;]$/.test(w.w)) {
      clauses.push(cur);
      cur = [];
    }
  }
  if (cur.length) clauses.push(cur);
  const merged = [];
  for (const c of clauses) {
    const prev = merged[merged.length - 1];
    if (prev && prev.length + c.length <= 6 && !/[.?!]$/.test(prev[prev.length - 1].w) && (c.length <= 2 || prev.length <= 2)) prev.push(...c);
    else merged.push([...c]);
  }
  const chunks = [];
  for (const c of merged) {
    const parts = Math.ceil(c.length / 6);
    const size = Math.ceil(c.length / parts);
    for (let i = 0; i < c.length; i += size) chunks.push(c.slice(i, i + size));
  }
  return chunks;
};

/**
 * The video's captions as SubRip text, for platforms that take a caption file next to the video. Timing follows
 * the renderer's schedule: each chapter starts after the previous one's take plus the channel's pacing, and its
 * words are timed from its take (timeline.json). A phrase stays up until the next one starts, or a moment after
 * its last word when the next is far away.
 */
export const videoSrt = (script, scenes, tl, channel) => {
  const { fps } = channel.format;
  const { lead, gap, tail } = channel.pacing;
  const ms = (frame) => Math.round((frame / fps) * 1000);
  const phrases = [];
  let t = 0;
  script.chapters.forEach((ch, ci) => {
    // Phrases never span two scenes on screen, so group per scene, as the renderer does.
    for (const sc of scenes.filter((s) => ch.beats.some((b) => b.id === s.beats[0]))) {
      const words = sc.beats.flatMap((id) => tl.beats[id]?.words ?? []);
      for (const p of captionPhrases(words)) phrases.push(p.map((w) => ({ w: w.w, start: ms(t + lead + w.start * fps), end: ms(t + lead + w.end * fps) })));
    }
    t += lead + Math.ceil(tl.clips[ch.id].duration * fps) + (ci === script.chapters.length - 1 ? tail : gap);
  });
  const lines = phrases.map((p, i) => {
    const next = phrases[i + 1]?.[0].start;
    const last = p[p.length - 1].end;
    const end = next !== undefined && next - last < 1000 ? next : last + 400;
    return p.map((w, k) => ({ text: k === 0 ? w.w : ` ${w.w}`, startMs: w.start, endMs: k === p.length - 1 ? end : w.end, timestampMs: null, confidence: null }));
  });
  return `${serializeSrt({ lines })}\n`;
};
