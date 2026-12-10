/* global console */
/* eslint-disable @remotion/non-pure-animation -- text here mentions transitions; nothing in this file animates */
// What the director looks at besides the video itself: `vedee frames` (one frame per scene, the transitions, a strip
// of each scene that changes as it plays) and `vedee layout` (every scene measured at its checkpoints, law L-005).
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { WORKSPACE, corePath } from "../pipeline/paths.mjs";
import { checkLayout, checkpoints, hookFrame, LAYOUT_REPORT } from "../pipeline/layout.mjs";
import { loadCatalog, pictureTrace, readDirection, splitBySince } from "../pipeline/phases.mjs";
import { planOfScene, stepFrames } from "../renderer/actors/plan.mjs";
import { buildSchedule, findCue } from "../renderer/schedule.mjs";
import { commands } from "./commands.mjs";
import { CORE_VERSION, coreAliasOverride, coreRequire, fail, load, projectDir, read, write } from "./context.mjs";

/** Frames in a scene's strip for the director: its last checkpoints, at most this many (Q+2). */
const STRIP_FRAMES = 6;

/**
 * The frame, relative to its scene, at which each step of a scene with several steps begins, as the scene cues it
 * (scenes/core.tsx, gsap/journey.tsx): a lineup's items, a callouts scene's labels. Null for a scene of another type,
 * or one whose cues are not in its captions.
 */
const stepCues = (slot) => {
  const at = (phrase, fallback) => Math.min(phrase ? findCue(slot, phrase) : fallback, slot.duration - 1);
  const props = slot.spec.props ?? {};
  if (slot.spec.type === "lineup" && Array.isArray(props.items)) return props.items.slice(0, 4).map((it, i) => at(it.at, 8 + i * 8));
  if (slot.spec.type === "callouts" && Array.isArray(props.callouts)) return props.callouts.map((c, i) => at(c.at, 10 + i * 6));
  return null;
};

/**
 * The frames, relative to the scene, of a scene's strip for the director (#172: the last checkpoints cut the early steps
 * of a scene with many). A tableau gives one per step, the frame that step has settled (review of #171). A lineup or a
 * callouts scene gives one per item or label: the last checkpoint of the layout check before the next one begins, when
 * that one has come to rest (or a little after its cue, when no checkpoint falls there). A journey gives the frame it
 * sets off and the frame it arrives. Any other scene gives its last STRIP_FRAMES checkpoints (Q+2).
 * @param {{ checkpoints?: { frame: number }[] }} measured  the scene in work/layout.json
 * @param {object | undefined} slot  the scene's slot in the video's schedule
 * @param {number} fps  the video's frames per second
 */
export const stripFrames = (measured, slot, fps = 30) => {
  const checks = (measured.checkpoints ?? []).map((c) => c.frame);
  try {
    if (slot?.spec.type === "tableau") return stepFrames(planOfScene(slot), slot.duration);
    if (slot?.spec.type === "journey") {
      const p = slot.spec.props ?? {};
      const start = p.at ? findCue(slot, p.at) : 12;
      const end = Math.max(start + fps, p.until ? findCue(slot, p.until) : start + 3 * fps);
      return [...new Set([start, end].map((f) => Math.max(0, Math.min(f, slot.duration - 1))))];
    }
    const cues = slot ? stepCues(slot) : null;
    if (cues?.length) {
      return cues.map((c, i) => {
        const next = cues.slice(i + 1).find((x) => x > c) ?? slot.duration;
        const rest = checks.filter((f) => f >= c && f < next);
        return rest.length ? rest.at(-1) : Math.min(c + 15, slot.duration - 1);
      });
    }
  } catch (e) {
    if (!(e instanceof RangeError || /is not in its captions/.test(String(e?.message)))) throw e;
  }
  return checks.slice(-STRIP_FRAMES);
};
/** Frames cut along each motion for the director (P0b): its start, its end, and evenly between. */
const MOTION_STEPS = 4;
/** A motion shorter than this many frames, once cut to where its scene is alone on screen, is not shown. */
const MOTION_MIN_FRAMES = 6;

/**
 * Each motion a scene's layout report records (a span with `motion`, ADR 0006), as the frames, relative to the
 * scene, at which to see it: MOTION_STEPS of them evenly from its start to its end. Only where the scene is alone on
 * screen (from the end of its arrival to its last frame, like the checkpoints); a motion that starts after the scene
 * is over is its exit, and one that repeats another's span (several elements moving together) is shown once.
 * @param {{ spans?: { start: number, end: number, motion: boolean }[], duration: number, arrive?: number }} scene
 * @returns {{ start: number, end: number, frames: number[] }[]}
 */
const motionSteps = ({ spans = [], duration, arrive = 0 }) => {
  const first = Math.min(Math.max(0, arrive), duration - 1);
  const last = duration - 1;
  const seen = new Set();
  const out = [];
  for (const s of spans) {
    if (!s.motion || s.start >= duration) continue;
    const start = Math.max(first, Math.round(s.start));
    const end = Math.min(last, Math.round(s.end));
    if (end - start < MOTION_MIN_FRAMES || seen.has(`${start}-${end}`)) continue;
    seen.add(`${start}-${end}`);
    out.push({ start, end, frames: Array.from({ length: MOTION_STEPS }, (_, i) => Math.round(start + (i * (end - start)) / (MOTION_STEPS - 1))) });
  }
  return out.sort((a, b) => a.start - b.start || a.end - b.end);
};

/**
 * For each scene, the frame of the whole video at which everything in it has appeared: just before its last word
 * ends, when every cue has fired and the cut to the next scene (which can come right at that word's end) has not
 * happened yet. What the director reviews, and what a cover shows.
 */
const settledFrames = (channel, script, sb, tl) => {
  const { fps } = channel.format;
  const { lead, gap, tail } = channel.pacing;
  const start = {};
  let t = 0;
  script.chapters.forEach((ch, i) => {
    start[ch.id] = t;
    t += lead + Math.ceil(tl.clips[ch.id].duration * fps) + (i === script.chapters.length - 1 ? tail : gap);
  });
  return Object.fromEntries(
    sb.scenes.map((sc) => {
      const last = tl.beats[sc.beats[sc.beats.length - 1]];
      return [sc.id, Math.max(0, Math.min(t - 2, start[last.chapter] + lead + Math.round(last.end * fps) - 3))];
    }),
  );
};

/**
 * Each scene with the transition it arrives with and how long it lasts, in frames, cut the way the renderer
 * cuts them (timing.ts): a scene starts 6 frames before its first word, never before the previous one's last word.
 * `from` is the frame of the whole video at which the scene starts.
 */
const sceneTimes = (dir, channel, script, sb, tl) => {
  const d = readDirection(dir);
  const defaults = d ? { scene: d.motion.sceneTransition, chapter: d.motion.chapterTransition } : channel.vfx.transition;
  const { fps } = channel.format;
  const { lead, gap, tail } = channel.pacing;
  const chapterOf = new Map(script.chapters.flatMap((ch) => ch.beats.map((b) => [b.id, ch.id])));
  const out = [];
  let t = 0;
  script.chapters.forEach((ch, ci) => {
    const f = (sec) => lead + Math.round(sec * fps);
    const length = lead + Math.ceil(tl.clips[ch.id].duration * fps) + (ci === script.chapters.length - 1 ? tail : gap);
    const specs = sb.scenes.filter((sc) => chapterOf.get(sc.beats[0]) === ch.id);
    const cuts = specs.map((sc, i) => (i === 0 ? 0 : Math.max(f(tl.beats[specs[i - 1].beats.at(-1)].end), f(tl.beats[sc.beats[0]].start) - 6)));
    specs.forEach((sc, i) => {
      const transition = ci === 0 && i === 0 ? "fade" : (sc.transition ?? (i === 0 ? defaults.chapter : defaults.scene));
      out.push({ id: sc.id, transition, from: t + cuts[i], duration: (cuts[i + 1] ?? length) - cuts[i] });
    });
    t += length;
  });
  return out;
};

/**
 * The pictures of one motion (P0b) from the video, at the times `at` (seconds) along it: `<out>_a.png`, the frames in
 * a row, numbered; `<out>_b.png`, the same frames laid over each other (onion skin), each twice as strong as the one
 * before, so the path shows faintly and where it ends shows clearly. Null when ffmpeg could not make them.
 * `fontDir` holds Lexend.ttf (see frames: ffmpeg's drawtext runs there).
 */
const motionImages = ({ video, at, label, out, fontDir }) => {
  // Only letters, digits and a few signs reach drawtext: a quote or colon there would end the filter.
  const text = (words, size) => `drawtext=fontfile=Lexend.ttf:text='${words.replace(/[^\p{L}\p{N} >/-]/gu, "")}':x=12:y=h-${Math.round(size * 1.6)}:fontsize=${size}:fontcolor=white:box=1:boxcolor=black@0.75:boxborderw=6`;
  const ff = (args) => spawnSync("ffmpeg", ["-v", "error", "-y", ...args], { cwd: fontDir }).status === 0;
  const raw = (i) => `${out}_raw${i + 1}.png`;
  const step = (i) => `${out}_step${i + 1}.png`;
  const inputs = (file) => at.flatMap((_, i) => ["-i", file(i)]);
  const streams = at.map((_, i) => `[${i}]`).join("");
  const strip = `${out}_a.png`;
  const onion = `${out}_b.png`;
  const ok =
    at.every((t, i) => ff(["-ss", t.toFixed(3), "-i", video, "-frames:v", "1", "-vf", "scale=720:-1", raw(i)]) && ff(["-i", raw(i), "-vf", `scale=360:-1,${text(`${label} ${i + 1}/${at.length}`, 19)}`, step(i)])) &&
    ff(["-i", `${out}_step%d.png`, "-vf", `tile=${at.length}x1:padding=6`, strip]) &&
    ff([...inputs(raw), "-filter_complex", `${streams}mix=inputs=${at.length}:weights='${at.map((_, i) => 2 ** i).join(" ")}',${text(label, 38)}`, "-frames:v", "1", onion]);
  for (let i = 0; i < at.length; i++) for (const f of [raw(i), step(i)]) fs.rmSync(f, { force: true });
  return ok ? [strip, onion] : null;
};

export const frameCommands = {
  /**
   * One frame per scene, taken when everything in it has appeared, tiled into sheets with the scene id on each; the
   * transitions halfway; and a strip of the steps of each scene that changes as it plays (Q+2). `vedee frames
   * <project>` makes them from the rendered video and prints where they are.
   */
  frames(id) {
    if (!fs.existsSync(path.join(projectDir(id), "out", `${id}.mp4`))) fail(`${id} has no rendered video: vedee render ${id}`);
    const { dir, channel, project } = load(id);
    const script = read(path.join(dir, "4-script.json"));
    const sb = read(path.join(dir, "6-storyboard.json"));
    const tl = read(path.join(dir, "timeline.json"));
    const { fps } = channel.format;
    const settled = settledFrames(channel, script, sb, tl);
    const text = new Map(script.chapters.flatMap((c) => c.beats.map((b) => [b.id, b.text])));
    const tmp = path.join(WORKSPACE, ".vedee", `${id}-frames`);
    fs.rmSync(tmp, { recursive: true, force: true });
    fs.mkdirSync(tmp, { recursive: true });
    const video = path.join(dir, "out", `${id}.mp4`);
    // drawtext is given a font file: without one it asks fontconfig, which has no config on Windows builds of
    // ffmpeg, and ffmpeg crashes. The file is named relative to the font's folder (ffmpeg runs there), because a
    // Windows path's drive colon would have to be escaped inside a filter.
    const fontDir = corePath("workspace", "template", "channels", "example", "fonts");
    // Q+2: frames large enough to read a label (720 wide, half the video's width), 2×2 to a sheet.
    const labelled = (at, label, out, width = 720) =>
      spawnSync("ffmpeg", ["-v", "error", "-y", "-ss", at, "-i", video, "-frames:v", "1", "-vf", `scale=${width}:-1,drawtext=fontfile=Lexend.ttf:text='${label}':x=12:y=h-${Math.round(width / 12)}:fontsize=${Math.round(width / 19)}:fontcolor=white:box=1:boxcolor=black@0.75:boxborderw=6`, out], { cwd: fontDir });
    const trace = pictureTrace(sb, script, readDirection(dir));
    const scenes = sb.scenes.map((sc, i) => {
      const frame = settled[sc.id];
      const label = sc.id.replace(/[^a-z0-9-]/g, "");
      labelled((frame / fps).toFixed(3), label, path.join(tmp, `f_${String(i + 1).padStart(3, "0")}.png`));
      return { id: sc.id, type: sc.type, narration: sc.beats.map((b) => text.get(b)).join(" "), ...(trace[sc.id].backdrop ? { backdrop: trace[sc.id].backdrop } : {}), illustrations: trace[sc.id].illustrations };
    });
    // The trace from each scene to the pictures it shows (never written to 6-art-brief.json: invariant I4).
    fs.mkdirSync(path.join(dir, "work"), { recursive: true });
    write(path.join(dir, "work", "art-trace.json"), Object.fromEntries(Object.entries(trace).map(([id, t]) => [id, [...t.illustrations, ...(t.backdrop ? [t.backdrop] : [])]])));
    spawnSync("ffmpeg", ["-v", "error", "-y", "-i", path.join(tmp, "f_%03d.png"), "-vf", "tile=2x2:padding=6", path.join(tmp, "sheet_%02d.png")]);
    // Q+2: a strip for each scene that changes as it plays, one frame per checkpoint of the layout check (ADR 0006),
    // so the director sees every step, not only the settled frame.
    const layoutFile = path.join(dir, "work", "layout.json");
    const strips = [];
    const motions = [];
    if (fs.existsSync(layoutFile)) {
      const from = new Map(sceneTimes(dir, channel, script, sb, tl).map((sc) => [sc.id, sc.from]));
      const slots = new Map(buildSchedule(script, sb, tl, fps, channel.pacing).chapters.flatMap((c) => c.scenes).map((sl) => [sl.spec.id, sl]));
      for (const m of read(layoutFile).scenes ?? []) {
        const steps = stripFrames(m, slots.get(m.id), fps);
        // A strip of fewer than three frames shows no change, except one made by step (a tableau, a lineup, callouts, a journey).
        if (!steps.length || (steps.length < 3 && !["tableau", "lineup", "callouts", "journey"].includes(slots.get(m.id)?.spec.type)) || !from.has(m.id)) continue;
        const base = path.join(tmp, `s_${m.id.replace(/[^a-z0-9-]/g, "")}`);
        steps.forEach((f, i) => labelled(((from.get(m.id) + f) / fps).toFixed(3), `${m.id.replace(/[^a-z0-9-]/g, "")} ${i + 1}`, `${base}_${i + 1}.png`, 360));
        spawnSync("ffmpeg", ["-v", "error", "-y", "-i", `${base}_%d.png`, "-vf", `tile=${steps.length}x1:padding=6`, path.join(tmp, `strip_${String(strips.length + 1).padStart(2, "0")}.png`)]);
        strips.push(m.id);
      }
      // P0b: every motion, as MOTION_STEPS frames along it in a row and the same frames laid over each other
      // (onion skin), the later ones stronger, so the director sees the path it takes and where it ends.
      for (const m of read(layoutFile).scenes ?? []) {
        if (!from.has(m.id)) continue;
        const name = m.id.replace(/[^a-z0-9-]/g, "");
        motionSteps(m).forEach((mo, k) => {
          const label = `${name} > ${k + 1}`;
          const images = motionImages({ video, at: mo.frames.map((f) => (from.get(m.id) + f) / fps), label, out: path.join(tmp, `move_${String(motions.length + 1).padStart(2, "0")}`), fontDir });
          if (images) motions.push({ scene: m.id, label, from: mo.start, to: mo.end, images });
        });
      }
    }
    // A still of a settled scene cannot show a broken transition, so every scene that arrives with a moving one
    // (anything but a cut or a fade) is also shown halfway through its arrival.
    const frames = loadCatalog(WORKSPACE, project.channel).transitionFrames;
    const transitions = sceneTimes(dir, channel, script, sb, tl).filter((sc) => sc.transition !== "cut" && sc.transition !== "fade");
    transitions.forEach((sc, i) => {
      const at = sc.from + Math.floor(frames[sc.transition] / 2);
      const label = `${sc.id.replace(/[^a-z0-9-]/g, "")} ~ ${sc.transition}`;
      labelled((at / fps).toFixed(3), label, path.join(tmp, `t_${String(i + 1).padStart(3, "0")}.png`));
    });
    if (transitions.length) spawnSync("ffmpeg", ["-v", "error", "-y", "-i", path.join(tmp, "t_%03d.png"), "-vf", "tile=3x2:padding=6", path.join(tmp, "transit_%02d.png")]);
    const order = (f) => ["sheet_", "transit_", "strip_"].findIndex((p) => f.startsWith(p));
    const sheets = fs.readdirSync(tmp).filter((f) => order(f) >= 0).sort((a, b) => order(a) - order(b) || a.localeCompare(b)).map((f) => path.join(tmp, f));
    if (!sheets.length) fail("could not extract frames from the video");
    console.log(`  frames: ${sheets.length} sheet(s) in ${path.relative(WORKSPACE, tmp)}${strips.length ? `, with step strips for ${strips.join(", ")}` : ""}`);
    if (motions.length) console.log(`  motions: ${motions.length} (move_*_a.png: ${MOTION_STEPS} steps in a row; move_*_b.png: laid over each other, the last strongest): ${motions.map((m) => m.label).join(", ")}`);
    return { sheets, scenes, transitions: transitions.map((sc) => ({ id: sc.id, transition: sc.transition })), strips, motions };
  },

  /**
   * The layout probe (ADR 0006, Q1): every scene of the project, alone, measured at each of its checkpoints. Writes
   * work/layout.json: per scene its spans, checkpoints, the spans that do not settle before the cut, and at each
   * checkpoint the box of every text, illustration and decoration. Needs the voice (the timeline gives the frames).
   */
  async layout(id) {
    const { dir, channel } = load(id);
    if (!fs.existsSync(path.join(dir, "timeline.json"))) fail(`${id} has no voice yet, so its scenes have no frames: vedee voice ${id}`);
    const sb = read(path.join(dir, "6-storyboard.json"));
    const { bundle } = coreRequire("@remotion/bundler");
    const { openBrowser, renderStill, selectComposition } = coreRequire("@remotion/renderer");
    console.log(`\n▸ ${id}: layout (${sb.scenes.length} scenes)`);
    // As remotion.config.ts sets up the CLI's bundler (the Node APIs do not read it): rspack, and "@vedee/core"
    // (`bundlerOverride`, not `webpackOverride`: Remotion never calls that one under rspack).
    const serveUrl = await bundle({
      entryPoint: commands.entry(id),
      publicDir: path.join(dir, "media"),
      rspack: true,
      bundlerOverride: coreAliasOverride,
    });
    const browser = await openBrowser("chrome");
    const report = async (composition, frame) => {
      let found = null;
      await renderStill({
        serveUrl,
        composition,
        frame,
        output: null,
        imageFormat: "jpeg",
        scale: 0.25,
        puppeteerInstance: browser,
        inputProps: composition.props,
        onBrowserLog: (log) => {
          if (log.text.startsWith(LAYOUT_REPORT)) found = JSON.parse(log.text.slice(LAYOUT_REPORT.length));
        },
      });
      if (!found) throw new Error(`the layout probe sent no report for frame ${frame}`);
      return found;
    };
    const scenes = [];
    try {
      for (const sc of sb.scenes) {
        const composition = await selectComposition({ serveUrl, id: "Layout", inputProps: { scene: sc.id }, puppeteerInstance: browser });
        // Spans come from every element that renders; some render only once their cue has come, so ask at both ends.
        const atEnd = await report(composition, composition.durationInFrames - 1);
        const atStart = await report(composition, 0);
        const spans = [...new Map([...atStart.spans, ...atEnd.spans].map((s) => [`${s.start}:${s.end}:${s.motion}`, s])).values()].sort((a, b) => a.start - b.start || a.end - b.end);
        const { frames, settled, late } = checkpoints({ spans, duration: atEnd.duration, arrive: atEnd.arrive });
        const measured = [];
        for (const f of frames) measured.push(f === atEnd.frame ? atEnd : await report(composition, f));
        // The opening scene is also measured where the viewer decides to stay (check "hook-first-frame", law L-006).
        const hook = sc === sb.scenes[0] ? await report(composition, hookFrame(channel.format.fps, atEnd.duration)) : null;
        scenes.push({ id: sc.id, type: sc.type, duration: atEnd.duration, arrive: atEnd.arrive, spans, settled, late, notes: atEnd.notes ?? [], checkpoints: measured.map((m) => ({ frame: m.frame, boxes: m.boxes })), ...(hook ? { hook: { frame: hook.frame, boxes: hook.boxes } } : {}) });
        for (const n of atEnd.notes ?? []) console.log(`${id}: warning: scene ${sc.id}: ${n}`);
        console.log(`  ${sc.id} (${sc.type}): ${frames.length} checkpoint(s) ${frames.join(", ")}${late.length ? `; ${late.length} span(s) end after the cut` : ""}`);
      }
    } finally {
      await browser.close({ silent: true });
    }
    const out = path.join(dir, "work", "layout.json");
    fs.mkdirSync(path.dirname(out), { recursive: true });
    write(out, { core: CORE_VERSION, scenes });
    console.log(`layout: ${path.relative(WORKSPACE, out)}`);
    // Check "layout" (law L-005). A project made before the check came in is only warned (CHECK_SINCE).
    const { problems, warnings } = splitBySince(checkLayout(scenes), load(id).project.created);
    for (const w of warnings) console.log(`${id}: warning (made before check layout, does not block): ${w}`);
    if (problems.length) fail(`${id}: the layout has ${problems.length} problem(s); fix the storyboard (vedee redo ${id} storyboard) or the art:\n  - ${problems.join("\n  - ")}`);
    console.log(`${id}: layout passed`);
    return scenes;
  },
};

export { STRIP_FRAMES, MOTION_STEPS, motionImages, motionSteps, settledFrames, sceneTimes };
