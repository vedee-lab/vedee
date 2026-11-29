// The part of a channel's code one video actually draws with (the "channel code" input of the render phase).
//
// A channel's index.ts registers scenes and art by name: `scenes: { tableau: Tableau }`. A video draws only the
// scenes whose type its storyboard uses and the art it names, so adding a scene to the channel, or editing one this
// video does not use, must not make every finished video of the channel out of date. The fingerprint therefore covers
//   - the shared part: index.ts without its scene and art entries (theme, font, sound kit, scene sound maps...)
//     and the files that part imports;
//   - each scene and art entry the project uses: its entry text and every file it imports, transitively.
// "Uses" is read from the strings of 6-storyboard.json and 5-direction.json (a name that merely appears counts, which
// only ever errs towards "out of date"), and from the names a used entry's own code mentions.
// Whatever the analysis does not understand (a spread, a computed key, `scenes` held in a variable) falls back to
// the whole of index.ts and every file it reaches, i.e. to treating everything as used.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { builtinModules, createRequire } from "node:module";
import { shaFile, shaOf } from "./context.mjs";

const ts = createRequire(import.meta.url)("typescript");

const CODE = [".ts", ".tsx"];
class Opaque extends Error {}

/** A bare specifier that names a package or a Node built-in; anything else not starting with "." is an alias we cannot follow. */
const isPackage = (from, spec) => {
  if (spec.startsWith("node:") || builtinModules.includes(spec.split("/")[0]))
    return true;
  const name = spec.startsWith("@")
    ? spec.split("/").slice(0, 2).join("/")
    : spec.split("/")[0];
  if (name === "@vedee/core") return true;
  for (let d = path.dirname(from); ; d = path.dirname(d)) {
    if (fs.existsSync(path.join(d, "node_modules", name))) return true;
    if (path.dirname(d) === d) break;
  }
  return fs.existsSync(
    path.join(
      path.dirname(fileURLToPath(import.meta.url)),
      "..",
      "..",
      "node_modules",
      name,
    ),
  );
};

const resolveImport = (from, spec, strict = true) => {
  if (!spec.startsWith(".")) {
    if (strict && !isPackage(from, spec))
      throw new Opaque(`${spec} in ${from}`);
    return null; // a package
  }
  const base = path.resolve(path.dirname(from), spec);
  for (const c of [
    base,
    ...CODE.map((e) => base + e),
    ...CODE.map((e) => path.join(base, "index" + e)),
  ])
    if (fs.existsSync(c) && fs.statSync(c).isFile()) return c;
  return `missing:${path.relative(path.dirname(from), base)}`;
};

const parse = (file) =>
  ts.createSourceFile(
    file,
    fs.readFileSync(file, "utf8"),
    ts.ScriptTarget.Latest,
    true,
    file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
/** import() and require() calls: where they lead is not in the text, so the code that makes them cannot be followed. */
const hasDynamicLoad = (sf) => {
  let found = false;
  const walk = (n) => {
    // `require` by any use, not only a call: `const r = require` loads just as dynamically.
    if (
      (ts.isCallExpression(n) &&
        n.expression.kind === ts.SyntaxKind.ImportKeyword) ||
      (ts.isIdentifier(n) && n.text === "require")
    )
      found = true;
    if (!found) ts.forEachChild(n, walk);
  };
  walk(sf);
  return found;
};
const specsOf = (sf) =>
  sf.statements
    .filter(
      (s) =>
        (ts.isImportDeclaration(s) || ts.isExportDeclaration(s)) &&
        s.moduleSpecifier,
    )
    .map((s) => s.moduleSpecifier.text);

/** Files reachable from `roots` through relative imports: [relative path, fingerprint], sorted. */
const closure = (root, roots, strict = true) => {
  const seen = new Map();
  const todo = [...roots];
  while (todo.length) {
    const f = todo.pop();
    if (!f || seen.has(f)) continue;
    if (f.startsWith("missing:")) {
      seen.set(f, f);
      continue;
    }
    seen.set(f, shaFile(f));
    if (CODE.some((e) => f.endsWith(e))) {
      const sf = parse(f);
      if (strict && hasDynamicLoad(sf))
        throw new Opaque(`import() or require() in ${f}`);
      for (const s of specsOf(sf)) todo.push(resolveImport(f, s, strict));
    }
  }
  return [...seen]
    .map(([f, h]) => [
      f.startsWith("missing:")
        ? f
        : path.relative(root, f).split(path.sep).join("/"),
      h,
    ])
    .sort((a, b) => (a[0] < b[0] ? -1 : 1));
};

const keyOf = (name) =>
  ts.isIdentifier(name) || ts.isStringLiteral(name) ? name.text : null;

/** Every string anywhere in the JSON files: the names a project may use. */
export const stringsIn = (...files) => {
  const out = new Set();
  const walk = (v) => {
    if (typeof v === "string") out.add(v);
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object")
      for (const [k, x] of Object.entries(v)) {
        out.add(k);
        walk(x);
      }
  };
  for (const f of files)
    if (fs.existsSync(f)) walk(JSON.parse(fs.readFileSync(f, "utf8")));
  return out;
};

// The old reading (every code file of index.ts's folder, art/ and scenes/) plus what index.ts reaches, aliases and
// dynamic loads left unfollowed.
const everything = (dir, index) =>
  shaOf([
    "whole",
    ["", "art", "scenes"].map((d) =>
      fs.existsSync(path.join(dir, d))
        ? fs
            .readdirSync(path.join(dir, d))
            .filter((f) => CODE.some((e) => f.endsWith(e)))
            .sort()
            .map((f) => [d, f, shaFile(path.join(dir, d, f))])
        : [],
    ),
    closure(dir, [index], false),
  ]);

/** Fingerprint of the channel code a project draws with; `used` is the set of names its storyboard and direction mention. */
export const channelCodeFingerprint = (dir, used) => {
  try {
    return byUse(dir, used);
  } catch (e) {
    if (!(e instanceof Opaque)) throw e;
    const index = ["index.ts", "index.tsx"]
      .map((n) => path.join(dir, n))
      .find((f) => fs.existsSync(f));
    return everything(dir, index);
  }
};

const byUse = (dir, used) => {
  const index = ["index.ts", "index.tsx"]
    .map((n) => path.join(dir, n))
    .find((f) => fs.existsSync(f));
  if (!index) return "missing";
  const sf = parse(index);
  if (hasDynamicLoad(sf)) throw new Opaque(`import() or require() in ${index}`);
  const source = sf.text;

  // The scene and art tables: object literals held by a `scenes` / `art` property.
  const tables = [];
  let opaque = false;
  const find = (n) => {
    if (ts.isPropertyAssignment(n) || ts.isShorthandPropertyAssignment(n)) {
      const k = keyOf(n.name);
      if (k === "scenes" || k === "art") {
        if (
          ts.isPropertyAssignment(n) &&
          ts.isObjectLiteralExpression(n.initializer)
        )
          tables.push({ kind: k, node: n.initializer });
        else opaque = true;
      }
    }
    ts.forEachChild(n, find);
  };
  find(sf);
  const entries = [];
  for (const t of tables) {
    for (const p of t.node.properties) {
      const key =
        ts.isPropertyAssignment(p) ||
        ts.isShorthandPropertyAssignment(p) ||
        ts.isMethodDeclaration(p)
          ? keyOf(p.name)
          : null;
      if (key === null) opaque = true;
      else
        entries.push({
          kind: t.kind,
          key,
          start: p.getStart(sf),
          end: p.end,
          text: source.slice(p.getStart(sf), p.end),
        });
    }
  }
  if (opaque) return everything(dir, index);

  // Which imports serve only entries (every use of their names lies inside one)?
  const imports = sf.statements.filter(ts.isImportDeclaration).map((s) => {
    const c = s.importClause;
    const names = [];
    if (c?.name) names.push(c.name.text);
    if (c?.namedBindings) {
      if (ts.isNamespaceImport(c.namedBindings))
        names.push(c.namedBindings.name.text);
      else for (const e of c.namedBindings.elements) names.push(e.name.text);
    }
    return {
      start: s.getStart(sf),
      end: s.end,
      file: resolveImport(index, s.moduleSpecifier.text),
      names,
      text: source.slice(s.getStart(sf), s.end),
    };
  });
  const inside = (pos, r) => pos >= r.start && pos < r.end;
  const uses = new Map(); // identifier text -> positions outside import declarations
  const scan = (n) => {
    if (ts.isImportDeclaration(n)) return;
    if (ts.isIdentifier(n))
      uses.set(n.text, [...(uses.get(n.text) ?? []), n.getStart(sf)]);
    ts.forEachChild(n, scan);
  };
  scan(sf);
  for (const im of imports) {
    im.entry =
      im.names.length > 0 &&
      im.names.every((nm) =>
        (uses.get(nm) ?? []).every((pos) =>
          entries.some((e) => inside(pos, e)),
        ),
      );
    for (const e of entries)
      e.files = [
        ...(e.files ?? []),
        ...(im.names.some((nm) =>
          (uses.get(nm) ?? []).some((pos) => inside(pos, e)),
        )
          ? [im.file]
          : []),
      ];
  }

  // The shared part: index.ts with entries and entry-only imports cut out, and what the rest of it imports.
  const cut = [
    ...entries.map((e) => ({
      start: e.start,
      end: e.end + (/^\s*,/.exec(source.slice(e.end))?.[0].length ?? 0),
    })),
    ...imports.filter((i) => i.entry),
  ].sort((a, b) => b.start - a.start);
  let residue = source;
  for (const c of cut)
    residue = residue.slice(0, c.start) + residue.slice(c.end);
  const exportsFrom = sf.statements
    .filter((s) => ts.isExportDeclaration(s) && s.moduleSpecifier)
    .map((s) => resolveImport(index, s.moduleSpecifier.text));
  const shared = shaOf([
    residue.replace(/\s+/g, " "),
    closure(dir, [
      ...imports.filter((i) => !i.entry).map((i) => i.file),
      ...exportsFrom,
    ]),
  ]);

  // The entries in use: named by the project, or by the code of one already in use.
  const names = new Set(used);
  const chosen = new Set();
  const textOf = (e) =>
    e.text +
    closure(dir, e.files)
      .map(([f]) =>
        f.startsWith("missing:")
          ? ""
          : fs.readFileSync(path.join(dir, f), "utf8"),
      )
      .join("\n");
  for (let grew = true; grew; ) {
    grew = false;
    for (const e of entries) {
      if (chosen.has(e) || !names.has(e.key)) continue;
      chosen.add(e);
      grew = true;
      const code = textOf(e);
      for (const o of entries)
        if (
          !names.has(o.key) &&
          [`"${o.key}"`, `'${o.key}'`, `\`${o.key}\``].some((q) =>
            code.includes(q),
          )
        )
          names.add(o.key);
    }
  }
  return shaOf([
    shared,
    [...chosen]
      .map((e) => [
        e.kind,
        e.key,
        shaOf([e.text.replace(/\s+/g, " "), closure(dir, e.files)]),
      ])
      .sort((a, b) => (a.join() < b.join() ? -1 : 1)),
  ]);
};
