// The plan of a tableau scene (core/renderer/actors/plan.mjs, G2): pure, repeatable, and every actor stays inside the
// safe area once a step has settled, for 1 to 40 actors in every layout that holds them.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath, URL } from "node:url";
import { describe, test } from "node:test";
import { boxesAt, edges, ghostsAt, labelsAt, LAYOUT_MAX, layoutSlots, MOVES, planTableau, SAFE, settledFrames, soundEvents, stepSounds } from "../renderer/actors/plan.mjs";

const inside = (b, a, tol = 0.01) => b.left >= a.left - tol && b.top >= a.top - tol && b.right <= a.right + tol && b.bottom <= a.bottom + tol;

describe("tableau plan", () => {
  test("the safe area is the frame's", () => {
    const src = readFileSync(fileURLToPath(new URL("../renderer/frame.ts", import.meta.url)), "utf8");
    const m = src.match(/SAFE_AREA = \{ left: (\d+), top: (\d+), right: (\d+), bottom: (\d+) \}/);
    assert.deepEqual(SAFE, { left: +m[1], top: +m[2], right: +m[3], bottom: +m[4] });
  });

  test("every layout keeps 1 to its maximum actors whole inside the safe area, and never above scale 1", () => {
    for (const [layout, max] of Object.entries(LAYOUT_MAX)) {
      for (let n = 1; n <= max; n++) {
        for (const size of [84, 260]) {
          const slots = layoutSlots(layout, n, { size });
          assert.equal(slots.length, n);
          for (const s of slots) {
            assert.ok(s.s > 0 && s.s <= 1, `${layout} ${n}: scale ${s.s}`);
            const box = { left: s.x - (size * s.s) / 2, top: s.y - (size * s.s) / 2, right: s.x + (size * s.s) / 2, bottom: s.y + (size * s.s) / 2 };
            assert.ok(inside(box, SAFE), `${layout} ${n} size ${size}: ${JSON.stringify(s)} leaves the safe area`);
          }
        }
      }
    }
  });

  test("the slots of one layout do not overlap each other at 1 to 40 actors", () => {
    for (const [layout, max] of Object.entries(LAYOUT_MAX)) {
      if (layout === "pile") continue; // a heap may touch; its cells still do not overlap, checked below
      for (let n = 1; n <= Math.min(max, 40); n++) {
        const slots = layoutSlots(layout, n);
        const boxes = slots.map((s) => ({ left: s.x - 130 * s.s, top: s.y - 130 * s.s, right: s.x + 130 * s.s, bottom: s.y + 130 * s.s }));
        for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
          const [a, b] = [boxes[i], boxes[j]];
          const overlap = Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5;
          assert.ok(!overlap, `${layout} ${n}: actors ${i} and ${j} overlap`);
        }
      }
    }
  });

  test("a pile of n has a base row that carries the rows above, filled from the bottom", () => {
    const slots = layoutSlots("pile", 10);
    const ys = [...new Set(slots.map((s) => s.y))];
    assert.equal(ys.length, 4);
    assert.ok(Math.max(...ys) === slots.find((s) => s.y === Math.max(...ys)).y);
    assert.equal(slots.filter((s) => s.y === Math.max(...ys)).length, 4);
  });

  test("a layout refuses what it cannot hold", () => {
    assert.throws(() => layoutSlots("hero", 6), /holds 1 to 5/);
    assert.throws(() => layoutSlots("grid", 41), /holds 1 to 40/);
    assert.throws(() => layoutSlots("grid", 0), /holds 1 to 40/);
    assert.throws(() => layoutSlots("circle", 3), /unknown layout/);
    assert.throws(() => layoutSlots("rows", 42, { split: 5 }), /3 rows/);
  });

  const props = {
    title: "Một đĩa hạt",
    cast: [
      { name: "plate", art: "plate-art" },
      { name: "grain", token: "pellet", count: 24 },
      { name: "broken", token: "pellet", tally: 40, claim: "c5" },
    ],
    steps: [
      { at: "mỗi đĩa", who: ["plate"], layout: "hero", move: "pop" },
      { at: "hạt nhỏ", who: ["grain"], layout: "pile", move: "drop", stagger: true },
      { at: "hạt vỡ", who: ["grain"], layout: "rows", split: 12, move: "slide", accent: { count: 14, claim: "c5" }, labels: ["Hạt đủ", "Hạt thiếu"] },
      { at: "bốn mươi", who: ["broken"], layout: "grid", move: "fade" },
    ],
  };
  const cues = [10, 80, 200, 320];

  test("the same props and cues give the same plan on every run", () => {
    const a = JSON.stringify(planTableau(props, cues));
    for (let i = 0; i < 3; i++) assert.equal(JSON.stringify(planTableau(JSON.parse(JSON.stringify(props)), [...cues])), a);
    const plan = planTableau(props, cues);
    assert.equal(JSON.stringify(boxesAt(plan, 150)), JSON.stringify(boxesAt(plan, 150)));
  });

  test("at each settled frame every actor on screen is inside the safe area", () => {
    const plan = planTableau(props, cues);
    const frames = settledFrames(plan);
    assert.deepEqual(frames, [...frames].sort((a, b) => a - b));
    assert.equal(frames.length, 4);
    for (const f of frames) {
      const boxes = boxesAt(plan, f);
      assert.ok(boxes.length > 0);
      for (const b of boxes) assert.ok(inside(edges(b), SAFE), `frame ${f}: ${b.key} at ${JSON.stringify(edges(b))}`);
    }
  });

  test("a tableau of 1 to 40 actors settles inside the safe area, in any layout that holds them", () => {
    for (const layout of ["row", "grid", "stack", "pile", "rows"]) {
      for (let n = 1; n <= Math.min(40, LAYOUT_MAX[layout]); n++) {
        const plan = planTableau({ cast: [{ name: "x", token: "dot", count: n }], steps: [{ who: ["x"], layout, move: "pop" }] }, [0]);
        for (const b of boxesAt(plan, settledFrames(plan)[0])) assert.ok(inside(edges(b), SAFE), `${layout} ${n}: ${b.key}`);
        assert.equal(boxesAt(plan, settledFrames(plan)[0]).length, n);
      }
    }
  });

  test("actors appear when their step begins, stagger apart, and keep their place until the next step", () => {
    const plan = planTableau(props, cues);
    assert.equal(boxesAt(plan, 5).length, 0);
    assert.equal(boxesAt(plan, 12).length, 1);
    const grain = plan.actors.filter((a) => a.name === "grain");
    assert.equal(grain.length, 24);
    assert.ok(grain[1].tracks[0].start > grain[0].tracks[0].start);
    assert.ok(grain[23].tracks[0].end - cues[1] <= 24 + 20, "a step takes more than its stagger and move");
    // After the drop and before the slide, a grain is where the pile put it.
    const at = (f) => boxesAt(plan, f).find((b) => b.key === "grain#3");
    assert.deepEqual([at(150).x, at(150).y], [at(190).x, at(190).y]);
    assert.equal(at(150).moving, false);
    assert.equal(at(210).moving, true);
    assert.equal(boxesAt(plan, 400).filter((b) => b.accent).length, 14);
  });

  test("a vanish takes an actor off the screen", () => {
    const plan = planTableau({ cast: [{ name: "a", token: "dot" }], steps: [{ who: ["a"], layout: "hero", move: "pop" }, { who: ["a"], move: "vanish" }] }, [0, 60]);
    assert.equal(boxesAt(plan, 50).length, 1);
    assert.equal(boxesAt(plan, 200).length, 0);
  });

  test("an `in` step lays out inside the container's area", () => {
    const inner = { left: 300, top: 600, right: 780, bottom: 900 };
    const plan = planTableau({ cast: [{ name: "jar", art: "jar", container: true }, { name: "c", token: "coin", count: 9 }], steps: [{ who: ["jar"], layout: "hero" }, { who: ["c"], layout: "pile", in: "jar", move: "drop" }] }, [0, 40], { inner: { jar: inner } });
    for (const b of boxesAt(plan, settledFrames(plan).at(-1)).filter((b) => b.name === "c")) assert.ok(inside(edges(b), inner), b.key);
  });

  test("an `in` step without an area given lays out inside the lower part of the container's box", () => {
    const plan = planTableau({ cast: [{ name: "jar", art: "jar", container: true }, { name: "c", token: "coin", count: 9 }], steps: [{ who: ["jar"], pose: { x: 540, y: 560, s: 0.8 } }, { who: ["c"], layout: "pile", in: "jar", move: "drop" }] }, [0, 40]);
    const half = (260 * 0.8) / 2;
    const box = { left: 540 - half * 0.7, right: 540 + half * 0.7, top: 560 - half * 0.1, bottom: 560 + half * 0.8 };
    const coins = boxesAt(plan, settledFrames(plan).at(-1)).filter((b) => b.name === "c");
    assert.equal(coins.length, 9);
    for (const b of coins) assert.ok(inside(edges(b), box), b.key);
    assert.ok(coins.every((b) => b.in === "jar"));
  });

  test("bad input is named", () => {
    assert.throws(() => planTableau(props, [0, 1]), /need 4 cues/);
    assert.throws(() => planTableau(props, [100, 50, 200, 300]), /before step 0/);
    assert.throws(() => planTableau({ cast: [{ name: "a", token: "dot" }], steps: [{ who: ["b"], layout: "row" }] }, [0]), /not in the cast/);
  });

  test("a container's inner area is 70% of its box's width, from 10% above its centre to 80% below, wherever it stands", () => {
    // The area inside a container (the coordinator, 30/11/2026: as origin/g3-tableau's innerOf), not a share of the frame.
    const plan = planTableau({ cast: [{ name: "jar", art: "jar", container: true }, { name: "c", token: "coin", count: 6 }], steps: [{ who: ["jar"], pose: { x: 400, y: 640, s: 1.2 } }, { who: ["c"], layout: "pile", in: "jar", move: "drop" }] }, [0, 40]);
    const half = (260 * 1.2) / 2;
    const box = { left: 400 - half * 0.7, right: 400 + half * 0.7, top: 640 - half * 0.1, bottom: 640 + half * 0.8 };
    const coins = boxesAt(plan, settledFrames(plan).at(-1)).filter((b) => b.name === "c");
    assert.equal(coins.length, 6);
    for (const b of coins) assert.ok(inside(edges(b), box), b.key);
  });

  test("sounds: one per step at its settled frame, at most 8, 5 frames apart, inside the scene", () => {
    const plan = planTableau(props, cues);
    const events = soundEvents(plan);
    assert.deepEqual(events.map((e) => e.sound), ["pop", "tick", "whoosh", "tick"]);
    assert.deepEqual(events.map((e) => e.frame), plan.steps.map((s) => s.end));
    assert.deepEqual(soundEvents(plan, { length: 100 }).map((e) => e.sound), ["pop"]);
    const many = planTableau({ cast: [{ name: "a", token: "dot" }], steps: Array.from({ length: 12 }, () => ({ who: ["a"], layout: "hero", move: "pop" })) }, Array.from({ length: 12 }, (_, i) => i * 30));
    const ev = soundEvents(many);
    assert.equal(ev.length, 8);
    for (let i = 1; i < ev.length; i++) assert.ok(ev[i].frame - ev[i - 1].frame >= 5);
  });

  test("G4: the scene plays a step's own sound when the channel's kit has it, else the cue sound, else none", () => {
    const plan = planTableau(props, cues);
    const frames = soundEvents(plan).map((e) => e.frame);
    assert.deepEqual(stepSounds(plan, new Set(["pop", "tick", "whoosh"]), "ding").map((e) => e.sound), ["pop", "tick", "whoosh", "tick"]);
    assert.deepEqual(stepSounds(plan, new Set(["pop"]), "ding").map((e) => e.sound), ["pop", "ding", "ding", "ding"], "a sound the kit lacks is the cue sound");
    assert.deepEqual(stepSounds(plan, new Set(["pop"]), "ding").map((e) => e.frame), frames, "at the frame each step has settled");
    assert.deepEqual(stepSounds(plan, new Set(["pop"]), null).map((e) => e.sound), ["pop"], "no cue sound: only what the kit has");
    assert.deepEqual(stepSounds(plan, new Set(), "ding", { length: 100 }).map((e) => e.sound), ["ding"]);
  });

  // The tableau approved on 28/11/2026, rebuilt from its rules with invented things (hero at 760, label at 905, segments 170 across, 30 apart and
  // 15 once the row closes, a ground actor at (540, 1060), a solo at scale 0.85 that comes in as the rest leave).
  describe("the approved tableau, as a plan", () => {
    const anchor = { heroY: 760, labelY: 905, scale: 1.7, gap: 30, closeGap: 15, heap: { y: 975, s: 0.12 } };
    const segs = ["seg1", "seg2", "seg3", "seg4"];
    const staged = {
      cast: [{ name: "plate", art: "plate", size: 100, ground: true }, ...segs.map((name) => ({ name, art: name, size: 100 })), { name: "whole", art: "whole", size: 100 }],
      steps: [
        { who: ["plate"], pose: { x: 540, y: 1060, s: 0.9 }, move: "fade" },
        { who: segs, layout: "hero", move: "pop", labels: ["Hạt mẫu"] },
        { who: segs, layout: "row", move: "slide", labels: ["Bốn đoạn"] },
        { who: segs, layout: "row", move: "vanish", accent: { count: 1 } },
        { who: ["whole"], layout: "hero", scale: 0.85, move: "fade", delay: 4, frames: 10, out: segs },
      ],
    };
    const at = [10, 10, 100, 180, 260];
    const plan = planTableau(staged, at, { anchor });
    const seg = (f, k = 0) => boxesAt(plan, f).find((b) => b.key === `seg${k + 1}#0`);

    test("the pop grows from the heap to the hero row, touching, and nothing overshoots", () => {
      const first = plan.actors.find((a) => a.key === "seg1#0").tracks[0];
      assert.deepEqual([first.from.s, first.from.y, first.from.o], [0.12, 975, 0]);
      for (let f = 11; f <= 30; f++) assert.ok(seg(f).y >= 760 && seg(f).y <= 975 && seg(f).s <= 1.7, `frame ${f}`);
      const done = [0, 1, 2, 3].map((k) => seg(30, k));
      assert.deepEqual(done.map((b) => b.y), [760, 760, 760, 760]);
      assert.deepEqual(done.map((b) => b.s), [1.7, 1.7, 1.7, 1.7]);
      assert.deepEqual(done.map((b) => b.x), [285, 455, 625, 795]); // 170 apart, centred on 540
      assert.equal(seg(10 + MOVES.pop.fade).o, 1);
      assert.equal(seg(10 + 20).moving, false);
    });

    test("the slide opens the row to 200 apart in 14 frames, and the labels come in and go", () => {
      assert.deepEqual([0, 1, 2, 3].map((k) => seg(114, k).x), [240, 440, 640, 840]);
      assert.deepEqual(labelsAt(plan, 20).map((l) => l.step), []); // the first label waits for the pop: 10 + 20 + 4
      assert.equal(labelsAt(plan, 34 + 10)[0].o, 1);
      assert.equal(labelsAt(plan, 44)[0].y, 905);
      assert.equal(labelsAt(plan, 100 + 6).filter((l) => l.step === 1).length, 0); // gone when step 2 begins
      assert.equal(labelsAt(plan, 100 + 10).find((l) => l.step === 2).o, 1);
    });

    test("the vanish fades the last segment in 10 frames, leaves a ghost, and closes the row to 185 apart", () => {
      assert.equal(seg(180).o, 1);
      assert.equal(seg(190, 3), undefined);
      assert.equal(ghostsAt(plan, 181).length, 0);
      const g = ghostsAt(plan, 200)[0];
      assert.deepEqual([g.x, g.y, g.w, g.h, g.o], [840, 760, 170, 170, 1]);
      assert.deepEqual([0, 1, 2].map((k) => seg(180 + 8 + 14, k).x), [355, 540, 725]);
    });

    test("the solo comes in 4 frames after the rest start leaving, the ghost leaves with them, the ground actor stays", () => {
      assert.equal(seg(260 + 8, 0), undefined);
      assert.equal(ghostsAt(plan, 260 + 8).length, 0);
      const solo = (f) => boxesAt(plan, f).find((b) => b.name === "whole");
      assert.equal(solo(262), undefined);
      assert.deepEqual([solo(274).x, solo(274).y, solo(274).s, solo(274).o], [540, 760, 0.85, 1]);
      const ground = boxesAt(plan, 400).find((b) => b.name === "plate");
      assert.deepEqual([ground.x, ground.y, ground.s, ground.layer], [540, 1060, 0.9, "ground"]);
    });

    test("every settled frame is inside the safe area and the plan is the same on a second run", () => {
      for (const f of settledFrames(plan)) for (const b of boxesAt(plan, f)) assert.ok(inside(edges(b), SAFE), `${f}: ${b.key}`);
      assert.equal(JSON.stringify(planTableau(staged, at, { anchor })), JSON.stringify(plan));
    });
  });
});
