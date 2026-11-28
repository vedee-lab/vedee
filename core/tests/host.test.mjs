// Provider `host`: tickets, replay by fingerprint, stale answers, the project lock, and the fake host.
/* global process, setTimeout, URL */
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { ask } from "../pipeline/llm.mjs";
import { fakeHostAnswer } from "./fake-host.mjs";
import { AnswerRejected, HostWaiting, ProjectBusy, askFingerprint, askHost, clearStaleTickets, hostAsk, hostScope, lockProject, pendingTickets, writeAnswer } from "../pipeline/host/host.mjs";

const FIXTURES = path.join(path.dirname(fileURLToPath(import.meta.url)), "host-fixtures");
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "vedee-host-"));
const outlineSchema = { type: "object", required: ["points"], properties: { points: { type: "array", items: { type: "string" } } } };
const draftSchema = { type: "object", required: ["title", "lines"], properties: { title: { type: "string" }, lines: { type: "number" } } };

// A two-step "phase": the second ask is built from the first answer, like a real phase.
const phase = async (topic) => {
  const outline = await ask({ call: "outline", system: "s", user: `outline of ${topic}`, schema: outlineSchema });
  return ask({ call: "draft", system: "s", user: `draft from ${JSON.stringify(outline.data)}`, schema: draftSchema });
};
const withHost = (work, fn) => hostScope(work, fn);
process.env.VEDEE_LLM = "host";

test("a chain of asks goes through the fake host and replays to the same result", async () => {
  const work = tmp();
  const results = [];
  let waits = 0;
  await withHost(work, async () => {
    for (let guard = 0; guard < 5 && !results.length; guard++) {
      try {
        results.push((await phase("phở")).data);
      } catch (e) {
        if (!(e instanceof HostWaiting)) throw e;
        waits++;
        assert.equal(pendingTickets(work).length, 1, "one ticket waits at a time in a chain");
        fakeHostAnswer(work, FIXTURES);
      }
    }
    assert.equal(waits, 2);
    assert.deepEqual(results[0], { title: "Bản nháp", lines: 2 });
    // Replay: everything is answered already, so no ticket and the same result.
    assert.deepEqual((await phase("phở")).data, results[0]);
    assert.equal(pendingTickets(work).length, 0);
  });
});

test("an answer to an old prompt makes a new ticket, not an error", () => {
  const work = tmp();
  const req = { call: "outline", system: "s", user: "v1", schema: outlineSchema };
  assert.throws(() => hostAsk(req, work), HostWaiting);
  fakeHostAnswer(work, FIXTURES);
  assert.deepEqual(hostAsk(req, work).data, { points: ["một", "hai"] });

  const changed = { ...req, user: "v2" };
  assert.throws(() => hostAsk(changed, work), (e) => e instanceof HostWaiting && e.ticket.user === "v2");
  assert.equal(pendingTickets(work).length, 1);
  // The old answer still serves the old prompt.
  assert.deepEqual(hostAsk(req, work).data, { points: ["một", "hai"] });
});

test("the fingerprint covers system, user, schema, search, effort and the content of images", () => {
  const dir = tmp();
  const a = path.join(dir, "a.png");
  const b = path.join(dir, "b.png");
  fs.writeFileSync(a, "same");
  fs.writeFileSync(b, "same");
  const base = { system: "s", user: "u", schema: outlineSchema };
  const fp = askFingerprint(base);
  for (const change of [{ system: "t" }, { user: "v" }, { schema: draftSchema }, { search: 3 }, { effort: "high" }, { images: [a] }]) {
    assert.notEqual(askFingerprint({ ...base, ...change }), fp, JSON.stringify(change));
  }
  assert.equal(askFingerprint({ ...base, images: [a] }), askFingerprint({ ...base, images: [b] }));
  fs.writeFileSync(b, "other");
  assert.notEqual(askFingerprint({ ...base, images: [a] }), askFingerprint({ ...base, images: [b] }));
});

test("an answer that breaks the ticket's schema is refused and writes nothing", () => {
  const work = tmp();
  assert.throws(() => hostAsk({ call: "outline", system: "s", user: "u", schema: outlineSchema }, work), HostWaiting);
  const [t] = pendingTickets(work);
  assert.throws(() => writeAnswer(work, t.id, { data: { points: 3 }, provider: "p", model: "m" }), AnswerRejected);
  assert.throws(() => writeAnswer(work, t.id, { text: "prose", provider: "p", model: "m" }), AnswerRejected);
  assert.throws(() => writeAnswer(work, "nope", { data: {}, provider: "p", model: "m" }), AnswerRejected);
  assert.equal(fs.existsSync(path.join(work, "answers")), false);
  assert.equal(pendingTickets(work).length, 1);
});

test("tickets and answers carry version 1; a missing version reads as 1, another is refused", () => {
  const work = tmp();
  assert.throws(() => hostAsk({ call: "outline", system: "s", user: "u", schema: outlineSchema }, work), HostWaiting);
  const [t] = pendingTickets(work);
  assert.equal(t.version, 1);
  assert.throws(() => writeAnswer(work, t.id, { data: { points: [] }, provider: "p", model: "m", version: 2 }), (e) => e instanceof AnswerRejected && /version 2/.test(e.message));
  assert.equal(fs.existsSync(path.join(work, "answers")), false);
  writeAnswer(work, t.id, { data: { points: ["a"] }, provider: "p", model: "m" }); // no version: taken as 1
  const file = path.join(work, "answers", `${t.id}.json`);
  const a = JSON.parse(fs.readFileSync(file, "utf8"));
  assert.equal(a.version, 1);
  assert.equal(hostAsk({ call: "outline", system: "s", user: "u", schema: outlineSchema }, work).data.points[0], "a");
  delete a.version; // an answer file from before versions
  fs.writeFileSync(file, JSON.stringify(a));
  assert.ok(hostAsk({ call: "outline", system: "s", user: "u", schema: outlineSchema }, work).data);
  fs.writeFileSync(file, JSON.stringify({ ...a, version: 2 }));
  assert.throws(() => hostAsk({ call: "outline", system: "s", user: "u", schema: outlineSchema }, work), AnswerRejected);
});

test("a free-text ticket takes text, and the answer's provider is recorded as declared", () => {
  const work = tmp();
  assert.throws(() => hostAsk({ call: "research.notes", system: "s", user: "u", search: 5 }, work), HostWaiting);
  const [t] = pendingTickets(work);
  assert.match(t.expects, /urls/, "the ticket says what a search reply looks like");
  assert.throws(() => writeAnswer(work, t.id, { text: "notes", provider: "p", model: "m" }), (e) => e instanceof AnswerRejected && /text, urls/.test(e.message));
  writeAnswer(work, t.id, { text: "notes", urls: ["https://example.com"], provider: "claude-code", model: "m1" });
  const r = hostAsk({ call: "research.notes", system: "s", user: "u", search: 5 }, work);
  assert.deepEqual([r.text, r.urls, r.data], ["notes", ["https://example.com"], null]);
  const saved = JSON.parse(fs.readFileSync(path.join(work, "answers", `${t.id}.json`), "utf8"));
  assert.deepEqual([saved.provider, saved.model, saved.declared], ["claude-code", "m1", true]);
});

test("the project lock stops a second run, and a dead process's lock is taken over", () => {
  const work = tmp();
  const release = lockProject(work, "vedee run a");
  assert.throws(() => lockProject(work, "vedee run b"), (e) => e instanceof ProjectBusy && /vedee run a/.test(e.message));
  release();
  assert.equal(fs.existsSync(path.join(work, ".running")), false);
  lockProject(work, "vedee run c")();

  // A holder that has exited: a short-lived child's pid is dead by the time we look.
  const child = spawnSync(process.execPath, ["-e", ""]);
  fs.writeFileSync(path.join(work, ".running"), JSON.stringify({ pid: child.pid ?? 2 ** 22, host: os.hostname(), command: "old", since: "x" }));
  const r2 = lockProject(work, "vedee run d");
  assert.equal(JSON.parse(fs.readFileSync(path.join(work, ".running"), "utf8")).command, "vedee run d");
  r2();

  // A lock from another machine is never taken over.
  fs.writeFileSync(path.join(work, ".running"), JSON.stringify({ pid: 1, host: "elsewhere", command: "remote", since: "x" }));
  assert.throws(() => lockProject(work, "vedee run e"), ProjectBusy);
});

test("without a scope or VEDEE_HOST_DIR the host backend says what it needs; two scopes do not share a folder", async () => {
  const saved = process.env.VEDEE_HOST_DIR;
  delete process.env.VEDEE_HOST_DIR;
  try {
    await assert.rejects(ask({ call: "x", system: "s", user: "u" }), /hostScope|VEDEE_HOST_DIR/);
    const a = tmp();
    const b = tmp();
    const wait = (work, user) => hostScope(work, async () => (await new Promise((r) => setTimeout(r, 5)), ask({ call: "x", system: "s", user })).catch((e) => e));
    const [ea, eb] = await Promise.all([wait(a, "A"), wait(b, "B")]);
    assert.ok(ea instanceof HostWaiting && eb instanceof HostWaiting);
    assert.deepEqual([pendingTickets(a).map((t) => t.user), pendingTickets(b).map((t) => t.user)], [["A"], ["B"]]);
  } finally {
    if (saved !== undefined) process.env.VEDEE_HOST_DIR = saved;
  }
  assert.throws(() => askHost({ call: "x", system: "s", user: "u" }), /work folder/);
});

test("a ticket id must be a call name and 12 hex digits: nothing climbs out of work/", () => {
  const work = tmp();
  for (const id of ["../x", "..\\x", "a/b-0123456789ab", "x", "x-0123456789AB", "x-0123456789abc"]) {
    assert.throws(() => writeAnswer(work, id, { text: "t", provider: "p", model: "m" }), AnswerRejected, id);
  }
  assert.equal(fs.readdirSync(work).length, 0);
});

test("clearStaleTickets removes waiting tickets and keeps answered ones", () => {
  const work = tmp();
  const old = { call: "outline", system: "s", user: "old", schema: outlineSchema };
  assert.throws(() => hostAsk(old, work), HostWaiting);
  fakeHostAnswer(work, FIXTURES);
  assert.throws(() => hostAsk({ ...old, user: "new" }, work), HostWaiting);
  assert.throws(() => hostAsk({ ...old, user: "newer" }, work), HostWaiting);
  assert.equal(pendingTickets(work).length, 2);
  assert.equal(clearStaleTickets(work).length, 2);
  assert.equal(pendingTickets(work).length, 0);
  assert.deepEqual(hostAsk(old, work).data, { points: ["một", "hai"] });
});

test("empty text, and a schema answer without data, do not count as answers", () => {
  const work = tmp();
  assert.throws(() => hostAsk({ call: "notes", system: "s", user: "u" }, work), HostWaiting);
  const [t] = pendingTickets(work);
  assert.throws(() => writeAnswer(work, t.id, { text: "  ", provider: "p", model: "m" }), AnswerRejected);

  const req = { call: "outline", system: "s", user: "u", schema: outlineSchema };
  assert.throws(() => hostAsk(req, work), HostWaiting);
  const [t2] = pendingTickets(work).filter((x) => x.call === "outline");
  const file = path.join(work, "answers", `${t2.id}.json`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ id: t2.id, fingerprint: t2.fingerprint, data: null }));
  assert.throws(() => hostAsk(req, work), HostWaiting);
  assert.equal(pendingTickets(work).some((x) => x.id === t2.id), true);
});

test("an ask that needs a missing image says so", () => {
  assert.throws(() => askFingerprint({ system: "s", user: "u", images: ["/no/such/picture.png"] }), /image .* missing: \/no\/such\/picture\.png/);
});

// Several real processes try to take one project at the same moment.
const race = (work, n) => {
  const script = `
    import { lockProject } from ${JSON.stringify(new URL("../pipeline/host/host.mjs", import.meta.url).href)};
    try { const r = lockProject(process.argv[1], "child"); console.log("won"); await new Promise((r) => setTimeout(r, 1500)); r(); }
    catch (e) { console.log(e.constructor.name); }`;
  return Promise.all(
    Array.from({ length: n }, () =>
      new Promise((resolve) => {
        const c = spawn(process.execPath, ["--input-type=module", "-e", script, work]);
        let out = "";
        c.stdout.on("data", (d) => (out += d));
        c.on("close", () => resolve(out.trim()));
      }),
    ),
  );
};

test("of several processes starting together, exactly one gets the project", async () => {
  const work = tmp();
  const results = await race(work, 6);
  assert.equal(results.filter((r) => r === "won").length, 1, results.join());
  assert.equal(results.filter((r) => r === "ProjectBusy").length, 5, results.join());
});

test("of several processes finding a dead lock together, exactly one takes it over", async () => {
  const work = tmp();
  const child = spawnSync(process.execPath, ["-e", ""]);
  fs.writeFileSync(path.join(work, ".running"), JSON.stringify({ pid: child.pid, host: os.hostname(), command: "old", since: "x" }));
  const results = await race(work, 6);
  assert.equal(results.filter((r) => r === "won").length, 1, results.join());
});

test("a child process of the lock's holder runs under the lock; a stranger is still refused", async () => {
  const work = tmp();
  const release = lockProject(work, "vedee render a");
  const script = `
    import { lockProject } from ${JSON.stringify(new URL("../pipeline/host/host.mjs", import.meta.url).href)};
    try { lockProject(process.argv[1], "vedee layout")(); console.log("ok"); } catch (e) { console.log(e.constructor.name); }`;
  const run = (env) =>
    new Promise((resolve) => {
      const c = spawn(process.execPath, ["--input-type=module", "-e", script, work], { env });
      let out = "";
      c.stdout.on("data", (d) => (out += d));
      c.on("close", () => resolve(out.trim()));
    });
  assert.equal(await run(process.env), "ok", "inherits VEDEE_LOCK_TOKEN");
  assert.equal(fs.existsSync(path.join(work, ".running")), true, "the child's release leaves the parent's lock");
  const stranger = { ...process.env };
  delete stranger.VEDEE_LOCK_TOKEN;
  assert.equal(await run(stranger), "ProjectBusy");
  assert.equal(await run({ ...process.env, VEDEE_LOCK_TOKEN: "0000000000000000" }), "ProjectBusy", "a token that is not the lock's");
  release();
  assert.equal(process.env.VEDEE_LOCK_TOKEN, undefined);
  assert.equal(fs.existsSync(path.join(work, ".running")), false);
  // A token left over from a finished lock vouches for nothing.
  assert.equal(await run({ ...process.env, VEDEE_LOCK_TOKEN: "stale" }), "ok", "no lock held: the child takes it itself");
});

test("agent, role, phase and item reach the ticket and never change its id (I2)", () => {
  const work = tmp();
  const req = { call: "angle", system: "s", user: "u", schema: outlineSchema };
  const idOf = (extra) => {
    try {
      hostAsk({ ...req, ...extra }, work);
    } catch (e) {
      if (!(e instanceof HostWaiting)) throw e;
      return e.ticket;
    }
  };
  const bare = idOf({});
  const tagged = idOf({ agent: "strategist", role: "maker", phase: "angle", item: "angle" });
  assert.equal(tagged.id, bare.id);
  assert.equal(tagged.fingerprint, bare.fingerprint);
  assert.deepEqual([tagged.agent, tagged.role, tagged.phase, tagged.item], ["strategist", "maker", "angle", "angle"]);
  assert.equal("agent" in bare, false);
});
