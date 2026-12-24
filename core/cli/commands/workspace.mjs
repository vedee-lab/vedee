/* global console, process */
// `vedee` commands for a workspace and what it holds: init, new, status, laws, channel settings, tools, lock, lint, stamp.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { detectImageTool, generateImage, loadImageTools } from "../../pipeline/imagegen.mjs";
import { backend } from "../../pipeline/llm.mjs";
import { probeEnvironment } from "../../pipeline/satellites.mjs";
import { providerReport } from "../../pipeline/providers/index.mjs";
import { PROVIDERS } from "../../pipeline/providers/registry.mjs";
import { channelDefaults, readChannel, resolveChannel, settingsDiff } from "../../pipeline/channel.mjs";
import { CORE_ROOT, WORKSPACE, channelPath, corePath, projectsPath } from "../../pipeline/paths.mjs";
import { coreTasks, projectIssues } from "../../pipeline/issues.mjs";
import { visualMetrics } from "../../pipeline/metrics.mjs";
import { STAMP_FILE, coreVersion, nextStamp, readStamp, rendererFingerprint } from "../../pipeline/stamp.mjs";
import { checkText, loadBaseLaws, loadLaws, nextChannelLawId } from "../../pipeline/phases.mjs";
import { CORE_VERSION, PHASES, read, write, fail, today, slugify, projectDir, load, validateFile, run, binOf } from "../context.mjs";
import { sceneTimes } from "../frames.mjs";
import { metricsInputs } from "../metrics-inputs.mjs";
import { readLock, record, saveLock, staleInputs } from "../lock.mjs";
import { commands } from "../commands.mjs";
import { writeCoreIssues, eslintOn, workspaceTsconfig, sameRelease, check } from "../shared.mjs";

Object.assign(commands, {
  /**
   * A new workspace: `vedee init <folder> [--channel <id>] [--name "<name>"]`. Copies the template channel
   * (core/workspace/template: a neutral brand, an open font, a sound kit synthesised from code, the template's
   * channel laws) and an empty projects/ and plan/. Base laws and the map of Vietnam come with Vedee, not the folder.
   */
  init(folder, ...rest) {
    if (!folder || folder.startsWith("--")) fail('usage: vedee init <folder> [--channel <id>] [--name "<name>"]');
    const flag = (name) => (rest.includes(name) ? rest[rest.indexOf(name) + 1] : undefined);
    const id = flag("--channel") ?? "example";
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) fail(`channel id "${id}": use lowercase letters and digits, words joined by single dashes`);
    const name = flag("--name");
    if (rest.includes("--name") && (!name || name.startsWith("--"))) fail('--name needs a value: --name "<name>"');
    const target = path.resolve(folder);
    // Never write over anything the folder already holds: init only makes a new workspace.
    const used = ["channels", "projects", "plan"].filter((d) => fs.existsSync(path.join(target, d)) && (!fs.statSync(path.join(target, d)).isDirectory() || fs.readdirSync(path.join(target, d)).length));
    if (used.length) fail(`${target} already has ${used.join(", ")}: init only makes a new workspace`);
    const template = corePath("workspace", "template");
    const copy = (from, to) => fs.cpSync(from, to, { recursive: true, force: false, errorOnExist: true });
    fs.mkdirSync(path.join(target, "projects"), { recursive: true });
    copy(path.join(template, "channels", "example"), path.join(target, "channels", id));
    copy(path.join(template, "plan"), path.join(target, "plan"));
    // Stored without its dot so packaging keeps it.
    if (!fs.existsSync(path.join(target, ".gitignore"))) fs.copyFileSync(path.join(template, "gitignore"), path.join(target, ".gitignore"));
    // LF on every checkout: the lock fingerprints files by their bytes.
    if (!fs.existsSync(path.join(target, ".gitattributes"))) fs.copyFileSync(path.join(template, "gitattributes"), path.join(target, ".gitattributes"));
    // How to work in the workspace, for whoever (or whichever agent) opens it next.
    if (!fs.existsSync(path.join(target, "CLAUDE.md"))) fs.copyFileSync(path.join(template, "CLAUDE.md"), path.join(target, "CLAUDE.md"));
    const chFile = path.join(target, "channels", id, "channel.json");
    const ch = read(chFile);
    write(chFile, { ...ch, id, name: name ?? ch.name });
    const problems = validateFile("channel", resolveChannel(read(chFile)));
    if (problems.length) fail(`the new channel.json is not valid: ${problems.join("; ")}`);
    const ws = JSON.stringify(target);
    console.log(`workspace ready: ${target}
  channel: channels/${id}/  (edit channel.json: name, editorial, theme; laws.json: the channel's own laws)
  next:    VEDEE_WORKSPACE=${ws} npm run vedee -- new "<keyword>"
           VEDEE_WORKSPACE=${ws} npm run vedee -- run <project>`);
  },

  new(keyword, ...flags) {
    if (!keyword) fail('usage: vedee new "<keyword>" [--channel <id>] [--form own|catalog]');
    const ci = flags.indexOf("--channel");
    const channels = fs.readdirSync(path.join(WORKSPACE, "channels"));
    const channel = ci >= 0 ? flags[ci + 1] : channels[0];
    if (!channels.includes(channel)) fail(`unknown channel "${channel}". Have: ${channels.join(", ")}`);
    // ADR 0032: a new video has its own form unless asked for the ready-made scenes.
    const fi = flags.indexOf("--form");
    const form = fi >= 0 ? flags[fi + 1] : "own";
    if (!["own", "catalog"].includes(form)) fail(`--form is "own" or "catalog", not "${form}"`);
    const id = `${today().slice(0, 7)}-${slugify(keyword)}`;
    const dir = projectsPath(WORKSPACE, id);
    if (fs.existsSync(dir)) fail(`project "${id}" already exists`);
    for (const d of ["art", "scenes", "media", "out"]) fs.mkdirSync(path.join(dir, d), { recursive: true });
    write(path.join(dir, "project.json"), {
      id,
      title: keyword,
      keyword,
      channel,
      form,
      core: CORE_VERSION,
      created: today(),
      phases: Object.fromEntries(PHASES.map((p) => [p, { status: "pending" }])),
    });
    fs.writeFileSync(
      path.join(dir, "index.tsx"),
      `// Project "${keyword}": illustrations and scenes only this video needs.\nimport type { Extension } from "@vedee/core";\n\nconst project: Extension = { scenes: {}, art: {} };\n\nexport default project;\n`,
    );
    console.log(`created projects/${id}`);
    return id;
  },

  status() {
    const ids = fs.readdirSync(projectsPath(WORKSPACE)).filter((id) => fs.existsSync(projectsPath(WORKSPACE, id, "project.json")));
    const mark = { done: "✓", skipped: "–", pending: "·", awaiting_approval: "?", failed: "✗", waiting: "…" };
    console.log(`${"project".padEnd(28)} ${"channel".padEnd(10)} ${PHASES.map((p) => p.slice(0, 6).padEnd(7)).join("")}`);
    for (const id of ids) {
      const p = read(projectsPath(WORKSPACE, id, "project.json"));
      const cell = (ph) => {
        if (p.phases[ph]?.status !== "done") return mark[p.phases[ph]?.status] ?? " ";
        const stale = staleInputs(id, ph);
        // The video is not kept in git: on a machine without it, the review cannot be compared, which is not the
        // same as out of date.
        if (ph === "review" && stale.length === 1 && stale[0] === "video" && !fs.existsSync(path.join(projectDir(id), "out", `${id}.mp4`))) return "○";
        return stale.length ? "~" : "✓";
      };
      const faults = projectIssues(projectDir(id)).length;
      console.log(`${p.id.padEnd(28)} ${p.channel.padEnd(10)} ${PHASES.map((ph) => cell(ph).padEnd(7)).join("")}${faults ? ` ${faults} lỗi code` : ""}`);
    }
    console.log("\n✓ done   ~ done but out of date   ○ video not on this machine   – skipped   · pending   ? awaiting approval   … waiting for a satellite   ✗ failed");
  },

  /**
   * `vedee metrics <project>` (Q+3): how much the picture changes, from the layout measurements (taken now when there
   * are none) and the scene times. Writes work/metrics.json; reports only, never blocks.
   */
  metrics(id) {
    const { dir, channel } = load(id);
    const layoutFile = path.join(dir, "work", "layout.json");
    if (!fs.existsSync(layoutFile) && !run(process.execPath, [corePath("cli", "vedee.mjs"), "layout", id])) fail(`${id}: could not measure the layout (vedee layout ${id})`);
    if (!fs.existsSync(layoutFile)) fail(`${id}: no layout measurements in work/layout.json`);
    const script = read(path.join(dir, "4-script.json"));
    const sb = read(path.join(dir, "6-storyboard.json"));
    const typeOf = new Map(sb.scenes.map((sc) => [sc.id, sc.type]));
    const times = sceneTimes(dir, channel, script, sb, read(path.join(dir, "timeline.json"))).map((t) => ({ ...t, type: typeOf.get(t.id) }));
    const m = visualMetrics(read(layoutFile), times, channel.format.fps);
    // `inputs`: what these numbers were measured from, so a reader can tell they are stale without trusting file times.
    write(path.join(dir, "work", "metrics.json"), { core: CORE_VERSION, inputs: metricsInputs(dir), ...m });
    console.log(`${id}: ${m.seconds} giây, ${m.scenes} cảnh, ${m.events} sự kiện hình (${m.eventsPerMinute}/phút), ${m.motions} chuyển động`);
    console.log(`  khoảng không có sự kiện hình dài nhất: ${m.longestQuiet.seconds} giây (sau một sự kiện ở ${m.longestQuiet.after})`);
    console.log(`  loại cảnh: ${Object.entries(m.sceneTypes).map(([t, v]) => `${t} ${v.count} (${v.share}%)`).join(", ")}`);
    return m;
  },

  /**
   * `vedee issues [--write]` (Q4): every project's open renderer faults, and the tasks for Vedee: each kind of fault
   * open in two videos or more. `--write` (re)writes each reviewed project's work/core-issues.json from its review,
   * with frames when the video is on this machine.
   */
  issues(...flags) {
    const ids = fs.readdirSync(projectsPath(WORKSPACE)).filter((id) => fs.existsSync(projectsPath(WORKSPACE, id, "project.json")));
    const byProject = Object.fromEntries(ids.map((id) => [id, flags.includes("--write") ? writeCoreIssues(id) : projectIssues(projectDir(id))]));
    let open = 0;
    for (const [id, issues] of Object.entries(byProject)) {
      if (!issues.length) continue;
      open += issues.length;
      console.log(`${id}: ${issues.length} lỗi trong code dựng hình`);
      for (const i of issues) console.log(`  ${i.severity === "blocker" ? "✗" : "·"} ${i.scene} [${i.kind}] ${i.note}${i.frame ? `  (${path.posix.join("projects", id, i.frame)})` : ""}`);
    }
    if (!open) return console.log("no open faults in Vedee's code");
    const tasks = coreTasks(byProject);
    console.log(tasks.length ? `\nViệc cần sửa ở Vedee (lặp ở từ hai video):` : "\nNo kind of fault repeats across videos yet.");
    for (const t of tasks) {
      console.log(`- ${t.label} [${t.kind}]: ${t.seen.length} chỗ ở ${t.projects.length} video (${t.projects.join(", ")})`);
      for (const s of t.seen) console.log(`    ${s.project} ${s.scene}${s.frame ? ` (${path.posix.join("projects", s.project, s.frame)})` : ""}: ${s.note}`);
    }
    return tasks;
  },

  /**
   * `vedee migrate <project>`: move a project made for an older core release to this one. Every check runs first;
   * the project's `core` is raised only when they all pass, so a project never claims a release it does not meet.
   */
  migrate(id) {
    if (!id) fail("usage: vedee migrate <project>");
    const { dir, project } = load(id);
    if (sameRelease(project.core) && project.core === CORE_VERSION) return console.log(`${id}: already on core ${CORE_VERSION}`);
    const problems = check(id, { anyCore: true });
    if (problems.length) fail(`${id} cannot move from core ${project.core} to ${CORE_VERSION} yet, ${problems.length} problem(s):\n  - ${problems.join("\n  - ")}`);
    write(path.join(dir, "project.json"), { ...read(path.join(dir, "project.json")), core: CORE_VERSION });
    console.log(`${id}: moved from core ${project.core} to ${CORE_VERSION}`);
  },

  /**
   * The laws a channel answers to, base laws (core/laws.json) and its own: `vedee law list [channel]`, or
   * `vedee law add "<rule>" --why "<reason>" [--applies storyboard,art] [--channel <id>]`.
   * A law added here goes to the channel's own laws.json and is told to every agent it applies to from the next
   * run on. Base laws are changed in core/laws.json, in Vedee itself. Making a machine check for it
   * is a code change in core/pipeline/phases.mjs.
   */
  law(sub, ...rest) {
    const flag = (name) => (rest.includes(name) ? rest[rest.indexOf(name) + 1] : undefined);
    const channels = fs.readdirSync(path.join(WORKSPACE, "channels"));
    const channel = flag("--channel") ?? (sub === "list" && rest[0] ? rest[0] : channels[0]);
    if (!channels.includes(channel)) fail(`no channel "${channel}" (channels: ${channels.join(", ")})`);
    const file = channelPath(WORKSPACE, channel, "laws.json");
    const data = fs.existsSync(file) ? read(file) : { laws: [] };
    const baseIds = new Set(loadBaseLaws().map((l) => l.id));
    if (sub === "list") {
      for (const l of loadLaws(WORKSPACE, channel))
        console.log(`${l.id}  ${l.rule}\n       vì: ${l.why}\n       áp dụng: ${l.applies.join(", ")}   kiểm tra máy: ${checkText(l) ?? "chưa có (chỉ nhắc trong lời dặn)"}   ${baseIds.has(l.id) ? "luật nền (core)" : `luật kênh ${channel}`}\n`);
      return;
    }
    if (sub === "add") {
      const rule = rest[0];
      const why = flag("--why");
      if (!rule || rule.startsWith("--") || !why) fail('usage: vedee law add "<rule>" --why "<reason>" [--applies storyboard,art] [--channel <id>]');
      const applies = (flag("--applies") ?? "direction,storyboard,art,sound").split(",");
      // A channel's new laws are numbered from L-101: base laws stay below L-100, so a later Vedee can add a
      // base law without taking an id a workspace already uses.
      const nextId = nextChannelLawId(WORKSPACE, channel);
      data.laws.push({ id: nextId, rule, why, applies, check: null, origin: `${today()}, thêm bằng lệnh vedee law add.` });
      const problems = validateFile("laws", data);
      if (problems.length) fail(problems.join("; "));
      write(file, data);
      console.log(`added ${nextId} to channels/${channel}/laws.json (no machine check yet: agents are told, nothing verifies it)`);
      return;
    }
    fail('usage: vedee law list [channel] | vedee law add "<rule>" --why "<reason>"');
  },

  /**
   * A channel's settings. `show` prints what the channel works with (its channel.json over Vedee's base,
   * core/channel-defaults.json); `trim` rewrites channel.json to only what differs from the base, so that later
   * defaults reach it. Trimming never changes the settings: it checks that they resolve the same before writing.
   */
  channel(sub, id) {
    const channels = fs.readdirSync(path.join(WORKSPACE, "channels"));
    const channel = id ?? channels[0];
    if (!["show", "trim"].includes(sub)) fail("usage: vedee channel show|trim [channel]");
    if (!channels.includes(channel)) fail(`no channel "${channel}" (channels: ${channels.join(", ")})`);
    const file = channelPath(WORKSPACE, channel, "channel.json");
    const resolved = readChannel(WORKSPACE, channel);
    const problems = validateFile("channel", resolved);
    if (problems.length) fail(`channels/${channel}/channel.json is not valid: ${problems.join("; ")}`);
    if (sub === "show") return console.log(JSON.stringify(resolved, null, 2));
    // id, name and editorial are the channel's own: always written, even if they happen to match the base.
    const own = Object.fromEntries(["id", "name", "editorial"].map((k) => [k, resolved[k]]));
    const trimmed = { ...own, ...settingsDiff(channelDefaults(), resolved) };
    if (JSON.stringify(resolveChannel(trimmed)) !== JSON.stringify(resolved)) fail("trimming would change the settings; channel.json left as it is");
    write(file, trimmed);
    const kept = Object.keys(trimmed).filter((k) => !(k in own));
    console.log(`channels/${channel}/channel.json: keeps id, name, editorial${kept.length ? ` and what differs from Vedee's base: ${kept.join(", ")}` : ""}`);
  },

  /** Show which outside tools Vedee can use on this machine. `vedee tools test` asks the image tool for one picture. */
  async tools(sub) {
    let llm = "none";
    try {
      llm = backend();
    } catch {
      // none
    }
    const configured = loadImageTools(WORKSPACE);
    const image = detectImageTool(WORKSPACE);
    console.log(`Claude backend:  ${llm}`);
    console.log(`Image tool:      ${image ? image.name : "none detected"}  (configured in vedee.tools.json: ${configured.map((t) => t.name).join(", ") || "none"})`);
    if (!image) console.log('                 Illustrations marked "raster" are drawn as vector until one is available.');
    if (sub !== "test") return;
    if (!image) fail("no image tool to test: install one and list it in vedee.tools.json");
    if (image.satellite) fail(`${image.name} is a satellite: it paints outside Vedee and hands pictures in with \`vedee submit\`, so there is nothing to run from here`);
    // One harmless picture, written to a scratch folder, to prove the tool really produces a file here.
    const dir = path.join(WORKSPACE, ".vedee", "tool-test");
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    console.log(`\nAsking ${image.name} for one test picture (this can take a minute)…`);
    const started = Date.now();
    const { file, error } = await generateImage(image, "A single red apple on a wooden table, flat illustration, plain cream background.", path.join(dir, "test"));
    if (error) fail(`image tool test failed: ${error}`);
    console.log(`OK: ${path.relative(WORKSPACE, file)}  (${Math.round(fs.statSync(file).size / 1024)} KB, ${path.extname(file).slice(1)}, ${Math.round((Date.now() - started) / 1000)}s)`);
  },

  /**
   * What this machine offers Vedee, and for each missing thing: the phases it stops, how to get it, and what Vedee
   * does instead; then every model provider the workspace allows (docs/plan/providers.md): access, interface, and the
   * capabilities a probe verified. `--probe [<provider>]` runs the capability-probes first (a small paid call per
   * provider found) and keeps what they find in .vedee/providers.json; without it nothing is called. `--json` is for
   * agents. Exits with an error only when the workspace itself is missing; a missing tool is reported, not fatal.
   */
  async doctor(...flags) {
    const at = flags.indexOf("--probe");
    const only = at >= 0 && flags[at + 1] && !flags[at + 1].startsWith("--") ? flags[at + 1] : null;
    if (only && !PROVIDERS.includes(only)) fail(`--probe takes a provider name: ${PROVIDERS.join(", ")}`);
    const env = probeEnvironment({ workspace: WORKSPACE, coreRoot: CORE_ROOT });
    if (at >= 0) console.error(`Dò năng lực ${only ?? "mọi provider tìm thấy"} (mỗi provider một lần gọi nhỏ, có thể tính phí)…`);
    const { providers, problems, notes } = await providerReport({ workspace: WORKSPACE, probe: at >= 0, only });
    const report = { core: CORE_VERSION, workspace: WORKSPACE, node: process.versions.node, capabilities: env, providers, ...(problems.length ? { toolsProblems: problems } : {}), ...(notes.length ? { toolsNotes: notes } : {}) };
    if (flags.includes("--json")) console.log(JSON.stringify(report, null, 2));
    else {
      console.log(`vedee ${CORE_VERSION}, workspace ${WORKSPACE}, node ${process.versions.node}\n`);
      for (const c of env) {
        console.log(`${c.ok ? "✓" : "✗"} ${c.key.padEnd(13)} ${c.found}`);
        if (c.ok) continue;
        console.log(`  cần cho:   ${c.neededBy.join(", ")}`);
        console.log(`  cách có:   ${c.fix}`);
        console.log(`  nếu thiếu: ${c.fallback ?? "các pha trên không chạy được trên máy này"}`);
      }
      console.log("\nprovider (access, interface): năng lực đã xác minh");
      for (const p of providers) {
        const mark = p.usable === true ? "✓" : p.usable === null ? "?" : "✗";
        const caps = p.capabilities.verified.length ? p.capabilities.verified.join(", ") : p.capabilities.declared.length ? `tự khai: ${p.capabilities.declared.join(", ")}` : "";
        const why = p.problem ?? (p.usable === null ? "chưa dò: vedee doctor --probe" : p.found ? "" : p.detail);
        console.log(`${mark} ${p.id.padEnd(26)} ${[p.access, p.interface].filter(Boolean).join(", ").padEnd(20)} ${[caps, why].filter(Boolean).join("; ")}${p.capabilities.stale ? " (kết quả dò đã cũ)" : ""}`);
      }
      for (const m of [...problems, ...notes]) console.log(`  vedee.tools.json: ${m}`);
    }
    if (!env.find((c) => c.key === "workspace").ok) process.exitCode = 1;
  },

  /** ESLint and TypeScript over the workspace's own code (channels and projects), with Vedee's rules. */
  lint() {
    const es = eslintOn(["channels", "projects"].filter((d) => fs.existsSync(path.join(WORKSPACE, d))), false);
    const ts = spawnSync(process.execPath, [binOf("typescript", "bin/tsc"), "-p", workspaceTsconfig()], { cwd: WORKSPACE, stdio: "inherit" });
    if (es.status !== 0 || ts.status !== 0) fail(`the workspace's code has problems (${[es.status !== 0 && "ESLint", ts.status !== 0 && "TypeScript"].filter(Boolean).join(", ")})`);
    console.log("lint: channels and projects pass ESLint and TypeScript");
  },

  /** Record that core/VERSION names the renderer as it is now. Refuses when the renderer changed and the version did not. */
  stamp(...flags) {
    const picture = flags.includes("--picture");
    const keep = flags.includes("--keep-picture");
    if (picture && keep) fail("--picture and --keep-picture contradict each other");
    const stamp = readStamp();
    const version = coreVersion();
    const fingerprint = rendererFingerprint();
    if (stamp?.version === version && stamp.fingerprint === fingerprint && stamp.picture && (!picture || stamp.picture === version))
      return console.log(`core ${version}: the stamp is up to date (videos change at ${stamp.picture})`);
    if (stamp?.version === version && stamp.fingerprint !== fingerprint) fail(`the renderer changed since core ${version} was stamped: raise core/VERSION first, so frozen videos notice`);
    if (stamp?.version === version && picture && stamp.picture !== version) fail(`core ${version} is already stamped: raise core/VERSION first, then \`vedee stamp --picture\``);
    if (keep && !stamp?.picture) fail("there is no earlier picture version to keep: stamp without --keep-picture");
    if (keep) console.log(`WARNING: --keep-picture says this renderer change draws the same pixels as before (\`npm run test:render\` green is necessary, not proof: it compares renders of the same commit, and the claim needs an independent review). If that is wrong, finished videos will not notice they are out of date.`);
    const next = nextStamp(stamp, version, fingerprint, picture, keep);
    write(STAMP_FILE, next);
    console.log(`core ${version}: stamped (${fingerprint}); videos ${next.picture === version ? "change with this version" : `change at ${next.picture}, as before`}`);
  },

  /** Record the project's current files as the baseline, e.g. after migrating or hand-writing them. */
  lock(id) {
    const { dir, project } = load(id);
    const before = readLock(dir);
    const video = path.join(dir, "out", `${id}.mp4`);
    // The rendered video is not kept in git, so a machine without it can still keep an approved video as it is,
    // but only for a new core: the approved video's fingerprint is carried over, never replaced by "missing".
    // Anything else that changed since the render means the video on the owner's machine no longer matches;
    // that needs the video (re-render, or lock where it is).
    const carry = !fs.existsSync(video) && before.phases.render && before.phases.review;
    if (carry) {
      const changed = staleInputs(id, "render").filter((k) => k !== "core");
      if (changed.length)
        fail(`${id}: ${changed.join(", ")} changed since the render, and ${path.relative(WORKSPACE, video)} is not on this machine. Lock on the machine that has the approved video, or re-render.`);
    }
    for (const phase of PHASES) if (project.phases[phase].status === "done") record(id, phase);
    if (carry) {
      const lock = readLock(dir);
      lock.phases.render.output = before.phases.render.output;
      lock.phases.review = before.phases.review;
      saveLock(dir, lock);
      console.log(`${id}: ${path.relative(WORKSPACE, video)} is not on this machine; kept the approved video's fingerprint from the last lock`);
    }
    console.log(`${id}: recorded ${Object.keys(readLock(dir).phases).length} phases in project.lock.json`);
  },
});
