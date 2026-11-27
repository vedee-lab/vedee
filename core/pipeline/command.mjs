// How Vedee starts another program (the Claude CLI, an image tool) by name.
//
// On Windows, Node starts a program without a shell only when it is an .exe: an npm-installed CLI is a .cmd shim
// (`claude.cmd`), which spawn("claude") does not find. Running it through cmd.exe would mangle the arguments Vedee
// passes (multi-line prompts, JSON schemas), so instead the shim is read for the program it launches, and that
// program is started directly.
/* global process */
import fs from "node:fs";
import path from "node:path";

/** Find `name` on PATH the way cmd.exe does (Windows only). */
const onPath = (name, env) => {
  // PATHEXT is upper case; files are usually named in lower case (the same file on Windows, not elsewhere).
  const exts = path.extname(name) ? [""] : (env.PATHEXT ?? ".COM;.EXE;.BAT;.CMD").split(";").filter(Boolean).map((e) => e.toLowerCase());
  for (const dir of (env.PATH ?? env.Path ?? "").split(path.delimiter).filter(Boolean)) {
    for (const ext of exts) {
      const file = path.join(dir.replace(/^"|"$/g, ""), name + ext);
      if (fs.existsSync(file) && fs.statSync(file).isFile()) return file;
    }
  }
  return null;
};

/** The program an npm .cmd shim launches: `"%dp0%\…\cli.exe"` or `"%dp0%\…\cli.js"` (run with node). */
const shimTarget = (shim) => {
  const text = fs.readFileSync(shim, "utf8");
  const m = text.match(/"%~?dp0%?\\?([^"%]+\.(exe|com|js|cjs|mjs))"\s+%\*/i);
  if (!m) return null;
  // The shim writes the path with backslashes; split it so it joins on any platform (the tests run on Linux too).
  const target = path.join(path.dirname(shim), ...m[1].split(/[\\/]/));
  if (!fs.existsSync(target)) return null;
  return /\.(exe|com)$/i.test(target) ? { cmd: target, prefix: [] } : { cmd: process.execPath, prefix: [target] };
};

/**
 * The command and leading arguments that start `name` without a shell.
 * Unchanged except on Windows, where a .cmd/.bat shim is resolved to the program it launches.
 * @returns {{ cmd: string, prefix: string[] }}
 */
export const resolveCommand = (name, { platform = process.platform, env = process.env } = {}) => {
  if (platform !== "win32" || (path.isAbsolute(name) && /\.(exe|com)$/i.test(name))) return { cmd: name, prefix: [] };
  const file = path.isAbsolute(name) ? name : onPath(name, env);
  if (!file) return { cmd: name, prefix: [] };
  if (/\.(cmd|bat)$/i.test(file)) return shimTarget(file) ?? { cmd: name, prefix: [] };
  return { cmd: file, prefix: [] };
};

/** [command, args] for spawn/spawnSync. */
export const commandLine = (name, args) => {
  const { cmd, prefix } = resolveCommand(name);
  return [cmd, [...prefix, ...args]];
};
