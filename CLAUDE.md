# Working on Vedee

Read `blueprint.md` for the structure on one page, `README.md` for how it runs, and `glossary.md` for the
project's vocabulary (Vietnamese). Keep `blueprint.md` true: when a phase, role or layer changes, update it in
the same change.

`docs/README.md` maps all documentation. `docs/roadmap.md` is the one order of work: before starting a piece of work,
check where it sits there; when a stage of it starts or finishes, update its status table in the same pull request.
Record an architecture decision (one that chooses between directions, is hard to undo, or spans several parts) as an
ADR in `docs/adr/`.

This repository is Vedee itself, the tool. Channels and videos live in workspaces outside it (`vedee init`), each
with its own `CLAUDE.md` from `core/workspace/template/CLAUDE.md` (laws, gates, conventions for channels and videos);
keep the two consistent when a rule they share changes. The owner's own channel and videos are in the separate
`vedee-studio` repository, which installs Vedee by release tag.

## Laws come first

Laws are rules written down after something went seriously wrong in a published or reviewed video. They outrank
creative freedom and any brief. Two layers: **base laws** in `core/laws.json` hold for every channel and a channel
cannot drop or replace them; a channel's own laws are in `channels/<id>/laws.json`. `vedee law add` writes a channel
law (numbered from L-101); a base law is added by editing `core/laws.json`, with a new id below L-100.

Nine base laws, L-001 to L-009 (the laws v2 of 29/11/2026; `docs/laws-v2.md` maps the old sixteen to them, and each
law's `merged` field lists its old ids), in three tiers. Tier 1, hard, nothing may break them: `sovereignty`, `truth`,
`respect-legal`. Tier 2, readable, each with its numbers in `tolerance`: `readable`, `layout`, `timing`, `sound`; only
going over the number blocks, a small fault does not. Tier 3, style guidance: `calm-motion`, `art`; a machine check that
already exists for one of them still blocks (`blocks`). A law is one short sentence (`rule`); the numbers a check uses
are its `tolerance`, read through `core/pipeline/tolerance.mjs`, so a check never types its own threshold. Sovereignty is
written for "the host country" but its value is fixed to Vietnam in core: a channel cannot change it, and opening it to
another country needs an ADR of its own.

- Before changing prompts, scenes, shared art or checks, read the laws (`npm run vedee -- law list`).
- **When the owner reports a serious problem about sovereignty, a fact, or legal respect** (a factual or legal risk,
  something offensive, a map that is wrong), fixing that one video is not enough. In the same change:
  1. add or sharpen a law (`vedee law add "<rule>" --why "<reason>" --applies <phases>` for a channel; edit
     `core/laws.json` for a base law), with the incident in `origin`;
  2. make it impossible or machine-checked where you can: a structural guarantee in code, or a check in
     `core/pipeline/phases.mjs` (`checkStoryboard`, `checkArtBrief`, `checkDirection`, `checkScript`), and
     record the check's name in the law's `check` field. Mark the code that holds it with `check "<name>"` (a
     comment is enough), or, for a structural guarantee inside `core/renderer/`, list it in `STRUCTURAL_CHECKS`;
     `npm test` fails for a name no code holds;
  3. merge it at once (see Shipping; once in production, raise the version and tag it), then in each workspace that uses
     Vedee move to it and run `vedee check` on every project, because the new check often finds the same fault elsewhere.
- **When the problem is how a video looks** (a defect in picture, layout or timing that makes it look broken), do
  not add a law. Add a structural guarantee in the renderer so the fault cannot happen, plus a test that rebuilds the
  real scene it appeared in (`npm run test:render` or a case in `layout.test.mjs`); change a threshold in the law's
  `tolerance` only when the measurement itself was wrong.
- A law with `"check": null` is only told to the agents; nothing verifies it. Say so when you add one.
- Never weaken or delete a law without the owner asking for exactly that.

### Standing example: L-001

Any picture of the whole of Vietnam includes the Hoàng Sa and Trường Sa archipelagos. The country's shape is
drawn only through `VietnamShape` in `core/renderer/vietnam/VietnamMap.tsx`; do not export or draw the bare land
outline, and do not let an illustrator agent draw a map (L-001). The map belongs to core so that every channel has
it and none can draw the country another way: the names `map` (scene) and `vietnam` (art) are reserved for it
(`core/renderer/vietnam/owned.json`, check `core-map`).

## Who checks what

- The owner approves three gates only: angle, script, video. Never add a step that waits for the owner elsewhere.
- Two leads assign and accept: the editor for words (sources, script), the director for picture and sound.
  A maker never accepts its own work. Do not add a role unless it has its own deliverable and its own context.
- Every creative item follows the same loop: work order → make → machine check → director's review by eye.

## Shipping

Vedee is in trial and build, not production (owner's decisions 30/11/2026, [ADR 0013](docs/adr/0013-vedee-lean.md)).
This is how work reaches `main` until the owner says production starts.

- **One holder of `main`** ([ADR 0015](docs/adr/0015-flow-v2.md)). While a batch is open, issue #43 names it and its
  lead on its first line; any other session (one the owner opens included) opens draft pull requests only and does not
  queue them until the batch closes. Coordination is event-driven, a review is a fresh session per pull request, and a
  video gate is run by the session the owner answered in.
- **One lead per batch.** The coordinator hands a batch of work to one lead session. The lead makes one integration
  branch from `origin/main` (e.g. `lean-1`), brings every part of the batch onto it (its own work, sub-agents',
  earlier unfinished branches), and opens **one** pull request. A lead may use sub-agents for parallel parts but owns
  the result. Every task names the real video that needs it. Two parts that touch the same file go one after the other.
- **One review round.** A pull request that touches the map (`core/renderer/vietnam/`), a law, `CHECK_SINCE`, lock or
  stamp, an agent contract's schema, or a role's prompt gets one independent review: another session reads only the
  diff and the brief, tries the failing and passing cases itself, and answers "mergeable" or names concrete faults.
  Faults it calls minor become an issue, not a second round. A maker never accepts its own work.
- **One trip through the merge queue.** The pull request goes into GitHub's merge queue (`enable_pr_auto_merge`;
  needs "Allow auto-merge" on, else ask the coordinator or the owner to press "Merge when ready"). The queue tests it
  on the latest `main` and merges only when the four required Check jobs (`check (ubuntu-latest)`,
  `check (windows-latest)`, `npm run test:render`, `npm run test:e2e`) pass; do not rebase or press "Update branch"
  first. Never merge any other way (`merge_pull_request`, the bypass button): every session is an admin, and such a
  merge skips the queue. Never merge on red or pending CI, never skip or disable a test to get green (a test may be
  replaced only by one that checks the same thing), never push to `main` directly or rewrite its history. Once
  merged, wait for Check on `main`; if `main` goes red, revert within 30 minutes instead of fixing on top. Re-run a
  red job at most once; red twice is a bug.
- **"cần chủ kênh".** The `guard` workflow labels a pull request that touches `core/laws.json`, a channel's
  `laws.json`, `core/channel-defaults.json`, `core/production.json`, `CHECK_SINCE`, `.github/workflows/`,
  `.github/actions/`, `STRUCTURAL_CHECKS` or `eslint.config.mjs`, or removes a test case. Such a pull request never
  goes in the queue on a session's own decision: the coordinator takes it to the owner. `guard` is not a required
  check (it does not run in the queue); keep it, and every job skipped on some pull requests, out of the required list.
- **Versioning is suspended** (`core/production.json`, `"enforceVersioning": false`). A renderer change needs no new
  `core/VERSION` and no `vedee stamp`, and a new core leaves rendered videos current: no `vedee lock` after an
  upgrade. Old studio videos may come out differently when re-rendered; that is accepted. The lead raises
  `core/VERSION` (and `package.json`, `package-lock.json`: `npm run bump`) **once per batch**, at its end. What stays
  is what makes a frame a pure function of its number: `npm run test:render` (repeat = parallel render, one
  compositor layer). Production turns the flag back to `true` (one line, a "cần chủ kênh" change); from then on
  every renderer change raises the version and is stamped again (README, "Releasing").
- **No tags until production.** The studio (`vedee-studio`) pins a commit of `main`
  (`github:vedee-lab/vedee#<sha>`) and moves the pin when it needs a newer Vedee. A law or check added after a
  serious incident is merged at once, and the studio moves its pin and runs `vedee check` on every project. The
  Release workflow (`.github/workflows/release.yml`) stays for production; a cloud session cannot push a tag.
- Since 28/11/2026 the repository is public (MIT): no studio data in it (scripts, storyboards, art briefs, project
  ids), except where a document records a decision (`core/tests/no-studio-data.test.mjs` holds the list). Test data
  is synthetic (`core/tests/fixtures/synthetic/`).
- Fix a fault with a structural guarantee in the renderer (the fault cannot happen) rather than an estimating check.
  A new machine check is first run on the real studio videos before its direction is approved; one that flags an
  approved video falsely does not merge (29/11/2026, #142).
- Frozen at their present size (29/11/2026): agent contracts and the asks/orders/kinds ledgers, the multi-provider
  router, budgets; keep only what H1 needs. No new CLI command when an existing one can take the option.
- Each session works in its own git worktree (`git worktree add ../vedee-<topic> -b <branch> origin/main`), never
  in a checkout another session may be using (27/11/2026).
- Every pull request that changes the picture states in its description the result of `vedee check` and
  `vedee layout` on the studio projects it affects (the coordinator runs them).
- Videos for release are rendered on Linux; see Conventions.

## Agent protocol

Every session working on this repository (orchestrator, builder, reviewer) follows `docs/agents.md`. A batch is one
work package, `build/packages/<id>.yaml`, from the template `build/packages/_template.yaml`; its `verify` always runs
`npm run owns -- --package <id> --base origin/main`. File names, keys, enums, error codes and terms are English;
descriptions and explanations are Vietnamese. Where `docs/agents.md` and this file differ, this file wins.

## Conventions

- Dependencies point one way: project → channel → core. Core never names a topic. One exception, by the owner's
  decision: the map of Vietnam and laws L-001 are in core (`core/renderer/vietnam/`, `core/laws.json`),
  because sovereignty is not a channel's choice.
- The channel fixes the brand; look, motion, music and sound are decided per project in `5-direction.json`.
  A channel's `channel.json` holds only what differs from `core/channel-defaults.json`, plus `id`, `name` and
  `editorial`; read a channel's settings through `readChannel` (`core/pipeline/channel.mjs`, and
  `channel_settings.py` for Python), never the raw file. Raising a default changes every channel that did not set
  it, so treat it like a renderer change: say so in the release, and the workspaces decide per finished video
  (a finished video notices it through its `channel.json` fingerprint).
- Generated files are frozen and fingerprinted in `project.lock.json`; never hand-edit `timeline.json`.
- In production (`core/production.json` `"enforceVersioning": true`), any change to what the renderer draws
  (`core/renderer/`, `remotion.config.ts`, a dependency version) raises `core/VERSION` and is recorded with
  `vedee stamp` (`npm run bump`, with `--picture` or `--keep-picture`; README, "Releasing"); `npm test` fails until
  it is, and a workspace decides for each finished project after an upgrade:
  `vedee lock` (keep the approved video) or re-render. While the flag is `false` (now, trial and build), none of this
  is required: see Shipping.
- User-facing text and field values are Vietnamese; code, comments and prompts are English.
- Names are English, words are Vietnamese. Everything a machine reads as a name is English kebab-case (or the
  camelCase of a JSON key): folder and file names, channel ids (the template channel is `example`), art and backdrop
  names, JSON keys and enum values (a voice's `region` is `north`, `central` or `south`), CLI commands and flags,
  CI workflow and job names, git branch names, and commit subjects. Vietnamese is for what a person reads: titles,
  descriptions, notes, display names (`name`), voice names, the script, the glossary and the docs. One exception: a
  project id is the date and the keyword as typed, without accents (`2026-11-che-dau`), because the keyword
  is the owner's own word. `glossary.md` pairs each English term with the Vietnamese one used in prose.
- After a change, `npx tsc && npx eslint core`, `npm test`. `npm test` (`core/tests/checks.test.mjs`) feeds every law's machine check cases that must pass and
  cases that must fail; when you add or change a check, add its cases there in the same change.
- After changing the `vedee` command, the template channel (`core/workspace/template`) or how a workspace is read,
  run `npm run test:e2e`: a new workspace, a project on the test fixtures, a rendered video.
- GSAP lives only in `core/renderer/gsap/` and is imported from `./gsap` there, which turns `force3D` off (eslint
  enforces both). After changing anything in `core/renderer/`, or upgrading `remotion`, `@remotion/gsap` or
  `gsap`, run `npm run test:render`: Remotion does not officially support GSAP plugins, and that test proves every
  test composition still renders identically, still moves, and is drawn in one compositor layer.
- A frame must be a pure function of its number, and Chrome breaks that when it draws part of a frame on a
  compositor layer of its own: the pixels around that layer can then differ between renders (a channel's video,
  27/11/2026). Chrome does that for a 3D transform, and for an SVG element with `opacity` inside another one.
  So fade a drawing with `<Svg opacity>` (CSS opacity on the `<svg>`), never with `opacity` on a `<g>` that holds
  illustrations or shapes with their own opacity; illustrations' own nested opacities are flattened when they are
  registered (`core/renderer/opacity.ts`).
- Videos for release are rendered on Linux (Ubuntu, or WSL2 on a Windows PC), where a frame is the same on every
  render; Chrome on Windows is not (Q+4, 28/11/2026). Windows is for writing, previewing, `vedee check` and
  `vedee lint`, and `vedee` must keep working there (CI runs `check` on Windows); `test:render` runs on Ubuntu only
  (owner's decision O17).
