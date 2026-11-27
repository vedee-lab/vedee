// The bytes Vedee fingerprints a file by (project.lock.json, core/renderer.stamp.json).
//
// A text file is read with its line endings turned into LF, so the same file gives the same fingerprint whether a
// checkout wrote it with LF or CRLF (git on Windows with core.autocrlf=true). A file that already has LF gives the
// bytes it has on disk, so fingerprints recorded before this rule stay valid. Anything else (pictures, audio, video,
// fonts) is read as it is.
/* global Buffer */
import fs from "node:fs";
import path from "node:path";

const TEXT = new Set([".json", ".ts", ".tsx", ".js", ".mjs", ".cjs", ".md", ".txt", ".svg", ".css", ".html", ".py", ".srt", ".yml", ".yaml"]);

export const isText = (file) => TEXT.has(path.extname(file).toLowerCase());

/** A file's content as Vedee fingerprints it. */
export const fingerprintBytes = (file) => {
  const bytes = fs.readFileSync(file);
  if (!isText(file) || !bytes.includes(13)) return bytes;
  return Buffer.from(bytes.toString("latin1").replace(/\r\n/g, "\n"), "latin1");
};
