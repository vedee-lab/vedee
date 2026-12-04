# Tái lập và vân tay

Why a video can be rebuilt exactly, and what makes a finished video out of date.

Claude, web search and the TTS voice are not deterministic, so the rule is: **generate once, freeze, then
everything downstream is computed**. `project.lock.json` records, per phase, a fingerprint of every input it
read and of the file it wrote, and per approval the fingerprint of what was approved.

- `vedee run` compares fingerprints. A phase whose inputs changed is redone, with everything after it.
- If the out-of-date thing was **approved**, nothing is regenerated: you are told what changed and choose
  `redo` or `approve` (keep).
- An approval covers exact content. Edit an approved file and it needs approving again.
- `vedee status` shows `~` for a phase that is done but out of date.
- The core version is part of every render fingerprint, so (in production, `core/production.json`) it goes up whenever what the renderer draws can
  change: `core/renderer.stamp.json` records which renderer the version names, `npm test` fails when the renderer
  changed and the version did not, and `vedee stamp` records a raised version. The stamp's `picture` is the last
  version that changed videos: a render recorded at that version or later stays current, so a version raised for
  a check or a phase does not touch finished videos. A change that alters videos from outside `core/renderer/` is
  stamped with `vedee stamp --picture`. A renderer change that draws the same pixels (a new export; `npm run test:render` green) is stamped with
  `vedee stamp --keep-picture`: `picture` stays and the stamp says `keptPicture`. `npm run test:render` green is
  necessary but not proof (it compares renders of the same commit, not before and after); the claim is the author's
  and needs an independent review. If it is wrong, finished videos will not notice they are out of date. The channel's own scenes and art (`channels/<id>/*.ts(x)`) and its
  settings are part of the fingerprint too.
- Rendered videos are not kept in git. `vedee lock` on a machine without `out/<id>.mp4` keeps the approved video's
  fingerprint when only the core changed since the render, and refuses otherwise. `vedee status` shows `○` for a
  review whose video is not on this machine, and `vedee run` leaves it as it is.
- Rendering is deterministic: the same script, storyboard, timeline, audio, art, channel and core version give
  the same picture and sound (checked by rendering twice; only container metadata differs). To rebuild an old
  video exactly, keep `media/` and `art/` with the project: the voice cannot be re-synthesised identically.
- Every frame is drawn in a single compositor layer. Chrome moves an element onto a layer of its own for a 3D
  transform or for an SVG opacity inside another one, and a frame drawn from several layers can differ in a few
  pixels between renders, more often on a busy machine (the last chapter of a channel's video, 27/11/2026).
  So GSAP runs with `force3D` off (`core/renderer/gsap/gsap.ts`), scenes fade a drawing with `<Svg opacity>`
  (CSS opacity on the `<svg>`) rather than an SVG `<g opacity>`, and an illustration's nested opacities are
  flattened when it is registered (`core/renderer/opacity.ts`; shapes that overlap inside such a group then show
  through each other a little more). `npm run test:render` counts the layers.
- The number of frames rendered at once is fixed at 4 in `remotion.config.ts`: the encoded video differs with it,
  and Remotion's default (half the machine's CPU threads) would make the same project give a different file on
  another machine. A render machine needs at least 4 CPU threads.
