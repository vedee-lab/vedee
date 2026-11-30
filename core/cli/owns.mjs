#!/usr/bin/env node
/* global console, process */
// `npm run owns -- --package <id> [--base origin/main]`: fail when a file changed since the merge base with `base` lies
// outside what the work package lets its builder write (docs/agents.md, section 4): the package's `owns` paths and
// globs, its own handoff, its package file, and the ADR it was given. Exit 0 when all changed files are allowed, 1 when
// one is not (listed), 2 on a usage error or an unreadable package file.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

const unquote = (s) => {
  const t = s.replace(/\s+#.*$/, "").trim();
  return /^(["']).*\1$/.test(t) ? t.slice(1, -1) : t;
};

/**
 * The fields of a package file this check reads (`id`, `adr`, `owns`), from its YAML text. It reads only top-level
 * scalars and a list written either as `key: [a, b]` or as indented `- item` lines; that is all the template uses.
 */
export const readPackage = (text) => {
  const lines = text.split(/\r?\n/);
  const out = { id: null, adr: null, owns: [] };
  for (let i = 0; i < lines.length; i++) {
    const m = /^([A-Za-z_]+):\s*(.*)$/.exec(lines[i]);
    if (!m) continue;
    const [, key, rest] = m;
    if (key === "id" || key === "adr") {
      const v = unquote(rest);
      out[key] = v === "" || v === "null" || v === "~" ? null : v;
    } else if (key === "owns") {
      const flow = rest.replace(/\s+#.*$/, "").trim();
      if (flow.startsWith("[")) {
        if (!flow.endsWith("]")) throw new Error("owns: a list in brackets must close on the same line");
        out.owns = flow.slice(1, -1).split(",").map(unquote).filter(Boolean);
      } else {
        for (let j = i + 1; j < lines.length && !/^\S/.test(lines[j]); j++) {
          const item = /^\s+-\s+(.*)$/.exec(lines[j]);
          if (item) out.owns.push(unquote(item[1]));
        }
      }
    }
  }
  return out;
};

const escape = (s) => s.replace(/[.+^${}()|[\]\\?]/g, "\\$&");

/** A RegExp for a path glob: `**` spans folders, `*` stays within one; a path ending in `/` owns everything under it. */
export const globToRegExp = (glob) => {
  const g = glob.endsWith("/") ? `${glob}**` : glob;
  const body = g
    .split("**")
    .map((part) => part.split("*").map(escape).join("[^/]*"))
    .join(".*");
  return new RegExp(`^${body.replace(/\.\*\//g, "(?:.*/)?")}$`);
};

/** The changed paths a package does not let its builder write. */
export const outsideOwns = (pkg, changed) => {
  const allowed = [
    ...pkg.owns,
    `build/handoff/${pkg.id}.md`,
    `build/packages/${pkg.id}.yaml`,
    ...(pkg.adr ? [`docs/adr/${pkg.adr}-*.md`] : []),
  ].map(globToRegExp);
  return changed.filter((p) => !allowed.some((re) => re.test(p)));
};

const git = (args) => {
  const r = spawnSync("git", args, { cwd: ROOT, encoding: "utf8" });
  if (r.status !== 0) throw new Error(`git ${args.join(" ")}: ${r.stderr.trim()}`);
  return r.stdout.split("\n").map((s) => s.trim()).filter(Boolean);
};

/** Paths changed since the merge base with `base`: committed, staged, unstaged and untracked. */
const changedSince = (base) => {
  const [mergeBase] = git(["merge-base", base, "HEAD"]);
  return [...new Set([...git(["diff", "--name-only", mergeBase]), ...git(["ls-files", "--others", "--exclude-standard"])])].sort();
};

const main = (argv) => {
  const arg = (name) => {
    const i = argv.indexOf(name);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const id = arg("--package");
  const base = arg("--base") ?? "origin/main";
  if (!id) {
    console.error("usage: npm run owns -- --package <id> [--base origin/main]");
    return 2;
  }
  const file = path.join(ROOT, "build", "packages", `${id}.yaml`);
  let pkg;
  try {
    pkg = readPackage(fs.readFileSync(file, "utf8"));
  } catch (e) {
    console.error(`owns: cannot read ${path.relative(ROOT, file)}: ${e.message}`);
    return 2;
  }
  if (pkg.id !== id) {
    console.error(`owns: ${path.relative(ROOT, file)} has id "${pkg.id}", expected "${id}"`);
    return 2;
  }
  const outside = outsideOwns(pkg, changedSince(base));
  if (outside.length) {
    console.error(`owns: ${outside.length} file(s) changed outside the owns of ${id}:`);
    for (const p of outside) console.error(`  ${p}`);
    return 1;
  }
  console.log(`owns: every changed file is within the owns of ${id}`);
  return 0;
};

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
