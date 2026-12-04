// Q+3: how much the picture changes, measured from what the layout probe recorded (work/layout.json) and when each
// scene plays. Reported to the director and the owner, never blocking (docs/plan/metrics.md, section 5).

/**
 * @param {{ scenes: { id: string, spans: { start: number, end: number, motion: boolean }[], duration: number }[] }} layout
 * @param {{ id: string, type: string, from: number, duration: number }[]} times  each scene's start and length, in frames
 * @param {number} fps
 * @returns the longest stretch with no visual event (a new scene, something starting to appear or move), its scene,
 *   the events per minute, the motion spans, and the share of each scene type
 */
export const visualMetrics = (layout, times, fps) => {
  const spansOf = new Map((layout.scenes ?? []).map((s) => [s.id, s.spans ?? []]));
  const end = Math.max(0, ...times.map((t) => t.from + t.duration));
  const events = [];
  for (const t of times) {
    events.push({ frame: t.from, scene: t.id });
    for (const s of spansOf.get(t.id) ?? []) if (s.start > 0 && s.start < t.duration) events.push({ frame: t.from + s.start, scene: t.id });
  }
  events.sort((a, b) => a.frame - b.frame);
  let longest = { seconds: 0, after: null };
  events.forEach((e, i) => {
    const next = events[i + 1]?.frame ?? end;
    if (next - e.frame > longest.seconds * fps) longest = { seconds: Math.round(((next - e.frame) / fps) * 10) / 10, after: e.scene };
  });
  const types = {};
  for (const t of times) types[t.type] = (types[t.type] ?? 0) + 1;
  const unique = new Set(events.map((e) => e.frame)).size;
  return {
    seconds: Math.round((end / fps) * 10) / 10,
    scenes: times.length,
    events: unique,
    eventsPerMinute: end ? Math.round((unique / (end / fps / 60)) * 10) / 10 : 0,
    longestQuiet: longest,
    motions: [...spansOf.values()].flat().filter((s) => s.motion).length,
    sceneTypes: Object.fromEntries(Object.entries(types).sort((a, b) => b[1] - a[1]).map(([k, n]) => [k, { count: n, share: Math.round((n / times.length) * 100) }])),
  };
};
