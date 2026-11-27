// core/pipeline/bytes.mjs: a text file has the same fingerprint with LF or CRLF line endings; other files are read
// as they are; and every Python step writes its text files with LF.
/* global Buffer */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { fingerprintBytes } from "../pipeline/bytes.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-bytes-"));
const put = (name, data) => {
  const file = path.join(dir, name);
  fs.writeFileSync(file, data);
  return file;
};

test("a text file reads the same with LF and CRLF, and an LF file reads as it is on disk", () => {
  const lf = put("lf.json", '{\n "a": "phở"\n}\n');
  const crlf = put("crlf.json", '{\r\n "a": "phở"\r\n}\r\n');
  assert.deepEqual(fingerprintBytes(crlf), fingerprintBytes(lf));
  assert.deepEqual(fingerprintBytes(lf), fs.readFileSync(lf));
});

test("a file that is not text is read as it is, CR bytes included", () => {
  const bin = put("a.wav", Buffer.from([0x52, 0x0d, 0x0a, 0x00, 0x0d, 0x0a]));
  assert.deepEqual(fingerprintBytes(bin), fs.readFileSync(bin));
});

test("every Python step writes text files with newline=\"\\n\"", () => {
  const steps = path.join(ROOT, "core", "pipeline");
  for (const f of fs.readdirSync(steps).filter((f) => f.endsWith(".py"))) {
    const src = fs.readFileSync(path.join(steps, f), "utf8");
    for (const line of src.split("\n").filter((l) => /\.write_text\(|open\([^)]*["'][wa]/.test(l) && !/["'][wa]b["']/.test(l)))
      assert.match(line, /newline=["']\\n["']/, `${f}: ${line.trim()}`);
  }
});
