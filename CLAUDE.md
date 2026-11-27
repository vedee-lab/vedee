# Working on Vedee

Read `blueprint.md` for the structure on one page, `README.md` for how it runs, and `glossary.md` for the
project's vocabulary (Vietnamese). Keep `blueprint.md` true: when a phase, role or layer changes, update it in
the same change.

This repository is Vedee itself, the tool. Channels and videos live in workspaces outside it (`vedee init`), each
with its own `CLAUDE.md` from `core/workspace/template/CLAUDE.md` (laws, gates, conventions for channels and videos);
keep the two consistent when a rule they share changes. The owner's own channel and videos are in the separate
`vedee-studio` repository, which installs Vedee by release tag.

## Laws come first

Laws are rules written down after something went seriously wrong in a published or reviewed video. They outrank
creative freedom and any brief. Two layers: **base laws** in `core/laws.json` hold for every channel (sovereignty
and what keeps any video readable and true) and a channel cannot drop or replace them; a channel's own laws are in
`channels/<id>/laws.json`. `vedee law add` writes a channel law (numbered from L-101); a base law is added by
editing `core/laws.json`, with a new id below L-100 that no template channel law uses (`laws.test.mjs` checks it).

- Before changing prompts, scenes, shared art or checks, read the laws (`npm run vedee -- law list`).
- **When the owner reports a serious problem** (sovereignty, a factual or legal risk, something offensive, a
  defect that makes a video look broken), fixing that one video is not enough. In the same change:
  1. add a law (`vedee law add "<rule>" --why "<reason>" --applies <phases>`), with the incident in `origin`;
  2. make it impossible or machine-checked where you can: a structural guarantee in code, or a check in
     `core/pipeline/phases.mjs` (`checkStoryboard`, `checkArtBrief`, `checkDirection`, `checkScript`), and
     record the check's name in the law's `check` field;
  3. release it (raise the version, tag it), then in each workspace that uses Vedee run `vedee check` on every
     project, because the new check often finds the same fault elsewhere.
- A law with `"check": null` is only told to the agents; nothing verifies it. Say so when you add one.
- Never weaken or delete a law without the owner asking for exactly that.

### Standing example: L-001

Any picture of the whole of Vietnam includes the Hoàng Sa and Trường Sa archipelagos. The country's shape is
drawn only through `VietnamShape` in `core/renderer/vietnam/VietnamMap.tsx`; do not export or draw the bare land
outline, and do not let an illustrator agent draw a map (L-002). The map belongs to core so that every channel has
it and none can draw the country another way: the names `map` (scene) and `vietnam` (art) are reserved for it
(`core/renderer/vietnam/owned.json`, check `core-map`).

## Who checks what

- The owner approves three gates only: angle, script, video. Never add a step that waits for the owner elsewhere.
- Two leads assign and accept: the editor for words (sources, script), the director for picture and sound.
  A maker never accepts its own work. Do not add a role unless it has its own deliverable and its own context.
- Every creative item follows the same loop: work order → make → machine check → director's review by eye.

## Conventions

- Dependencies point one way: project → channel → core. Core never names a topic. One exception, by the owner's
  decision: the map of Vietnam and laws L-001/L-002 are in core (`core/renderer/vietnam/`, `core/laws.json`),
  because sovereignty is not a channel's choice.
- The channel fixes the brand; look, motion, music and sound are decided per project in `5-direction.json`.
- Generated files are frozen and fingerprinted in `project.lock.json`; never hand-edit `timeline.json`.
- Any change to what the renderer draws (`core/renderer/`, `remotion.config.ts`, a dependency version) raises
  `core/VERSION` and is recorded with `vedee stamp`; `npm test` fails until it is. The version is how a frozen video
  notices that it would come out differently. In each workspace that upgrades, decide for each finished project:
  `vedee lock` (keep the approved video) or re-render.
- User-facing text and field values are Vietnamese; code, comments and prompts are English.
- After a change, `npx tsc && npx eslint core`, `npm test`. `npm test` (`core/tests/checks.test.mjs`) feeds every law's machine check cases that must pass and
  cases that must fail; when you add or change a check, add its cases there in the same change.
- After changing the `vedee` command, the template channel (`core/workspace/template`) or how a workspace is read,
  run `npm run test:e2e`: a new workspace, a project on the test fixtures, a rendered video.
- GSAP lives only in `core/renderer/gsap/` (eslint enforces it). After changing anything there, or upgrading
  `remotion`, `@remotion/gsap` or `gsap`, run `npm run test:render`: Remotion does not officially support GSAP
  plugins, and that test proves everything GSAP animates still renders identically and still moves.
