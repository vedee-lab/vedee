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
  3. release it at once (raise the version, tag it; see Shipping), then in each workspace that uses Vedee run `vedee check` on every
     project, because the new check often finds the same fault elsewhere.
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

The owner decided (27/11/2026): merge small changes into `main` without asking, tag only at milestones.

- Work on a branch and open a pull request. When the change follows this file, put it in the merge queue yourself
  (below) and delete the branch once it has merged; the queue merges it only when CI (`Check`: `check` on Ubuntu and
  Windows, and `npm run test:render` and `npm run test:e2e` on Ubuntu when they run) is green. Do not wait for the
  owner. Never merge on red or pending CI, never skip or disable a test to get green, never push to `main` directly
  or rewrite its history.
- Sessions are split by task, not by file (owner's decision 29/11/2026, replacing the lanes of 28/11): one
  coordinator, at most 3 worker sessions at once plus 1 reviewer, each closed as soon as its task is done. Two tasks
  that touch the same file run one after the other. Workers run Sonnet at medium effort in their own worktree and
  install a missing library themselves. A worker touches only what its brief lists and asks the coordinator before
  anything else. Every task names the real video that needs it.
- Merge turn, through GitHub's merge queue (on since 28/11/2026): the worker raises `core/VERSION` if needed
  (`npm run bump`, so two sessions never take the same number; `-- --picture` or `-- --keep-picture` as below), writes its own row of the roadmap status
  table, and puts the pull request in the queue: `enable_pr_auto_merge`, which works only while "Allow auto-merge" is
  on in the repository's settings (it refuses otherwise; then ask the coordinator or the owner to press "Merge when
  ready" on the page). It does not rebase or press "Update branch" first: the queue builds `main` plus the pull
  requests ahead of it, runs Check there (the `merge_group` event), merges only when Check passes, and sends a pull
  request that fails back to its worker. Never merge into `main` any other way (`merge_pull_request`, the merge button
  with bypass): every session acts as an admin, so such a merge skips the queue and leaves the pull requests in it
  behind a `main` they were not tested on. Two pull requests that both raise `core/VERSION` conflict in the queue, so the
  coordinator still gives those their turn one at a time. A pull request labelled "cần chủ kênh" never goes in the
  queue on a session's own decision. Once it has merged, wait for Check on `main` before reporting back. If `main` goes
  red after a merge, revert within 30 minutes instead of fixing on top. Re-run a red job at most once; red twice is a
  bug to find, not a flake.
- Since 28/11/2026 the repository is public (MIT) and `main` has a GitHub ruleset the owner set: no force push or
  deletion; merges go through the merge queue; the four Check jobs (`check (ubuntu-latest)`,
  `check (windows-latest)`, `npm run test:render`, `npm run test:e2e`) must pass, on the pull request and on its
  merge group. A pull request need not be up to date with `main`: the queue tests it on the latest `main`. `guard`
  is deliberately not required (it fails on the pull requests only the owner merges, and does not run in the
  queue); keep it, and every job that is skipped on some pull requests, out of the required list, or the queue
  waits for it forever. Repository admins may bypass; that is for the owner's emergencies, not for sessions.
- Never merge yourself (leave it to the owner) a pull request that the `guard` workflow labels "cần chủ kênh":
  one that touches `core/laws.json`, a channel's `laws.json`, `core/channel-defaults.json`, `CHECK_SINCE`,
  `.github/workflows/`, `.github/actions/`, `STRUCTURAL_CHECKS` or `eslint.config.mjs`, or removes a test case.
  Until that workflow exists, only the coordinator merges.
- An independent review is required for a pull request that touches the map (`core/renderer/vietnam/`), a law,
  `CHECK_SINCE`, lock or stamp, an agent contract's schema, or a role's prompt: another session reads only the diff
  and the brief, tries the failing and passing cases itself, and answers "mergeable" or names concrete faults; at most
  two rounds, then the coordinator decides or asks the owner. It is not required for a small renderer change whose
  `npm run test:render` is green and on which the coordinator ran the studio regression, nor for the CLI, docs or
  tests. A maker never accepts its own work. Every pull request that changes the picture states in its description
  the result of `vedee check` and `vedee layout` on the studio projects it affects (the coordinator runs them).
- Fix a fault with a structural guarantee in the renderer (the fault cannot happen) rather than an estimating check.
  A new machine check is first run on the real studio videos before its direction is approved; one that flags an
  approved video falsely does not merge (29/11/2026, #142). A Vedee fault that blocks a video in progress is fixed
  here and the studio pins that commit at once, without waiting for a tag.
- Frozen at their present size (29/11/2026): agent contracts and the asks/orders/kinds ledgers, the multi-provider
  router, budgets; keep only what H1 needs. No new CLI command when an existing one can take the option.
- Each session works in its own git worktree (`git worktree add ../vedee-<topic> -b <branch> origin/main`), never
  in a checkout another session may be using: switching branches or committing there mixes two people's work
  (27/11/2026, a renderer change in progress sat uncommitted in the checkout another session merged from).
- `core/VERSION` (and `package.json`, which must match) still goes up in the same pull request as any change to
  what the renderer draws, and `vedee stamp` records it: that is what a frozen video compares, not the tag.
  Several versions may pass between two tags. The stamp's `picture` is the last version that changed videos; a
  version raised for anything else leaves finished videos current. A change that alters videos from outside
  `core/renderer/` (how the CLI builds a video's settings, the mix) is stamped with `vedee stamp --picture`. A renderer change that draws the same pixels (a new export; `npm run test:render` green) is stamped with
  `vedee stamp --keep-picture` (`npm run bump -- --keep-picture` at the merge turn, which keeps `main`'s picture):
  `picture` stays and the stamp says `keptPicture`. `npm run test:render` green is
  necessary but not proof (it compares renders of the same commit, not before and after); the claim is the author's
  and needs an independent review. If it is wrong, finished videos will not notice they are out of date.
  The pull request says so and shows `test:render` green.
- A tag (`v` + the current version, on a commit of `main` with green CI) is a release that workspaces install.
  Tag only:
  - at once, for a new or changed law or check after a serious incident (then `vedee check` every project in
    every workspace), or for a change a workspace must act on to keep working (a schema or field change);
  - at once, for a fix without which a workspace cannot run on its machine (the owner's Windows machine needed
    three pinned commits on 27/11/2026 before this rule);
  - at a milestone: when the owner asks, or when a finished set of renderer or pipeline changes is something a
    channel needs, and say why in the tag message.
  - Picture changes are gathered and tagged about once a week; a workspace locks each video once per tag.
  - Never for documentation, tests or CI alone.
- A cloud session cannot push a tag: it runs the Release workflow (`.github/workflows/release.yml`, by hand, with
  the commit and the message), which tags `v<core/VERSION>` only on a commit of `main` whose Check run passed
  (owner's decision O15, 28/11/2026). A person can run it from the Actions tab or tag from their own machine.
- A workspace that needs a fix before the next tag may pin the commit (`github:vedee-lab/vedee#<sha>`) and move
  back to a tag at the next release.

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
- Any change to what the renderer draws (`core/renderer/`, `remotion.config.ts`, a dependency version) raises
  `core/VERSION` and is recorded with `vedee stamp`; `npm test` fails until it is. The version is how a frozen video
  notices that it would come out differently: a render recorded under a version older than the stamp's `picture` is
  out of date. In each workspace that upgrades, decide for each finished project: `vedee lock` (keep the approved
  video) or re-render. `vedee lock` works without the video in `out/` (it is not kept in git) when only the core
  changed: it carries the approved video's fingerprint over, and refuses when anything else changed since the
  render.
- User-facing text and field values are Vietnamese; code, comments and prompts are English.
- Names are English, words are Vietnamese. Everything a machine reads as a name is English kebab-case (or the
  camelCase of a JSON key): folder and file names, channel ids (the template channel is `example`), art and backdrop
  names, JSON keys and enum values (a voice's `region` is `north`, `central` or `south`), CLI commands and flags,
  CI workflow and job names, git branch names, and commit subjects. Vietnamese is for what a person reads: titles,
  descriptions, notes, display names (`name`), voice names, the script, the glossary and the docs. One exception: a
  project id is the date and the keyword as typed, without accents (`2026-11-ca-phe-trung`), because the keyword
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
  compositor layer of its own: the pixels around that layer can then differ between renders (2026-11-ca-phe-trung,
  27/11/2026). Chrome does that for a 3D transform, and for an SVG element with `opacity` inside another one.
  So fade a drawing with `<Svg opacity>` (CSS opacity on the `<svg>`), never with `opacity` on a `<g>` that holds
  illustrations or shapes with their own opacity; illustrations' own nested opacities are flattened when they are
  registered (`core/renderer/opacity.ts`).
- Videos for release are rendered on Linux (Ubuntu, or WSL2 on a Windows PC), where a frame is the same on every
  render; Chrome on Windows is not (Q+4, 28/11/2026). Windows is for writing, previewing, `vedee check` and
  `vedee lint`, and `vedee` must keep working there (CI runs `check` on Windows); `test:render` runs on Ubuntu only
  (owner's decision O17).
