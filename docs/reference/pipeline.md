# Pipeline: vai, vòng làm việc, dữ liệu

Chi tiết của 12 pha (bảng ở [README.md](../../README.md)), hai người dẫn, cách kênh và dự án chia nhau quyết định, và bốn lớp dữ liệu. Cấu trúc trên một trang: [blueprint.md](../../blueprint.md).

## Two leads, one loop

Eight agent roles, in two halves that mirror each other. Each half has one lead that hands out the work and
accepts it, so whoever writes the criteria also judges by them:

| Half | Lead (assigns and accepts) | Makers |
|---|---|---|
| Words | **Editor**: checks claims against their sources, accepts the script | strategist, researcher, writer |
| Picture and sound | **Director**: sets the direction and criteria, accepts illustrations and the video | scene designer, illustrators, sound |

An agent never accepts its own work. A claim the editor finds unsupported cannot be used in a script
(`vedee check` rejects it); "partly" and "unverified" verdicts travel to the writer with the claim.

Every creative item goes through the same loop:

1. **Assign**: a work order with the role, the deliverable, why it is needed, and what it will be judged on
   (standing criteria per role plus the director's own for this video, `acceptance` in `5-direction.json`).
2. **Make**: one specialist, one job, with only the context that job needs.
3. **Machine check**: schemas, laws, contrast, cues.
4. **The lead's review**: the editor opens the sources and reads the script; the director looks at a rendered
   sheet of the illustrations after `art` and at one frame per scene of the finished video in `review`. Only
   defects are returned, with a note the maker can act on; taste is not.

Work is returned at most twice; after that the lead accepts what stands and the open notes are kept
(`work/*.json`, `review.json`). **Nothing in this loop waits for a person.** You approve three gates: the
angle, the script, the video. At the video gate, `vedee show <project> review` prints the director's notes.

The director does not accept a video with a blocker still open, whoever would have to fix it. A blocker no maker
can reach (the renderer's own code draws it wrong) is marked `fix: "code"`: it is not returned, but it stays open,
the review phase notes it, and the video gate says plainly that the director has not accepted the video. With
`gates.video: "auto"` there is no person to decide, so such a video fails the review phase instead of passing.
`vedee run` exits with an error when a phase it ran failed, so a scheduler cannot take a broken run for one waiting
at a gate; a failure left from an earlier run, beyond the gate where this one stopped, is not reported again.

`vedee metrics <project>` reports, without blocking, how much the picture changes: the longest stretch with no visual
event (a new scene, something starting to appear or move), events per minute, motions and the share of each scene type,
from the layout measurements (`work/metrics.json`, Q+3).
The director watches the video as sheets of frames (`vedee frames <project>` makes them): one frame per scene at
720 px wide, the moving transitions halfway, and for every scene with three checkpoints or more (Q1) a strip of its
frames at each step, so a fault that lasts only a moment is seen too (Q+2).

Faults in Vedee's own code find their way back (Q4). The review writes each video's open `fix: "code"` notes to
`work/core-issues.json`, each with its kind (`codeKind`, given by the director, or read from the note for older
reviews: `backdrop-over-text`, `art-over-text`, `text-clipped`, `text-size`, `contrast`, `map-label`, `transition`,
`other`) and the frame of its scene from the rendered video (`work/core-issues/<scene>.png`). `vedee status` shows
how many each video has; `vedee issues` lists them all and names as a task for Vedee every kind of fault open in two
videos or more (`--write` rewrites the files from each review).

Sound is the exception: no agent can listen, so music and effects are judged only by measurements, and your ear
at the video gate.
## Same structure, different video

A channel fixes the **brand**: its narrators, language and tone, format, the hook → chapters → closing-question
structure, caption legibility, the chapter label and question pill, sourcing rules, and its laws
(`laws.json`). Everything else is decided **per project** by the art director from the topic itself:

| Fixed by the channel | Decided per project (`5-direction.json`) |
|---|---|
| the narrators to choose from (`voices`, one per region), pacing, captions | which narrator reads this video (`voice`): the accent of the region the story lives in |
| | palette (8 colours by role) |
| format and safe areas | background texture, backdrops, ambience |
| structure and gates | illustration style |
| laws, loudness | transitions, camera, grain |
| scene library | music (the composer writes the actual notes) and the material of the sound effects |

- Each specialist gets only the laws that apply to it, the direction and its own slice of work. No agent reads another
  project's output.
- The art director is the one exception, and in reverse: it is shown the directions already used on the channel
  as a list of what **not** to repeat, and a machine check rejects a palette too close to an earlier one.
- Brand limits are checked by machine, not left to taste: contrast of text on every surface it sits on, valid
  transition and motion names, grain range.
- The channel's own theme, sound kit and `vfx` settings are now only the fallback for a project without a
  direction (one whose files were written by hand rather than by the pipeline).

## Four data layers, one spine

| Layer | File | Owns | Written by |
|---|---|---|---|
| Constants | `core/channel-defaults.json`, under `channels/<id>/channel.json` | format, default voice and allowed `voices`, pauses, caption mode, pronunciations, theme, gates: Vedee's base, then what the channel changes | Vedee, then you |
| Editorial | `4-script.json` | chapters → beats: `text` (caption), `say` (voice, when different), `highlights`, `breath`, `claimIds`; `publish`; `pronunciations` | script phase, approved by you |
| Presentation | `6-storyboard.json` | scenes: which beat ids each covers, scene `type` + `props`, cues | storyboard phase |
| Measured | `timeline.json` | one narration take per chapter; caption word times per beat | voice step, never by hand |

The **beat id** is the spine: claims, captions, scenes, cues and timings all point at beats, and nothing is
linked by copying text.

- Chapters, their order, labels and questions come from the script. A storyboard scene covers consecutive beats
  of one chapter; every beat is covered exactly once.
- Anything in a scene's `props` with `"at": "some words"` appears when those words of the caption text are
  spoken (`"tô#2"` = second occurrence). A cue that is not in the scene's beats fails the check.
- The voice reads `say` (or `text` with the pronunciation dictionary applied); the caption shows `text`. So
  "năm 1913" is on screen while "năm một chín một ba" is spoken, and "1913" stays lit for that whole span.
- The video length is whatever the narration takes add up to; nothing is timed by hand.
