# Renderer: nền, âm thanh, hiệu ứng hình, cảnh

What the renderer draws and which checks hold it. Stage tiers, sound, picture effects, the scene library and the checks on figures and text, and the Remotion 5.0 upgrade notes.

## The stage: background and backdrops

What sits behind the scenes has four tiers (`core/renderer/stage.tsx`), all decided by the art director:

| Tier | Term | What | Scope | Made by |
|---|---|---|---|---|
| 1 | **background** base | palette `paper` deepening to `paperDark` | whole video | art director (palette) |
| 2 | **background** texture | a faint repeating tile, still | whole video | illustrator (`art/background-tile.svg`) |
| 3 | **backdrop** | scenery that says where we are; up to three, each tied to chapters; drifts slowly for depth | per chapter | illustrator (`art/backdrop-<name>.svg`, 1080×1920) |
| 4 | **ambience** | slow movement in the air: `stars`, `fireflies`, `dust`, `embers`, `snow`, `rain`, `mist`, `sunbeams` | whole video | chosen from the catalog, with an amount |

"Background" is the video-wide base; "backdrop" is a setting behind the subject. Backdrops cross-fade at chapter
changes; a chapter without one shows the bare background, which is itself a choice (the lean years of a story).
Tiers 3 and 4 are masked out over the band where captions and the question pill sit (law L-004), so legibility
does not depend on how carefully a backdrop was drawn. The small illustration in the poll scene is an `emblem`,
not a backdrop.

## Sound

A channel owns a sound kit in `channels/<id>/audio/`: `music/bed.wav` (a loopable bed) and `sfx/*.wav`.
`python core/pipeline/soundkit.py <channel>` synthesises a starter kit from code (plucked pentatonic melody over
a pad; pop, tick, whoosh, stamp, ding). Replace any file with your own; names are what matters.

- **Music** runs under the whole video at `audio.music.volume`, rises to `openVolume` where the voice is
  silent, and fades at both ends. Under the voice it must stay at least 12 dB quieter than the voice (law L-007,
  check `voice-over-music`): `vedee check` measures both with ffmpeg (EBU R128 loudness) and says how low to set
  the volume when it is too loud.
- **Routine effects are automatic**: every element that appears on a cue plays `audio.sfx.onCue`, every chapter
  change plays `onChapter`, and a scene type can name its own sound for a prop (the stamp thuds, a map route
  whooshes). Sounds closer than 5 frames are thinned out.
- **Special moments** are the storyboard's: a scene may carry `"sfx": [{ "sound": "ding", "at": "năm 1913" }]`.
- `vedee render` prints the final mix's loudness and true peak. A peak above −1 dBFS goes through a limiter (`alimiter`,
  picture copied as it is) before the video is recorded, so the approved file never clips (Q8).

## Picture effects

Layers in `core/renderer/vfx.tsx` and `core/renderer/marks.tsx`, listed in the scene catalog so the storyboard
phase can use them:

- **Transitions** between scenes: `cut`, `fade`, `zoom`, `push-left`, `push-up`, `wipe` (10 frames, quick
  ease-out; the outgoing scene fades out under the incoming one), and two special ones, `iris` and `paper-tear`
  (18 frames, eased in and out; the outgoing scene stays whole until covered). Law L-008 (check `calm-motion`):
  transitions should go almost unnoticed, so a special one is never a direction's default and at most one scene
  of a video may use it. Page turns, slats, whip pans and clock wipes were tried and removed for making videos
  hard to watch. Frame counts are in the catalog (`transitionFrames`). `vedee check` requires a scene to last at
  least three times its transition; the direction may not reuse another project's pair of transitions; and the
  director's review sees every scene that arrives with a moving transition halfway through it. Defaults in `channel.json`
  (`vfx.transition.scene` / `.chapter`), overridden by the direction; a scene can set its own `"transition"`.
  The voice is never touched: captions and sounds are a separate layer.
- **Focus**: a scene may carry `"focus": { "target": "center", "zoom": 1.5, "at": "cái nồi" }`: on the cue, the
  camera closes in on that point (an effect target) to 1.2–2 times over about a second, then holds, in place of
  the scene's slow camera move. The approach is paced by GSAP's ExpoScaleEase, used as a plain ease function. At
  most two per video (law L-008, check `calm-motion`). The scene's title does not zoom with it: it is scaled back
  about the same point (`CameraContext`), since a frame-wide title pushed in would run off both edges.
- **Map scene**: an icon placed on a marker's pin or name is moved to the marker's lower right, and a route is
  drawn faster when needed so it reaches its marker by the scene's last spoken word.
- **Camera**: a slow move across each scene (`push-in`, `pull-out`, `drift-left`, `drift-right`, `none`), scaling
  it by at most L-008's `cameraScale` (5%). `vfx.motion: "auto"` alternates push-in and pull-out; a scene can set
  `"motion"`.
- **Camera bounds** (`core/renderer/camera.ts`, law L-008; nước mắm hook-s1, 29/11/2026): a scene states where its
  named pictures and title lines sit at rest, from its props, and neither the slow move nor a focus zooms or moves
  so far that any of those boxes leaves the safe area (24 px from the sides and top, above the captions). A focus can
  therefore close in less than it asked for. One pass, no measuring, so a frame stays a function of its number.
- **Overlay effects** on a cue: `"effects": [{ "type": "sparkle", "target": "center", "at": "di sản" }]` with
  types `steam`, `sparkle`, `burst`, `spotlight`, `shake` and targets `center`, `left`, `right`, `top`.
  A scene type can have an automatic one (a stamp landing shakes the frame).
- **Marks** on a text, drawn by hand as a phrase is spoken (`@remotion/rough-notation`):
  `"marks": [{ "target": "chips.0.text", "style": "highlight", "at": "di sản" }]` with styles `circle`,
  `underline`, `highlight`, `strike`, `box`. Each scene type lists in the catalog which of its texts can be
  marked and what kind of text each is; a kind allows only the styles that read well on it (no box on a chip,
  which is a box already). `vedee check` (check `marks`) enforces that, a cue spoken after the text appears,
  and at most 2 marks a scene and 6 a video. The direction sets how rough the strokes are
  (`motion.markRoughness`) and checks that ink stays readable on a highlight.
- **Finish**: still paper grain over everything (`vfx.grain`, 0 to turn off), and optionally a paper texture
  drawn by a WebGL shader (`@remotion/effects` `paper`), multiplied over the whole frame: the direction's
  `motion.paper` gives its kind (`paper`: fine fibres and a few folds; `crumpled`: creases and folds) and amount
  (0 to 0.4), and the pattern is seeded from the project id. The direction check makes sure captions keep a
  contrast of 7 where the texture is darkest. The shader runs **once per project**: `vedee paper` (called by
  `render`, `cover` and `studio` when needed) draws the sheet with `--gl=${VEDEE_GL:-swangle}` into
  `media/paper-<kind>-<seed>.png`, which is kept with the project like its voice and is part of the render's
  fingerprint. The video multiplies that picture over each frame and needs no WebGL. Running the shader on every
  frame was tried first: with software WebGL (all this machine has) it rendered 58% slower and did not give the
  same pixels twice.

- **Feel**: the direction's `motion.feel` sets how labels, stamps, illustrations and popping titles arrive:
  `smooth` (a quick spring with a slight overshoot, as before), `bouncy`, `snappy` or `soft` (`wobbly` was removed
  under law L-008: it shook the frame). Each is an
  ease curve made with GSAP's CustomEase or CustomBounce (`core/renderer/gsap/feel.ts`) and used as a plain
  function in Remotion's `interpolate()` by `pop()`, with its own length. `smooth` keeps the original curve
  exactly, so earlier videos render the same.
- **Title styles**: the direction's `motion.titleStyle` sets how large titles and words come in: `pop` (whole, as
  before), `rise-words` or `rise-lines` (each line rises from behind a mask; letter-by-letter styles were removed
  under law L-008 as too busy to read). `rise-lines` measures its lines with `@remotion/layout-utils`, because
  SplitText's line detection splits a centred title one word per line inside a Remotion render. `rise-words` uses
  GSAP's SplitText on a paused GSAP timeline that Remotion seeks to each frame (`@remotion/gsap`), in
  `core/renderer/gsap/`, the only place GSAP may be imported. A word keeps its Vietnamese diacritics in NFC and
  NFD text alike. A title with a hand-drawn mark always pops. Remotion does not officially support GSAP plugins,
  so `npm run test:render` renders it and fails unless each frame is identical on repeat and in a parallel
  render, and the titles move.
- **Drawing on**: with the direction's `motion.drawOn`, each illustration is drawn as it appears: its outlines
  traced one after another with `evolvePath` (`@remotion/paths`), back to front in the order of the SVG, each
  shape's fill coming in once its outline is half drawn (`core/renderer/draw.ts`); lineup arrows are traced from
  tail to head. Only an illustrator's SVG art is drawn on. Code-drawn art, the channel's map above all, always
  shows whole, so the country is never seen without its archipelagos (L-001), not even for a frame.

Anything random (sparkle positions, confetti, the strokes of a mark) is seeded from the scene id, so renders
stay identical.

## Scenes and checks

Scenes: core has `versus`, `stamp`, `spot`, `callouts`, `lineup`, `balance`, `poll`, and the figure scenes
`stat` (one figure, its digits rolling into place like an odometer's) and `compare` (2–4 bars; a bar can show
the earlier figure as a dashed ghost it grows past or falls short of, and its change in percent as a green or red
pill, which must agree with the two figures), and `journey` (an illustration travels along a drawn
path from a start to an end: GSAP MotionPath, in `core/renderer/gsap/`; symbolic roads only, real places go on
the map scene), `units` (a unit chart, e.g. 13 of 40 shops: one mark per unit coming in from the centre, ordered
by GSAP's `utils.distribute`, then the counted ones turning to the accent; both figures held to law L-002) and
`morph` (one silhouette becomes another with GSAP MorphSVG; both illustrations must be single-path silhouettes,
check `morph-silhouette`, asked of the illustrator and checked as the art is drawn and in `vedee check`; at most
one per video); `map` is core's own (the map of Vietnam, law L-001). A channel adds scenes through its `index` and
`catalog.json`, and the storyboard phase can then pick them. A project adds what only it needs (a scene it pilots,
such as a `tableau`) through its own `index` and `projects/<id>/catalog.json`, which only adds names: the map's
names stay core's (check `core-map`).

Figures on screen are held to law L-002 (check `numbers-from-claims`): the catalog lists, under `figures`, each
number property of a scene and the property naming the claim it comes from. The claim must be one the editor
confirmed and one the scene's beats cite, and the number (times its `scale`: nghìn, triệu, tỷ) must appear in
that claim and in the scene's narration, read the Vietnamese way ("1.234,5", "1,2 triệu", "70%"). Figures are
written `vi-VN`; a bare year is written as it is and not counted.

The same law holds every number written in a scene's titles and labels (check `numbers-in-text`): each string prop
that is drawn (not a cue, an art name or a claim id) is read for numbers, and each must be in a claim the scene's
beats cite and in the scene's narration ("2 xu – 5 xu" under narration that says "vài xu" fails).

Law L-004 (check `font-glyphs`): every text on screen (scene titles and labels, chapter labels and questions,
captions) uses only characters the channel font draws. The font is the `.ttf` or `.otf` file the channel's
`index.ts` imports as `fontUrl`; its character map (`cmap`) is read by `core/pipeline/glyphs.mjs`. A channel that
loads no font file of its own is not checked; one that loads another format (`.woff2`) is refused until it gives
the `.ttf` or `.otf` of the same font.

Law L-002 (check `certainty-from-verdict`): a claim the editor confirmed only in part (`partly`) or could not check
(`unverified`) is never said firmly. The hook never cites one, and a beat that cites one carries a hedge from `HEDGES`
in `core/renderer/hedges.mjs`, the one table the checks and the renderer share ("khoảng", "có lẽ", "được cho là",
"tương truyền"…, matched as whole words). On screen (owner's decision, 29/11/2026, after nước mắm c03-s2):

- A text that shows a number names the fact it comes from with `claim`, on its own object or the scene's (check
  `text-claims`): a fact the editor confirmed, cited by one of the scene's beats, that states the number, which the
  scene's narration also says.
- The agent never types a hedge. For a `partly` fact the renderer puts one in front of the first number
  (`hedgeStoryboard`, structural check `claim-hedge`): "Một năm" is drawn "Khoảng một năm", a bare year gets
  "khoảng năm"; a text already hedged there is left alone.
- An `unverified` fact is never shown as a number, nothing from a `partly` fact is shown in the opening scene, and a
  figure of a `stat`, `compare` or `units` scene still comes only from a fully confirmed fact. A number in a title or
  label that names no `claim` passes only when a fully confirmed claim the scene cites states it.

Law L-005 (checks `layout` and `text-halo`): large text (titles, the unit chart's figure) carries a halo of the
paper colour, `textHalo` in `core/renderer/scenes/parts.tsx`, so a chapter's backdrop fades out before it reaches
the letters (structural check: the title draws through it). Before every render, `vedee layout <project>` stages each scene alone in a browser (the
`Layout` composition) and measures it at its checkpoints ([ADR 0006](../adr/0006-layout-checkpoints.md)): where
each animation it reported ends, along each motion, and where it has settled. `core/pipeline/layout.mjs` then fails a
text covered by an illustration or decoration drawn over it, two texts overlapping, letters within 24 px of the
frame's edge, a title of 24 characters or fewer on two lines (or any title on three), and anything still appearing
at the cut. A fault counts when the settled frame shows it or it lasts over two checkpoints, since an early
checkpoint can catch other elements still arriving. The measurements are kept in `work/layout.json`; a project made
before 28/11/2026 is only warned.

`core/pipeline/scene-catalog.json` (plus a channel's `catalog.json`) describes every scene: what it is for and
the JSON Schema of its props. The storyboard phase can only pick from the catalog, and `vedee check` validates
props against it. A new scene is not usable by the pipeline until it is in a catalog.

Illustrations are either code (registered in a project's or channel's `index`) or `.svg` files in a project's
`art/` folder (viewBox `0 0 400 400`, no ids/text/links; registered by file name). Core scenes place every
illustration by the centre of a 400×400 box.

## Upgrading to Remotion 5.0

Remotion 5.0 changes some defaults. What Vedee does about each:

- **Colour space** becomes `bt709` by default. `remotion.config.ts` pins `Config.setColorSpace("default")`, what
  Vedee has always rendered with, so an upgrade does not change any video's colours. Moving to `bt709` is a
  deliberate change of its own: every re-rendered video would differ.
- **`--gl`** becomes `angle` by default. Videos use no WebGL (the paper sheet is drawn once with an explicit
  `--gl`), but the setting can change how Chrome draws a frame: after upgrading, render the stills of an existing
  project and compare them with the previous version, and run `npm run test:render`.
- **`inputProps`** becomes required for `selectComposition()` and `getCompositions()`; the render test passes it.
- `@remotion/light-leaks` and `@remotion/starburst` are no longer published; Vedee uses neither.
- Upgrade with `npm run upgrade` (`remotion upgrade`), then the full routine in `CLAUDE.md`: `tsc`, `eslint`,
  `npm test`, `npm run test:render`, `vedee check` for each project.
