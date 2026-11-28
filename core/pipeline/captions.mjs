import { serializeSrt } from "@remotion/captions";
import { captionPhrases } from "../renderer/phrases.mjs";

// The phrases are cut by the renderer's own rule (core/renderer/phrases.mjs), so the .srt shows what the video shows.
export { captionPhrases };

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
