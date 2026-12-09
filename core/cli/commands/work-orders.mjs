/* global console */
// `vedee` commands for work handed to an agent outside Vedee: next, submit.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { detectImageTool } from "../../pipeline/imagegen.mjs";
import { PHASE_INFO, probeEnvironment } from "../../pipeline/satellites.mjs";
import { checkRasterImage, imageFormat } from "../../pipeline/raster.mjs";
import { CORE_ROOT, WORKSPACE } from "../../pipeline/paths.mjs";
import { checkText, loadLaws, PHASE_FN, rasterArt, criteriaFor, artStyleOf, logWork, rasterItems, rasterOrderPrompt, rasterOrders, submitCommand, readImageRequests, CRITERIA_ROLE } from "../../pipeline/phases.mjs";
import { pendingTickets } from "../../pipeline/host/host.mjs";
import { CORE_VERSION, PHASES, PARALLEL, GATE_AFTER, read, write, fail, sha, load, setPhase, validateFile } from "../context.mjs";
import { recordSubmission, submissionProblems, SUBMISSION_VERSION } from "../../pipeline/providers/ledger.mjs";
import { approvalOf, inputsOf, outputHash, outputOf, readLock, saveLock, staleInputs } from "../lock.mjs";
import { commands } from "../commands.mjs";
import { NEXT_VERSION } from "../shared.mjs";

Object.assign(commands, {
  /**
   * The work a project waits for now, as work orders any agent can follow: `vedee next <project> [--json]`.
   * Read-only. Lists the first phase that is not done and current, or one per line of work where the lines run
   * side by side. Each item says who acts (the owner at a gate, otherwise Vedee through `vedee run`), what is
   * made, from which files, against which schema, laws and criteria, and what this machine lacks for it.
   */
  next(id, ...flags) {
    if (!id || id.startsWith("--")) fail("usage: vedee next <project> [--json]");
    const { dir, project, channel } = load(id);
    const env = probeEnvironment({ workspace: WORKSPACE, coreRoot: CORE_ROOT });
    const laws = loadLaws(WORKSPACE, project.channel);
    const rel = (p) => path.relative(WORKSPACE, p);
    // Asks waiting for the host (provider `host`), from every line of work: the host may answer them side by side.
    const asks = pendingTickets(path.join(dir, "work")).map((t) => ({
      id: t.id,
      call: t.call,
      needs: { schema: Boolean(t.schema), search: t.search ?? 0, vision: (t.images ?? []).length > 0, effort: t.effort },
      ...(t.expects ? { expects: t.expects } : {}),
      ...(t.order ? { order: t.order } : {}),
      ticket: rel(path.join(dir, "work", "asks", `${t.id}.json`)),
      images: (t.images ?? []).map((i) => rel(path.resolve(i))),
      answer: `vedee answer ${id} ${t.id} <file> --provider <name> --model <name>`,
    }));

    // The same reading of a phase as `step`, without acting on it.
    const pending = (phase) => {
      const state = project.phases[phase].status;
      if (state === "skipped") return null;
      const gate = GATE_AFTER[phase];
      if (state === "awaiting_approval") return { state: "awaiting-approval", gate };
      if (state === "waiting") return { state: String(project.phases[phase].note ?? "").startsWith("chờ chủ nhà") ? "waiting-for-host" : "waiting-for-satellite" };
      if (state !== "done") return { state: state === "failed" ? "failed" : "pending" };
      let changed = staleInputs(id, phase);
      if (PHASE_FN[phase]) changed = changed.filter((k) => !k.startsWith("channel.") && k !== "scene catalog");
      if (phase === "review" && changed.length === 1 && changed[0] === "video" && !fs.existsSync(path.join(dir, "out", `${id}.mp4`))) return null;
      const approval = gate ? approvalOf(id, gate) : null;
      if (changed.length) return { state: approval ? "approved-but-out-of-date" : "out-of-date", changed, gate };
      if (approval && approval.output !== outputHash(id, phase)) return { state: "edited-after-approval", gate };
      return null;
    };

    const order = (phase, p) => {
      const info = PHASE_INFO[phase];
      const ownerActs = ["awaiting-approval", "approved-but-out-of-date", "edited-after-approval"].includes(p.state);
      // Raster illustrations a satellite paints: what to paint, and how to hand each in.
      const imageTool = detectImageTool(WORKSPACE);
      const requests = phase === "art" && imageTool?.satellite ? rasterOrders({ workspace: WORKSPACE, dir, project, channel, artHashes: readLock(dir).art ?? {} }) : [];
      const satelliteActs = p.state === "waiting-for-satellite" && requests.length > 0;
      const hostActs = p.state === "waiting-for-host" && asks.length > 0;
      const approve = `vedee approve ${id} ${p.gate}${p.gate === "angle" ? " --pick <id>" : ""}`;
      const missing = env.filter((c) => !c.ok && info.needs.includes(c.key)).map((c) => ({ key: c.key, fix: c.fix, fallback: c.fallback }));
      const criteria = CRITERIA_ROLE[phase] ? criteriaFor(dir, CRITERIA_ROLE[phase]) : [];
      return {
        phase,
        state: p.state,
        ...(p.changed ? { changed: p.changed } : {}),
        ...(project.phases[phase].note ? { note: project.phases[phase].note } : {}),
        maker: info.maker,
        acceptor: info.acceptor,
        deliverable: info.deliverable,
        output: rel(path.join(dir, outputOf(dir, id, phase))),
        schema: info.schema ? `core/schemas/${info.schema}.schema.json` : null,
        inputs: Object.keys(inputsOf(id, phase)).filter((k) => /\.json$/.test(k) && fs.existsSync(path.join(dir, k))).map((k) => rel(path.join(dir, k))),
        laws: laws.filter((l) => l.applies.includes(phase)).map((l) => ({ id: l.id, rule: l.rule, check: checkText(l) })),
        criteria,
        who: ownerActs ? "owner" : satelliteActs ? "satellite" : hostActs ? "host" : "vedee",
        command: ownerActs
          ? p.state === "approved-but-out-of-date" ? [`vedee redo ${id} ${phase}`, approve] : [approve]
          : satelliteActs ? [...requests.map((r) => submitCommand(id, r.item)), `vedee run ${id}`]
          : hostActs ? [...asks.map((a) => a.answer), `vedee run ${id}`] : [`vedee run ${id}`],
        missing,
        // Which phases a satellite can hand work in for today (`vedee submit`), may later, or never will.
        satellite: phase === "art" ? "raster" : info.satellite ? "planned" : "never",
        _requests: requests,
      };
    };

    const items = [];
    const grouped = new Set(PARALLEL.flat());
    for (const phase of PHASES) {
      if (grouped.has(phase)) {
        if (phase !== PARALLEL[0][0]) continue;
        for (const line of PARALLEL) {
          const first = line.map((ph) => [ph, pending(ph)]).find(([, p]) => p);
          if (first) items.push(order(...first));
        }
        if (items.length) break;
        continue;
      }
      const p = pending(phase);
      if (p) {
        items.push(order(phase, p));
        break;
      }
    }
    // How a satellite works with these orders: the guide that ships with Vedee.
    const guide = path.relative(WORKSPACE, path.join(CORE_ROOT, "docs", "guide", "provider-guide.md"));
    // v2: every piece of work waiting for a hand-in is an entry of `orders`: a host's ticket (hand in with `vedee answer`)
    // or a raster picture to paint (hand in with `vedee submit`). `asks` and `items[].requests` of v1 are gone.
    const requestsOf = items.flatMap((it) => it._requests ?? []);
    const orders = [
      ...asks.map((a) => ({
        id: a.id,
        call: a.call,
        handIn: { via: "answer", ticket: a.ticket },
        needs: a.needs,
        ...(a.expects ? { expects: a.expects } : {}),
        ...(a.order ? { order: a.order } : {}),
        images: a.images,
        command: a.answer,
      })),
      ...requestsOf.map((r) => ({
        id: r.id,
        call: "art",
        handIn: { via: "submit", item: r.item },
        needs: { schema: false, search: 0, vision: r.asset?.operation === "edit", effort: null },
        images: [],
        order: r,
        command: submitCommand(id, r.item),
      })),
    ];
    for (const it of items) delete it._requests;
    const result = { version: NEXT_VERSION, project: id, channel: channel.id, core: CORE_VERSION, guide, finished: items.length === 0, items, orders };
    // What is printed is held to its schema, so a reader never meets a shape the schema does not describe.
    const broken = validateFile("next", result);
    if (broken.length) throw new Error(`vedee next made output that breaks its schema: ${broken.join("; ")}`);
    if (flags.includes("--json")) return console.log(JSON.stringify(result, null, 2));
    if (!items.length) return console.log(`${id}: xong, không còn việc nào chờ`);
    for (const o of orders.filter((o) => o.handIn.via === "answer")) console.log(`${id}: phiếu ${o.id} (${o.call}) chờ chủ nhà trả lời: ${o.handIn.ticket}\n  lệnh:        ${o.command}\n`);
    if (items.some((it) => it.who === "satellite")) console.log(`hướng dẫn cho vệ tinh: ${guide}\n`);
    for (const it of items) {
      console.log(`${id}: ${it.phase} (${it.state}) — ${it.deliverable}`);
      console.log(`  ai làm:      ${it.who === "owner" ? "chủ kênh" : `${it.maker}, nghiệm thu: ${it.acceptor}`}`);
      console.log(`  ghi ra:      ${it.output}${it.schema ? `  (schema ${it.schema})` : ""}`);
      if (it.inputs.length) console.log(`  đọc từ:      ${it.inputs.join(", ")}`);
      if (it.laws.length) console.log(`  luật:        ${it.laws.map((l) => l.id).join(", ")}`);
      if (it.changed) console.log(`  đã đổi:      ${it.changed.join(", ")}`);
      if (it.note) console.log(`  ghi chú:     ${it.note}`);
      for (const m of it.missing) console.log(`  thiếu ${m.key}: ${m.fallback ?? m.fix}`);
      for (const o of orders.filter((o) => o.handIn.via === "submit" && it.phase === "art")) console.log(`  ảnh cần vẽ:  ${o.handIn.item.replace(/^art\//, "")}${o.order?.asset?.operation === "edit" ? " (sửa hình đã có)" : ""}${o.order?.previous ? `, đạo diễn trả lại: ${o.order.previous.note}` : ""}`);
      console.log(`  lệnh:        ${it.command.join("  &&  ")}\n`);
    }
  },

  /**
   * A raster illustration painted outside Vedee, by a satellite (docs/plan/providers.md, stage 2):
   * `vedee submit <project> art/<name> <file> --provider <name> --model <name> [--snapshot <id>] [--prompt-file <file>]`.
   * The picture passes the same machine checks as one from an image tool, or nothing is written and the problems
   * are printed for the satellite to fix. Once in, it is fingerprinted like any illustration, and who painted it is
   * kept in art/manifest.json. A picture handed in after the art phase finished opens that phase again (only it:
   * the voice is never redone for a picture), so the director looks at it before it reaches a video.
   */
  submit(id, item, file, ...flags) {
    const usage = "usage: vedee submit <project> art/<name> <file> --provider <name> --model <name> [--snapshot <id>] [--prompt-file <file>]";
    if ([id, item, file].some((a) => !a || a.startsWith("--"))) fail(usage);
    const flag = (name) => {
      const v = flags.includes(name) ? flags[flags.indexOf(name) + 1] : undefined;
      if (flags.includes(name) && (!v || v.startsWith("--"))) fail(`${name} needs a value. ${usage}`);
      return v;
    };
    const provider = flag("--provider");
    const model = flag("--model");
    if (!provider || !model) fail(`--provider and --model are required: they are how a picture is traced back. ${usage}`);
    const m = /^art\/([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(item);
    if (!m) fail(`"${item}": only raster illustrations can be handed in, as art/<name>`);
    const name = m[1];
    const { dir, project, channel } = load(id);
    const items = rasterItems(dir, channel);
    const a = items.find((x) => x.name === name);
    if (!a) fail(`${id}: the art brief has no raster illustration "${name}" (raster: ${items.map((x) => x.name).join(", ") || "none"})`);
    const lock = readLock(dir);
    if (name in rasterArt(dir) && lock.art?.[name] === a.fingerprint)
      fail(`${id}: art/${name} is already painted for this description and style. A new picture follows a director's note or a changed description.`);
    const src = path.resolve(file);
    if (!fs.existsSync(src)) fail(`no file ${file}`);
    const problems = checkRasterImage(name, src, { aspect: "square", paper: a.paper });
    if (problems.length) fail(`${id}: art/${name} was not accepted; nothing was written:\n  - ${problems.join("\n  - ")}`);
    const promptFile = flag("--prompt-file");
    if (promptFile && !fs.existsSync(promptFile)) fail(`no file ${promptFile}`);
    const prompt = promptFile ? fs.readFileSync(promptFile, "utf8") : rasterOrderPrompt(a, readImageRequests(dir));

    const format = imageFormat(src);
    // The ledger (work/asks.json): this hand-in, as a submission v1, with the file and what it was checked as.
    const submission = {
      version: SUBMISSION_VERSION,
      order: `art-${a.fingerprint.slice(0, 12)}`, // the id of the work order this hand-in answers (rasterOrders, phases.mjs)
      project: id,
      item,
      agent: "illustrator",
      role: "maker",
      by: { provider, access: null, model, declared: true },
      via: "submit",
      files: [{ path: `art/${name}.${format}`, sha256: crypto.createHash("sha256").update(fs.readFileSync(src)).digest("hex") }],
      promptHash: sha(prompt),
      usage: { input: 0, output: 0, searches: 0, images: 1 },
      check: { ok: true, problems: [] },
      at: new Date().toISOString(),
      call: "art",
    };
    const broken = submissionProblems(submission);
    if (broken.length) fail(`${id}: art/${name} was not accepted; nothing was written:\n  - ${broken.join("\n  - ")}`);
    const artDir = path.join(dir, "art");
    fs.mkdirSync(artDir, { recursive: true });
    for (const ext of [".png", ".jpg", ".jpeg", ".webp", ".svg"]) fs.rmSync(path.join(artDir, `${name}${ext}`), { force: true });
    fs.copyFileSync(src, path.join(artDir, `${name}.${format}`));
    lock.art = { ...(lock.art ?? {}), [name]: a.fingerprint };
    const reopen = project.phases.art.status === "done";
    if (reopen) delete lock.phases.art;
    saveLock(dir, lock);
    const manifestFile = path.join(artDir, "manifest.json");
    const manifest = fs.existsSync(manifestFile) ? read(manifestFile) : { style: artStyleOf(dir, channel).styleHash, art: {} };
    manifest.art[name] = a.fingerprint;
    const snapshot = flag("--snapshot");
    manifest.provenance = {
      ...(manifest.provenance ?? {}),
      [name]: { provider, model, ...(snapshot ? { snapshotId: snapshot } : {}), promptHash: sha(prompt), references: [], at: new Date().toISOString() },
    };
    write(manifestFile, manifest);
    if (reopen) setPhase(dir, "art", "pending", `art/${name} handed in by ${provider}: the director looks at it again`);
    recordSubmission(path.join(dir, "work"), submission);
    logWork(dir, "submit", { item, provider, model, ...(snapshot ? { snapshotId: snapshot } : {}), format, promptHash: sha(prompt) });
    console.log(`${id}: art/${name} accepted (${format}, ${provider} ${model})${reopen ? "; the art phase is open again for the director's review" : ""}. Continue with: vedee run ${id}`);
  },
});
