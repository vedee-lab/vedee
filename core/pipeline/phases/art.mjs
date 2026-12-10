/* global console */
// The illustrator: art phase, raster illustrations (push and pull). (split from phases.mjs; behaviour unchanged.)
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { detectImageTool, generateImage } from "../imagegen.mjs";
import { checkRasterImage } from "../raster.mjs";
import { readToolsConfig } from "../providers/config.mjs";
import { paintRaster } from "../providers/paint-raster.mjs";
import { wantsRouter } from "../providers/route-ask.mjs";
import { buildOrder } from "../orders.mjs";
import { KINDS, ROLES, addUsage, callOf, fillKind, read, readDirection, schemaOf, write } from "./shared.mjs";
import { MORPH_SILHOUETTE, svgPartsOf, checkSilhouette, checkSvg, cleanSvg, containerParts, containersOf, rasterArt, svgArtNames } from "./storyboard.mjs";
import { isArtKey } from "./cues.mjs";
import { checkText, lawsFor, loadLaws } from "./laws.mjs";
import { ORDER_INPUTS, askOrder, criteriaFor, makeChecked, system, workOrder } from "./work.mjs";

// ------------------------------------------------------------------ illustrator (art)

const BACKGROUND_TILE = KINDS["background-tile"].name;
export const BACKDROP_PREFIX = KINDS.backdrop.namePrefix;
/** The art phase names a backdrop BACKDROP_PREFIX + its name, so a name the director wrote with the prefix loses it (check "backdrop-name"). */
export const stripBackdropPrefix = (direction) => {
  for (const b of direction?.backdrops ?? []) if (typeof b.name === "string" && b.name.startsWith(BACKDROP_PREFIX)) b.name = b.name.slice(BACKDROP_PREFIX.length);
};
export const BACKDROP_VIEWBOX = KINDS.backdrop.canvas.viewBox;
const ART_BATCH = 4;

/**
 * Draws what the storyboard asked for, plus the background pattern, as SVG files in the project's art/ folder.
 * Batches are drawn by separate calls in parallel; the direction's style brief is what keeps them one set.
 */
// Roughly how large an illustration appears in each place it can be used, in screen pixels of 1080.
const USED_SIZE = { versus: 450, spot: 600, callouts: 600, balance: 240, poll: 410, map: 110, lineup: 320, journey: 220, morph: 640, tableau: 260 };

/** What the illustrator is told about a part a callouts label points at; the same words are read back to check the drawing. */
const CALLOUT_PART_TAG = "tag with data-part=";

// What the illustrator is told about the two halves of a tableau container (check "container-pair").
const CONTAINER_BACK = "container back: the inside and the rear rim only, drawn empty so things can be seen in it; nothing that belongs to the front";
const CONTAINER_FRONT = "container front: the body and the front rim only, drawn so that it hides the lower part of what sits inside; it lines up exactly with its back (same 400x400 frame, same position and width)";
const TABLEAU_OBJECT = "tableau object: one clear block, centred, standing on the bottom edge, no background and no shadow";

/** Where each illustration is used, so an illustrator knows the size and the company it keeps. */
export const artUsage = (dir) => {
  const usage = {};
  const file = path.join(dir, "6-storyboard.json");
  if (!fs.existsSync(file)) return usage;
  for (const sc of read(file).scenes) {
    const container = new Set(containersOf(sc).map((c) => c.art));
    const visit = (node) => {
      if (Array.isArray(node)) return node.forEach(visit);
      if (!node || typeof node !== "object") return;
      for (const [k, v] of Object.entries(node)) {
        if (isArtKey(k) && typeof v === "string") {
          if (sc.type === "tableau" && container.has(v)) {
            // A container is drawn as two files named after its art.
            const [back, front] = containerParts(v);
            const size = `tableau scene, about ${USED_SIZE.tableau}px wide`;
            (usage[back] ??= []).push(size, CONTAINER_BACK, TABLEAU_OBJECT);
            (usage[front] ??= []).push(size, CONTAINER_FRONT, TABLEAU_OBJECT);
            continue;
          }
          const said = node.label ?? node.note ?? node.tag ?? node.name ?? "";
          (usage[v] ??= []).push(`${sc.type} scene, about ${USED_SIZE[sc.type] ?? 400}px wide${said ? `, labelled "${said}"` : ""}`);
          if (sc.type === "morph") usage[v].push(MORPH_SILHOUETTE);
          if (sc.type === "tableau") usage[v].push(TABLEAU_OBJECT);
          // Check "callout-part": the elements the labels point at carry their names, so the label can be placed beside them.
          if (sc.type === "callouts")
            for (const c of node.callouts ?? []) if (c.part) usage[v].push(`${CALLOUT_PART_TAG}"${c.part}" on the element(s) that show "${c.text}" (a g or a shape; the attribute only, nothing else changes)`);
        } else visit(v);
      }
    };
    visit(sc.props);
  }
  return usage;
};

/** The other illustrations that share a scene with each one, in storyboard order (what a returned drawing must stay a set with). */
const sceneSiblings = (dir) => {
  const siblings = new Map();
  const file = path.join(dir, "6-storyboard.json");
  if (!fs.existsSync(file)) return siblings;
  for (const sc of read(file).scenes) {
    const names = [];
    const visit = (node) => {
      if (Array.isArray(node)) return node.forEach(visit);
      if (!node || typeof node !== "object") return;
      for (const [k, v] of Object.entries(node)) {
        if (isArtKey(k) && typeof v === "string") names.push(v);
        else visit(v);
      }
    };
    visit(sc.props);
    for (const n of names) siblings.set(n, [...new Set([...(siblings.get(n) ?? []), ...names.filter((m) => m !== n)])]);
  }
  return siblings;
};

/** How many sibling drawings a returned illustration is shown beside (check B0a). */
const MAX_REFERENCES = 2;
/** How many edits of a returned picture may come back unusable before the item is left for a person. */
const MAX_REJECTED_EDITS = 2;

// What the illustrator is told when an item carries `current`: the director returned that drawing.
const RETURNED_RULE = `
Items that carry "current" were returned by the director: "current" is the drawing as it stands and "directorNote" is
what is wrong with it. Do not draw them again from nothing. Return the same drawing with only what the note asks
changed: keep every shape, colour and proportion the note does not mention. "references" (when present) are drawings of
the same scene that were accepted: match their style, do not copy them.`;

// ------------------------------------------------------------------ raster illustrations (push and pull)
//
// The same style, fingerprint and prompt serve an image tool Vedee runs and a satellite that hands a picture in
// with `vedee submit` (docs/plan/providers.md), so the two ways can never drift apart.

/** The style brief this video's illustrations follow, its short hash, and the page colour. */
export const artStyleOf = (dir, channel) => {
  const d = readDirection(dir);
  const style = d
    ? `${d.artStyle}\nPalette: ${JSON.stringify(d.palette)} (ink for outlines; do not introduce colours far from these).\nConcept of the video: ${d.concept}`
    : channel.editorial.artStyle;
  return {
    style,
    styleHash: crypto.createHash("sha1").update(style).digest("hex").slice(0, 8),
    paper: d ? d.palette.paper : channel.theme.colors.paper,
    parts: { artStyle: d ? d.artStyle : channel.editorial.artStyle, palette: d ? d.palette : null, concept: d ? d.concept : null },
  };
};

/** An illustration is current when it exists and was drawn from this description in this style. */
export const artFingerprint = (styleHash, description) => crypto.createHash("sha1").update(`${styleHash}|${description}`).digest("hex").slice(0, 12);

/** What a raster illustration must never show; told to every painter, whoever it is. */
export const RASTER_FORBIDDEN = ["text", "lettering", "watermark", "real person's face", "map", "outline of a country"];

export const rasterPrompt = (description, style, paper, note = "") =>
  `${description}${note ? `\n\nReturned by the director. Fix this: ${note}` : ""}\n\nStyle: ${style}\nSquare image, the subject centred with margin around it, on a plain flat background of colour ${paper}. No ${RASTER_FORBIDDEN.join(", no ")}.`;

const IMAGE_REQUESTS = path.join("work", "image-requests.json");
/** When each raster illustration was first asked of a satellite, for which fingerprint, and any director's note. */
export const readImageRequests = (dir) => (fs.existsSync(path.join(dir, IMAGE_REQUESTS)) ? read(path.join(dir, IMAGE_REQUESTS)) : {});

/**
 * The prompt a raster illustration is ordered with: what `rasterRequests` hands a satellite and what `vedee submit`
 * records as the picture's promptHash, so the hash matches the order that was issued. `asked` is the order book
 * (readImageRequests); the director's note counts only while it was given for this fingerprint.
 */
export const rasterOrderPrompt = (item, asked = {}) => {
  const was = asked[item.name]?.fingerprint === item.fingerprint ? asked[item.name] : null;
  return rasterPrompt(item.description, item.style, item.paper, was?.note);
};

/** The raster illustrations of the art brief, with what a painter needs to know about each. */
export const rasterItems = (dir, channel) => {
  const file = path.join(dir, "6-art-brief.json");
  if (!fs.existsSync(file)) return [];
  const { style, styleHash, paper } = artStyleOf(dir, channel);
  return read(file)
    .art.filter((a) => a.medium === "raster")
    .map((a) => ({ name: a.name, description: a.description, fingerprint: artFingerprint(styleHash, a.description), style, paper }));
};

/** The media type of a raster picture file, by its extension. */
const MEDIA_TYPE = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp" };

/**
 * The work order of one raster illustration (work-order v1, docs/archive/contracts-plan.md 3.2 and 3.3): what a satellite or a
 * painting provider is asked, with the `asset` block that says whether to make the picture or to edit one. When the
 * director returned a picture that stands in `art/`, the order is an edit: that picture is its one `source`, with the
 * director's note as its instruction; otherwise it makes the picture afresh. The id is the art fingerprint's, as before.
 */
export const rasterOrder = ({ workspace, dir, project, channel, item, asked = {} }) => {
  const was = asked[item.name]?.fingerprint === item.fingerprint ? asked[item.name] : null;
  const file = rasterArt(dir)[item.name];
  const operation = was?.note && file ? "edit" : "generate";
  const bytes = file ? fs.readFileSync(path.join(dir, "art", file)) : null;
  const images = operation === "edit" ? [{ role: "source", item: `art/${item.name}`, sha256: crypto.createHash("sha256").update(bytes).digest("hex"), instruction: was.note }] : [];
  const laws = loadLaws(workspace, channel.id).filter((l) => l.applies.includes("art")).map((l) => ({ id: l.id, rule: l.rule, why: l.why, check: checkText(l) }));
  const prompt = rasterOrderPrompt(item, asked);
  const base = buildOrder({
    project: project.id ?? path.basename(dir),
    call: "art",
    roles: ROLES,
    request: { system: "", user: prompt, schema: null, search: 0, effort: "high", images: [] },
    deliverable: "a raster illustration, handed in as a png or jpg file",
    criteria: criteriaFor(dir, "art"),
    laws,
    inputs: ORDER_INPUTS.filter((f) => fs.existsSync(path.join(dir, f))).map((f) => ({ path: f, sha256: crypto.createHash("sha256").update(fs.readFileSync(path.join(dir, f))).digest("hex") })),
    round: (was ? (asked[item.name].returns ?? 1) : 0) + 1,
    previous: was?.note ? { target: `art/${item.name}`, ok: false, severity: "blocker", fix: "art", note: was.note } : null,
    asset: {
      kind: "subject",
      medium: "raster",
      operation,
      images,
      preserve: operation === "edit" ? ["the subject, its shape and its palette, except what the note asks to change"] : [],
      composition: null,
      output: { aspect: "square", minSide: 1024 },
      usedIn: [...new Set(artUsage(dir)[item.name] ?? [])],
    },
  });
  return {
    ...base,
    id: `art-${item.fingerprint.slice(0, 12)}`,
    item: `art/${item.name}`,
    needs: { ...base.needs, output: "image" },
    reply: { schema: null, expects: "a picture file (png or jpg), at least 1024 pixels on its shorter side, handed in with `vedee submit`" },
    fingerprint: item.fingerprint,
    handIn: { via: "submit", ticket: null },
  };
};

/**
 * Work orders for the raster illustrations a satellite or a provider may paint now: those not yet current. Each is what
 * `vedee next` shows (as an `orders` entry handed in with `vedee submit`); it replaces the image-request v1 it was.
 */
export const rasterOrders = ({ workspace, dir, project, channel, artHashes }) => {
  const asked = readImageRequests(dir);
  const present = rasterArt(dir);
  return rasterItems(dir, channel)
    .filter((a) => !(a.name in present && artHashes[a.name] === a.fingerprint))
    .map((item) => rasterOrder({ workspace, dir, project, channel, item, asked }));
};

/** The command that hands a raster picture in, for the order of an item. */
export const submitCommand = (project, item) => `vedee submit ${project} ${item} <file> --provider <name> --model <name>`;

/**
 * Everything the art phase draws, in the order it is drawn and the order the director reviews it: the art brief's
 * illustrations, then each backdrop (named with BACKDROP_PREFIX), then the background tile. `art()` draws this list
 * and `reviewArt` judges it, so the two can never disagree about what was ordered.
 */
export const orderedArt = (dir) => {
  const d = readDirection(dir);
  const wanted = [...read(path.join(dir, "6-art-brief.json")).art];
  if (d)
    for (const b of d.backdrops)
      wanted.push({
        name: `${BACKDROP_PREFIX}${b.name}`,
        viewBox: BACKDROP_VIEWBOX,
        description: fillKind("backdrop", { description: b.description, ...d.palette }),
      });
  if (d) wanted.push({ name: BACKGROUND_TILE, description: fillKind("background-tile", { texture: d.background.texture, ...d.palette }) });
  return wanted;
};

export async function art({ workspace, dir, channel, artHashes = {}, notes = {}, painting = {} }) {
  const d = readDirection(dir);
  const wanted = orderedArt(dir);
  const { style, styleHash, paper } = artStyleOf(dir, channel);
  const artSchema = schemaOf("art");
  const artDir = path.join(dir, "art");
  fs.mkdirSync(artDir, { recursive: true });
  const fingerprint = (a) => artFingerprint(styleHash, a.description);
  const exists = (a) => fs.existsSync(path.join(artDir, `${a.name}.svg`)) || a.name in rasterArt(dir);
  // What the director returned is redrawn even though it exists.
  const isCurrent = (a) => exists(a) && artHashes[a.name] === fingerprint(a) && !(a.name in notes);
  // Subjects marked "raster" go to an image tool when one is available; whatever it cannot do is drawn as vector.
  // A command line tool is run here (push). A satellite paints them outside and hands them in with `vedee submit`
  // (pull): the phase draws everything else, then waits for it, at most waitMinutes from the first request.
  const tool = detectImageTool(workspace);
  const asked = tool?.satellite ? readImageRequests(dir) : {};
  if (tool?.satellite)
    for (const a of wanted.filter((x) => x.medium === "raster" && notes[x.name])) {
      // Like any item, a painting is returned at most twice; after that what stands is accepted.
      if ((asked[a.name]?.returns ?? 0) >= 2) delete notes[a.name];
      else {
        asked[a.name] = { fingerprint: fingerprint(a), askedAt: new Date().toISOString(), note: notes[a.name], returns: (asked[a.name]?.returns ?? 0) + 1 };
        delete artHashes[a.name];
      }
    }
  const usage = artUsage(dir);
  for (const a of wanted) {
    if (usage[a.name]) a.usedIn = [...new Set(usage[a.name])];
    if (notes[a.name]) a.directorNote = `Returned by the director. Fix this: ${notes[a.name]}`;
  }
  // A returned vector drawing is corrected, not drawn from nothing: it goes back to the illustrator with the drawing
  // as it stands and up to two drawings of the same scene to stay a set with. An item not returned is unchanged.
  const siblings = sceneSiblings(dir);
  const svgOf = (name) => (fs.existsSync(path.join(artDir, `${name}.svg`)) ? cleanSvg(fs.readFileSync(path.join(artDir, `${name}.svg`), "utf8")) : null);
  for (const a of wanted) {
    if (!notes[a.name] || a.medium === "raster") continue;
    const current = svgOf(a.name);
    if (!current) continue;
    a.current = current;
    const refs = (siblings.get(a.name) ?? []).filter((n) => !(n in notes) && svgOf(n)).slice(0, MAX_REFERENCES);
    if (refs.length) a.references = refs.map((n) => ({ name: n, svg: svgOf(n) }));
  }

  const oldManifest = fs.existsSync(path.join(artDir, "manifest.json")) ? read(path.join(artDir, "manifest.json")) : {};
  const provenance = { ...(oldManifest.provenance ?? {}) };
  const painted = [];
  const paintProblems = [];
  const waiting = [];
  const rasterTodo = wanted.filter((x) => x.medium === "raster" && !isCurrent(x));
  // A raster picture is painted through the router when the workspace turned it on and a provider can (docs/plan/providers.md,
  // brief P10): an edit of the picture the director returned, or a new picture. What no provider can paint goes on to an
  // image tool, a satellite or a vector drawing, as before.
  const routed = new Set();
  const held = new Set();
  const heldProblems = [];
  const toolConfig = readToolsConfig(workspace);
  if (rasterTodo.length && wantsRouter({ env: {}, config: toolConfig })) {
    const items = new Map(rasterItems(dir, channel).map((i) => [i.name, i]));
    const project = { id: path.basename(dir) };
    for (const a of rasterTodo) {
      const item = items.get(a.name);
      if (!item) continue;
      const book = readImageRequests(dir);
      // The director's note stands across runs: the one given now, or the one kept from an edit that was rejected.
      const kept = book[a.name]?.fingerprint === item.fingerprint ? book[a.name] : null;
      const standing = notes[a.name] ?? kept?.note;
      if (standing && (kept?.rejected ?? 0) >= MAX_REJECTED_EDITS && rasterArt(dir)[a.name]) {
        // Two edits came back unusable: no more are paid for; the item is left open for a person to decide.
        held.add(a.name);
        heldProblems.push(`art ${a.name}: the edit was rejected ${kept.rejected} times; the director's note stands and the item is left for a person (hand in a picture: ${submitCommand(project.id, `art/${a.name}`)}; or start the art over: vedee redo ${project.id} art)`);
        continue;
      }
      if (notes[a.name]) book[a.name] = { fingerprint: item.fingerprint, askedAt: new Date().toISOString(), note: notes[a.name], returns: book[a.name]?.fingerprint === item.fingerprint ? (book[a.name].returns ?? 0) : 0 };
      const order = rasterOrder({ workspace, dir, project, channel, item, asked: book });
      const ctx = {
        work: path.join(dir, "work"),
        prompt: order.instructions.user,
        config: toolConfig,
        workspace,
        load: (image) => {
          const file = rasterArt(dir)[image.item.replace(/^art\//, "")];
          if (!file) throw new Error(`${image.item} has no picture in art/`);
          return { bytes: fs.readFileSync(path.join(dir, "art", file)), mediaType: MEDIA_TYPE[path.extname(file).toLowerCase()] ?? "image/png" };
        },
        target: (format) => `art/${a.name}.${format}`,
        write: (rel, bytes) => fs.writeFileSync(path.join(dir, rel), bytes),
        // The same checks as a picture handed in by a satellite, on the bytes before anything is written to art/.
        check: (bytes, format) => {
          const temp = path.join(dir, "work", `painted-${a.name}.${format}`);
          fs.mkdirSync(path.dirname(temp), { recursive: true });
          fs.writeFileSync(temp, bytes);
          try {
            return checkRasterImage(a.name, temp, { aspect: "square", paper });
          } finally {
            fs.rmSync(temp, { force: true });
          }
        },
        // What a test hands in to keep the network and the machine out of it: report, env, fetch, now.
        ...painting,
      };
      let result;
      try {
        result = await paintRaster(order, ctx);
      } catch (e) {
        paintProblems.push(`${a.name}: ${e.message} (falling back)`);
        continue;
      }
      if (result.fallback) {
        // An edit that nothing could make, with no image tool or satellite to go on to, keeps the picture file as it is (a
        // worse picture, or a vector drawing beside it, would replace what the director had) but is NOT taken for done: the
        // picture is not marked current and the director's note stands, so the item stays open for another try or for a
        // person. A maker never accepts its own work.
        if (order.asset.operation === "edit" && !tool) {
          held.add(a.name);
          heldProblems.push(`art ${a.name}: edit rejected (${result.reason}); the director's note stands`);
          // The picture is not current, and the note and the count of rejected edits are kept (work/image-requests.json), so a
          // later run orders the same edit again, up to MAX_REJECTED_EDITS times, and not a run that forgets the note.
          delete artHashes[a.name];
          const saved = readImageRequests(dir);
          const before = saved[a.name]?.fingerprint === item.fingerprint ? saved[a.name] : null;
          saved[a.name] = { fingerprint: item.fingerprint, askedAt: before?.askedAt ?? new Date().toISOString(), note: standing, returns: before?.returns ?? 1, rejected: (before?.rejected ?? 0) + 1 };
          fs.mkdirSync(path.join(dir, "work"), { recursive: true });
          write(path.join(dir, IMAGE_REQUESTS), saved);
        } else paintProblems.push(`${a.name}: ${result.reason} (falling back)`);
        continue;
      }
      const file = path.join(dir, result.painted.path);
      for (const ext of [".svg", ".png", ".jpg", ".jpeg", ".webp"]) if (`${a.name}${ext}` !== path.basename(file)) fs.rmSync(path.join(artDir, `${a.name}${ext}`), { force: true });
      artHashes[a.name] = fingerprint(a);
      provenance[a.name] = { provider: result.painted.provider, model: result.painted.model, promptHash: crypto.createHash("sha1").update(order.instructions.user).digest("hex").slice(0, 12), references: order.asset.images.map((i) => i.sha256), at: new Date().toISOString() };
      painted.push(a.name);
      routed.add(a.name);
      delete notes[a.name];
      // The note is answered: it is not kept for another run.
      const saved = readImageRequests(dir);
      if (saved[a.name]) {
        delete saved[a.name];
        write(path.join(dir, IMAGE_REQUESTS), saved);
      }
    }
  }
  const toolTodo = rasterTodo.filter((a) => !routed.has(a.name) && !held.has(a.name));
  if (tool?.satellite) {
    const now = Date.now();
    for (const a of toolTodo) {
      if (asked[a.name]?.fingerprint !== fingerprint(a)) asked[a.name] = { fingerprint: fingerprint(a), askedAt: new Date(now).toISOString() };
      if (now - Date.parse(asked[a.name].askedAt) < (tool.waitMinutes ?? 30) * 60000) waiting.push(a.name);
      else paintProblems.push(`${a.name}: ${tool.name} handed in nothing within ${tool.waitMinutes ?? 30} minutes (falling back to a vector drawing)`);
    }
    // Only what is still asked for stays on the list.
    for (const name of Object.keys(asked)) if (!toolTodo.some((a) => a.name === name)) delete asked[name];
    fs.mkdirSync(path.join(dir, "work"), { recursive: true });
    write(path.join(dir, IMAGE_REQUESTS), asked);
  } else if (tool) {
    // One at a time: an image tool is an agent with its own rate limits, and each call takes about a minute.
    for (const a of toolTodo) {
      // The director's note goes to the painter as it goes to a satellite (rasterRequests); Q8, 27/11/2026.
      const prompt = rasterPrompt(a.description, style, paper, notes[a.name]);
      const { file, error } = await generateImage(tool, prompt, path.join(artDir, a.name));
      // The same checks as a picture handed in by a satellite.
      const bad = error ? [error] : checkRasterImage(a.name, file, { aspect: "square", paper });
      if (bad.length) {
        if (file) fs.rmSync(file, { force: true });
        paintProblems.push(`${a.name}: ${bad.join("; ")} (falling back to a vector drawing)`);
      } else {
        fs.rmSync(path.join(artDir, `${a.name}.svg`), { force: true });
        artHashes[a.name] = fingerprint(a);
        provenance[a.name] = { provider: tool.name, model: null, promptHash: crypto.createHash("sha1").update(prompt).digest("hex").slice(0, 12), references: [], at: new Date().toISOString() };
        painted.push(a.name);
        // The note is answered: without this the returned picture also counted as not current and was drawn a
        // second time, as a vector beside the new painting (Q8).
        delete notes[a.name];
      }
    }
  }

  const drawBatch = async (batch) => {
    let todo = batch;
    const { usage, problems } = await makeChecked({
      redo: 1,
      // Another attempt is made while something is still undrawn, with what the last attempt got wrong.
      again: () => todo.length > 0,
      make: (redo) => {
        const lastProblems = redo?.problems ?? [];
        return askOrder({ workspace, dir, channel }, {
          ...callOf("art"),
          system: system(channel),
          schema: artSchema,
          effort: "high",
          user: `${workOrder(dir, "art", { deliverable: "the illustrations listed below, as SVG", purpose: "each is placed in a scene at the size and in the company given by its usedIn" })}
Draw these illustrations as SVG. They belong to one video and are drawn by several illustrators at once, so follow the style brief closely: it is what makes them one set.

Style brief: ${style}
${lawsFor(workspace, channel, "art")}
${JSON.stringify(todo, null, 2)}

For each, return its name and one complete <svg xmlns="http://www.w3.org/2000/svg" viewBox="…"> element, with the
viewBox given in the item's "viewBox" field, or "0 0 400 400" when it has none. The <svg> element is the whole answer:
no XML declaration, comment or anything else before or after it.
- An object is centred and about 300 to 360 units across, with nothing outside the viewBox and no background
  rectangle; the page shows through.
- Build shapes from path, ellipse, circle, rect, line, polygon and g with plain fill and stroke attributes. No
  text, ids (except the data-part tags an item asks for), gradients, filters, clip paths, <use>, <style>, images or links, because the files are inlined
  side by side into one page.
- Aim for a clear silhouette first, then build the drawing in layers, back to front, so nearer shapes cover farther
  ones: (1) the main shape with its outline; (2) the masses that give it structure (rim, handle, lid, contents,
  legs); (3) a lit side and a shaded side as flat shapes in lighter and darker tints of the palette (no gradients);
  (4) a pattern that suits its material (grain, dots, stripes, veins, steam lines); (5) a few small particular
  details (highlight, crumbs, drips, seeds) that make this thing this thing, not a generic one. A picture shown
  about 500 px wide or more should have at least 12 shapes, a smaller one fewer. The style brief decides how
  plain or how worked the result looks; within it, a flat single blob is not enough.
- Where something in the picture would move a little by itself (a hanging lamp, a flag, steam, a leaf), put it in its
  own <g> and give that <g> data-move="bob" (floats up and down), "drift" (slides slowly sideways), "sway" (rocks slowly about a
  pivot: a hanging lamp, a ladle, a leaf) or "pulse" (swells and settles about a pivot); for sway and pulse also give
  data-pivot="x y", the point in the drawing's box it turns about (a hanging thing: where it hangs from). At most
  three parts per drawing, never the main body of the thing, and only when it is natural; most drawings have none.${todo.some((a) => a.current) ? RETURNED_RULE : ""}${lastProblems.length ? `\n\nA previous attempt had these problems; avoid them:\n- ${lastProblems.join("\n- ")}` : ""}`,
        });
      },
      check: (res) => {
        const problems = [];
        for (const a of res.data.art) {
          const want = todo.find((t) => t.name === a.name);
          if (!want) continue;
          // Check "callout-part": every part the labels point at is tagged in the drawing (it is what places the label).
          const tagged = svgPartsOf(a.svg);
          const missing = (want.usedIn ?? []).flatMap((u) => (u.startsWith(CALLOUT_PART_TAG) ? [u.slice(CALLOUT_PART_TAG.length).match(/^"([^"]+)"/)?.[1]] : [])).filter((n) => n && !tagged.has(n));
          const bad = [...checkSvg(a.name, a.svg, want.viewBox ?? "0 0 400 400"), ...missing.map((n) => `art "${a.name}": the part "${n}" is not tagged data-part="${n}" [check callout-part]`), ...(want.usedIn?.includes(MORPH_SILHOUETTE) ? checkSilhouette(a.name, a.svg) : [])];
          if (bad.length) {
            problems.push(...bad);
            fs.mkdirSync(path.join(dir, "work", "rejected-art"), { recursive: true });
            fs.writeFileSync(path.join(dir, "work", "rejected-art", `${a.name}.svg`), a.svg);
          }
          else {
            fs.writeFileSync(path.join(artDir, `${a.name}.svg`), cleanSvg(a.svg) + "\n");
            // An earlier reject of this drawing is no longer the story: the drawing now stands.
            fs.rmSync(path.join(dir, "work", "rejected-art", `${a.name}.svg`), { force: true });
            artHashes[a.name] = fingerprint(want);
            delete notes[a.name];
          }
        }
        todo = todo.filter((a) => !isCurrent(a));
        return problems;
      },
    });
    for (const a of todo) if (!problems.some((p) => p.includes(`"${a.name}"`))) problems.push(`art "${a.name}" was not drawn`);
    return { usage, problems: todo.length ? problems : [] };
  };

  // What a satellite is still painting is not drawn as vector while it is awaited.
  const todo = wanted.filter((a) => !isCurrent(a) && !waiting.includes(a.name) && !held.has(a.name));
  const batches = [];
  for (let i = 0; i < todo.length; i += ART_BATCH) batches.push(todo.slice(i, i + ART_BATCH));
  const results = await Promise.all(batches.map(drawBatch));
  // Remove drawings nothing asks for any more, so an old style cannot linger.
  for (const name of svgArtNames(dir)) if (!wanted.some((a) => a.name === name)) fs.unlinkSync(path.join(artDir, `${name}.svg`));
  for (const [name, file] of Object.entries(rasterArt(dir))) if (!wanted.some((a) => a.name === name)) fs.unlinkSync(path.join(artDir, file));
  // And their fingerprints, which the lock keeps from artHashes (one video kept 13 of them, Q8).
  for (const name of Object.keys(artHashes)) if (!wanted.some((a) => a.name === name)) delete artHashes[name];
  for (const p of paintProblems) console.log(`  note: ${p}`);
  // Who painted each raster illustration that stands: kept beside the fingerprints, for as long as the picture is current.
  const raster = rasterArt(dir);
  for (const name of Object.keys(provenance)) if (!(name in raster) || !wanted.some((a) => a.name === name && artHashes[name] === fingerprint(a))) delete provenance[name];
  write(path.join(artDir, "manifest.json"), {
    style: styleHash,
    art: Object.fromEntries(wanted.map((a) => [a.name, artHashes[a.name] ?? null])),
    ...(Object.keys(provenance).length ? { provenance } : {}),
  });
  return {
    problems: [...results.flatMap((r) => r.problems), ...heldProblems],
    usage: results.reduce((u, r) => addUsage(u, r.usage), { input: 0, output: 0, searches: 0 }),
    waiting,
    summary: `${wanted.length} illustrations (${todo.length} drawn as vector in ${batches.length} parallel batch${batches.length === 1 ? "" : "es"}, ${painted.length} painted by ${tool && !tool.satellite ? tool.name : "no image tool"}${waiting.length ? `, ${waiting.length} awaited from ${tool.name}` : ""})${d ? "" : "; channel default style"}`,
  };
}
