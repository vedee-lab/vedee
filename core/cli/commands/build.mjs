/* global console, process */
/* eslint-disable @remotion/non-pure-animation -- text here mentions transitions; nothing in this file animates */
// `vedee` commands for making the files of a video: voice, entry, render, cover, publish, paper, studio.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { videoSrt } from "../../pipeline/captions.mjs";
import { CORE_ROOT, WORKSPACE, corePath, entryNameProblems, projectsPath } from "../../pipeline/paths.mjs";
import { gainToTarget, limiterArgs, limitToCeiling, mixLevels, needsLimiter, PEAK_CEILING_DB, TARGET_LUFS } from "../../pipeline/loudness.mjs";
import { artifactPath, hasArtifact, rasterArt, readDirection, usableClaimsOf, svgArtNames } from "../../pipeline/phases.mjs";
import { read, write, fail, load, setPhase, concurrencyFlag, run, runAsync, python, binOf } from "../context.mjs";
import { settledFrames } from "../frames.mjs";
import { approvalOf, outputHash, record } from "../lock.mjs";
import { addPronunciations, writeVoiceSheet } from "../voice-sheet.mjs";
import { commands } from "../commands.mjs";
import { paperOf, check, closePhase } from "../shared.mjs";

/**
 * One `remotion still`, tried a second time when it fails. Every bundle of the Remotion CLI that finds another
 * project's webpack cache deletes the whole cache folder first, so two `vedee` commands bundling at once can fail
 * each other: on Windows the delete meets files still being written (ENOTEMPTY, CI, 23/12/2026).
 */
const still = (args) => run(process.execPath, args) || run(process.execPath, args);

/** The picture and the raw sound of the video. True when it worked. */
const renderVideo = (id, dir, out, { draft, flags }) => {
  const look = draft ? ["--scale=0.5", "--crf=26", "--x264-preset=veryfast"] : [];
  return run(process.execPath, [binOf("@remotion/cli", "remotion-cli.js"), "render", commands.entry(id), "Video", out, `--public-dir=${path.join(dir, "media")}`, "--log=error", ...look, ...concurrencyFlag, ...flags]);
};

Object.assign(commands, {
  /**
   * `vedee voice <project> [--say "<written>=<spoken>"]... [--force [<chapter>...]]`: records the voice and stops at the
   * owner's gate (ADR 0037). --say corrects how a word is read, in the channel's dictionary, so every later video reads
   * it right; only the chapters that say it are read again. --force reads chapters again as they are written.
   */
  async voice(id, ...flags) {
    const { dir, project } = load(id);
    const says = flags.flatMap((a, i) => (flags[i - 1] === "--say" ? [a] : []));
    const rest = flags.filter((a, i) => a !== "--say" && flags[i - 1] !== "--say");
    if (flags.includes("--say")) addPronunciations(id, project.channel, says);
    const chapters = rest.filter((a) => a !== "--force");
    if (chapters.length) {
      const known = read(path.join(dir, "4-script.json")).chapters.map((c) => c.id);
      const wrong = chapters.filter((c) => !known.includes(c));
      if (rest[0] !== "--force" || wrong.length) fail(`usage: vedee voice ${id} [--say "<written>=<spoken>"] [--force [${known.join("|")}]]`);
    }
    const ok = await runAsync(python(), ["core/pipeline/voice.py", id, ...rest]);
    if (!ok) {
      setPhase(dir, "voice", "failed");
      fail("voice failed");
    }
    record(id, "voice");
    // The very recording the owner approved is not asked about twice.
    if (approvalOf(id, "voice")?.output === outputHash(id, "voice")) {
      setPhase(dir, "voice", "done");
      return true;
    }
    const sheet = writeVoiceSheet(id);
    return closePhase(id, "voice", undefined, `  listen:             ${path.relative(WORKSPACE, sheet)}\n  a word read wrong:  vedee voice ${id} --say "<written>=<how it is said>"\n  a chapter read badly: vedee voice ${id} --force <chapter>`);
  },

  /** Writes the entry file that wires one project + its channel into the core renderer. */
  entry(id) {
    const { project, channel, dir: projDir } = load(id);
    const dir = path.join(WORKSPACE, ".vedee");
    // The illustration sheet is rendered before the voice exists; an empty timeline stands in until then.
    const hasTimeline = fs.existsSync(path.join(projDir, "timeline.json"));
    fs.mkdirSync(dir, { recursive: true });
    if (!hasTimeline) write(path.join(dir, `${id}.timeline.json`), { voice: "", clips: {}, beats: {} });
    fs.mkdirSync(dir, { recursive: true });
    // The channel as this project sees it: brand as is, look and motion from the project's creative direction.
    const d = readDirection(projDir);
    const effective = d
      ? {
          ...channel,
          theme: { ...channel.theme, colors: { ...channel.theme.colors, ...d.palette } },
          vfx: {
            transition: { scene: d.motion.sceneTransition, chapter: d.motion.chapterTransition },
            motion: d.motion.camera,
            grain: d.motion.grain,
            ...(d.motion.markRoughness === undefined ? {} : { markRoughness: d.motion.markRoughness }),
            ...(d.motion.drawOn === undefined ? {} : { drawOn: d.motion.drawOn }),
            ...(d.motion.titleStyle === undefined ? {} : { titleStyle: d.motion.titleStyle }),
            ...(d.motion.feel === undefined ? {} : { feel: d.motion.feel }),
            ...(d.motion.finish === undefined ? {} : { finish: d.motion.finish }),
            // The paper pattern is seeded from the project id: the same project always gets the same sheet.
            ...(paperOf(id, projDir) ? { paper: { ...d.motion.paper, seed: paperOf(id, projDir).seed } } : {}),
          },
        }
      : channel;
    write(path.join(dir, `${id}.channel.json`), effective);
    // The project's own sound kit, when its composer and sound designer made one.
    const kitDir = path.join(projDir, "media", "kit");
    const kit = {};
    if (fs.existsSync(path.join(kitDir, "music", "bed.wav"))) kit.music = "kit/music/bed.wav";
    if (fs.existsSync(path.join(kitDir, "sfx")))
      kit.sfx = Object.fromEntries(fs.readdirSync(path.join(kitDir, "sfx")).filter((n) => n.endsWith(".wav")).map((n) => [n.slice(0, -4), `kit/sfx/${n}`]));
    write(path.join(dir, `${id}.kit.json`), kit);
    const raster = Object.entries(rasterArt(projDir));
    // The stage: which backdrop each chapter stands in front of, and the ambience.
    const drawn = new Set(svgArtNames(projDir));
    const stage = d
      ? {
          ambience: d.background.ambience,
          amount: d.background.ambienceAmount,
          backdrops: Object.fromEntries(d.backdrops.filter((b) => drawn.has(`backdrop-${b.name}`)).flatMap((b) => b.chapters.map((c) => [c, `backdrop-${b.name}`]))),
        }
      : null;
    write(path.join(dir, `${id}.stage.json`), stage);
    // The editor's verdict on each claim: the renderer hedges a text that names a claim confirmed only in part.
    write(path.join(dir, `${id}.claims.json`), Object.fromEntries((hasArtifact(projDir, "research") ? usableClaimsOf(projDir) : []).filter((c) => c.editor).map((c) => [c.id, c.editor.verdict])));
    // Illustrations stored as SVG files are inlined, so rendering never waits on a network or file load.
    const svgArt = {};
    for (const name of svgArtNames(projectsPath(WORKSPACE, id))) {
      const svg = fs.readFileSync(projectsPath(WORKSPACE, id, "art", `${name}.svg`), "utf8");
      const m = svg.match(/<svg[^>]*\bviewBox="([^"]+)"[^>]*>([\s\S]*)<\/svg>/);
      if (!m) fail(`projects/${id}/art/${name}.svg is not an <svg> with a viewBox`);
      svgArt[name] = { viewBox: m[1], inner: m[2] };
    }
    write(path.join(dir, `${id}.art.json`), svgArt);
    const unsafe = entryNameProblems({ id, channel: project.channel, images: raster.map(([, f]) => f) });
    if (unsafe.length) fail(`${id}: cannot build the entry file:\n  - ${unsafe.join("\n  - ")}`);
    const file = path.join(dir, `${id}.tsx`);
    // The renderer, as the entry file in the workspace's .vedee/ reaches it ("../core" when Vedee and the workspace
    // are one folder).
    const coreFromEntry = path.relative(dir, path.join(CORE_ROOT, "core")).split(path.sep).join("/");
    fs.writeFileSync(
      file,
      `// Generated by vedee. Do not edit.
import { registerRoot } from "remotion";
import { createRoot } from ${JSON.stringify(`${coreFromEntry}/renderer/register`)};
import channelExt from ${JSON.stringify(`../channels/${project.channel}`)};
import channel from ${JSON.stringify(`./${id}.channel.json`)};
import kit from ${JSON.stringify(`./${id}.kit.json`)};
import projectExt from ${JSON.stringify(`../projects/${id}`)};
import script from ${JSON.stringify(`../projects/${id}/4-script.json`)};
import storyboard from ${JSON.stringify(`../projects/${id}/6-storyboard.json`)};
import timeline from ${JSON.stringify(hasTimeline ? `../projects/${id}/timeline.json` : `./${id}.timeline.json`)};
import svgArt from ${JSON.stringify(`./${id}.art.json`)};
import stage from ${JSON.stringify(`./${id}.stage.json`)};
import claims from ${JSON.stringify(`./${id}.claims.json`)};
${raster.map(([, f], i) => `import raster${i} from ${JSON.stringify(`../projects/${id}/art/${f}`)};`).join("\n")}

const rasterArt = { ${raster.map(([name], i) => `${JSON.stringify(name)}: raster${i}`).join(", ")} };
registerRoot(createRoot({ channel, channelExt, projectExt, script, storyboard, timeline, svgArt, rasterArt, kit, stage: stage ?? undefined, claims }));
`,
    );
    return file;
  },

  /**
   * `--draft` is for judging movement, cuts and light while the video is still being made: the same video at
   * half size, with no layout check and no levelling of the sound. It goes to out/<id>.draft.mp4 and leaves the
   * render phase and the lock as they are, so it can never stand in for the video the owner approves.
   */
  render(id, ...args) {
    const { dir } = load(id);
    const draft = args.includes("--draft");
    const flags = args.filter((a) => a !== "--draft");
    const problems = check(id);
    if (problems.length) {
      if (!draft) setPhase(dir, "render", "failed", problems[0]);
      fail(`${id} is not ready to render:\n  - ${problems.join("\n  - ")}`);
    }
    if (draft) {
      const started = Date.now();
      const file = path.join(dir, "out", `${id}.draft.mp4`);
      commands.paper(id);
      if (!renderVideo(id, dir, file, { draft, flags })) fail("the draft could not be rendered");
      console.log(`draft: ${path.relative(WORKSPACE, file)} in ${Math.round((Date.now() - started) / 1000)}s (half size; the layout is not checked and the sound is not levelled: vedee render ${id} does both)`);
      return;
    }
    // Check "layout" (law L-005): every scene measured at its checkpoints in a browser, before the long render.
    if (!run(process.execPath, [corePath("cli", "vedee.mjs"), "layout", id])) {
      setPhase(dir, "render", "failed", "the layout check failed: vedee layout " + id);
      fail(`${id} is not ready to render: the layout check failed (see above)`);
    }
    const out = path.join(dir, "out", `${id}.mp4`);
    commands.paper(id);
    const ok = renderVideo(id, dir, out, { draft, flags });
    if (!ok) {
      setPhase(dir, "render", "failed");
      fail("render failed");
    }
    // The final mix: voice, music and effects summed must not clip. A peak above the ceiling goes through a limiter
    // before the video is recorded, so the approved file is the one with the safe sound (Q8: a video peaked at −0.1).
    // Loudness first (law L-007, check "loudness-target"): the whole mix is raised or lowered to the target in the same pass.
    let levels = mixLevels(out);
    const gain = gainToTarget(levels.loudness);
    if (gain || needsLimiter(levels.peak)) {
      const limited = `${out}.limited.mp4`;
      const result = limitToCeiling({
        input: out,
        output: limited,
        limit: (input, output, limitDb) => {
          const r = spawnSync("ffmpeg", limiterArgs(input, output, limitDb, gain), { encoding: "utf8" });
          return r.status === 0 ? null : (r.stderr ?? "").trim().split("\n").pop() || `ffmpeg exited with ${r.status}`;
        },
        measure: (file) => mixLevels(file).peak,
      });
      if (result.problem) {
        fs.rmSync(limited, { force: true });
        setPhase(dir, "render", "failed", "the sound limiter failed");
        fail(`the sound peaks at ${levels.peak} dBFS and ${result.problem}`);
      }
      fs.renameSync(limited, out);
      const before = levels.peak;
      const loudBefore = levels.loudness;
      levels = mixLevels(out);
      if (gain) console.log(`sound: ${loudBefore} LUFS brought ${gain > 0 ? "up" : "down"} ${Math.abs(gain)} dB towards ${TARGET_LUFS} LUFS`);
      console.log(`sound: peak ${before} dBFS, limited to ${levels.peak} dBFS (ceiling ${PEAK_CEILING_DB})${result.tries > 1 ? ` (limiter at ${result.limitDb.toFixed(1)} dBFS, try ${result.tries})` : ""}`);
    }
    setPhase(dir, "render", "done");
    record(id, "render");
    commands.publish(id);
    console.log(`rendered ${path.relative(WORKSPACE, out)}`);
    if (levels.loudness !== null) console.log(`sound: ${levels.loudness} LUFS, peak ${levels.peak} dBFS`);
  },

  /** Render the sheet of this project's illustrations on its real background: what the director reviews. */
  sheet(id, { soft = false } = {}) {
    const { dir } = load(id);
    const out = path.join(dir, "out", "art-sheet.png");
    fs.mkdirSync(path.dirname(out), { recursive: true });
    const ok = still([binOf("@remotion/cli", "remotion-cli.js"), "still", commands.entry(id), "ArtSheet", out, `--public-dir=${path.join(dir, "media")}`, "--log=error", ...concurrencyFlag]);
    if (!ok) {
      if (soft) return console.warn(`${id}: warning: could not render the illustration sheet (out/art-sheet.png); the art itself is done`);
      fail("could not render the illustration sheet");
    }
    return out;
  },

  /**
   * The cover picture for posting: one scene at the moment everything in it has appeared, without captions,
   * chapter label or question pill. The scene is the one named, else the director's pick from the review, else
   * the first scene.
   */
  cover(id, sceneId) {
    const { dir, channel } = load(id);
    const script = read(path.join(dir, "4-script.json"));
    const sb = read(path.join(dir, "6-storyboard.json"));
    const settled = settledFrames(channel, script, sb, read(path.join(dir, "timeline.json")));
    const picked = fs.existsSync(path.join(dir, "review.json")) ? read(path.join(dir, "review.json")).cover : undefined;
    const scene = [sceneId, picked, sb.scenes[0].id].find((x) => x && x in settled);
    if (sceneId && scene !== sceneId) fail(`scene "${sceneId}" is not in the storyboard (${Object.keys(settled).join(", ")})`);
    commands.paper(id);
    const out = path.join(dir, "out", `${id}.cover.png`);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    const ok = still([binOf("@remotion/cli", "remotion-cli.js"), "still", commands.entry(id), "Video", out, `--frame=${settled[scene]}`, `--props=${JSON.stringify({ still: true })}`, `--public-dir=${path.join(dir, "media")}`, "--log=error", ...concurrencyFlag]);
    if (!ok) fail("could not render the cover");
    console.log(`cover: ${path.relative(WORKSPACE, out)} (scene ${scene})`);
    return out;
  },

  /** Write the post text (title, description, hashtags, sources) next to the video. */
  publish(id) {
    const { dir, channel } = load(id);
    const s = read(path.join(dir, "4-script.json"));
    const lines = [s.publish.title, "", s.publish.description, "", s.publish.hashtags.map((h) => `#${h.replace(/^#/, "")}`).join(" ")];
    if (hasArtifact(dir, "research")) {
      const r = read(artifactPath(dir, "research"));
      const used = new Set(s.chapters.flatMap((c) => c.beats.flatMap((b) => b.claimIds)));
      const sourceIds = new Set(r.claims.filter((c) => used.has(c.id)).flatMap((c) => c.sourceIds));
      const sources = r.sources.filter((x) => sourceIds.has(x.id));
      if (sources.length) lines.push("", "Nguồn:", ...sources.map((x) => `- ${x.title} (${x.publisher}) ${x.url}`));
    }
    fs.mkdirSync(path.join(dir, "out"), { recursive: true });
    fs.writeFileSync(path.join(dir, "out", `${id}.publish.txt`), lines.join("\n") + "\n");
    // A caption file to upload next to the video, with the phrases the video shows.
    const scenes = read(path.join(dir, "6-storyboard.json")).scenes;
    fs.writeFileSync(path.join(dir, "out", `${id}.srt`), videoSrt(s, scenes, read(path.join(dir, "timeline.json")), channel));
  },

  /**
   * Draw the project's paper sheet once, with the WebGL shader, into its media folder; nothing to do when the
   * direction asks for no paper or the sheet is already there. The sheet is kept with the project from then on,
   * like its voice: the video renders it as a picture, so renders stay identical and need no WebGL.
   * "swangle" runs WebGL on the CPU and works everywhere; VEDEE_GL=angle uses a GPU where Chrome can.
   */
  paper(id) {
    const { dir } = load(id);
    const sheet = paperOf(id, dir);
    if (!sheet) return null;
    const out = path.join(dir, "media", sheet.file);
    if (fs.existsSync(out)) return out;
    const ok = still([binOf("@remotion/cli", "remotion-cli.js"), "still", commands.entry(id), "PaperSheet", out, `--props=${JSON.stringify({ kind: sheet.kind, seed: sheet.seed })}`, `--gl=${process.env.VEDEE_GL ?? "swangle"}`, "--log=error", ...concurrencyFlag]);
    if (!ok) fail("could not draw the paper sheet");
    console.log(`paper: ${path.relative(WORKSPACE, out)} (drawn once, kept with the project)`);
    return out;
  },

  studio(id) {
    const { dir } = load(id);
    commands.paper(id);
    run(process.execPath, [binOf("@remotion/cli", "remotion-cli.js"), "studio", commands.entry(id), `--public-dir=${path.join(dir, "media")}`]);
  },
});
