# Vedee

Storyboard-driven explainer videos: Remotion (visuals) + VieNeu TTS (voice).

Project vocabulary (Vietnamese): [glossary.md](glossary.md).

## Bắt đầu nhanh

Vedee là một công cụ dòng lệnh: bạn đưa một từ khoá, nó nghiên cứu, viết kịch bản, vẽ minh hoạ, lồng tiếng và dựng
thành video dọc. Bạn chỉ duyệt hai lần: góc kể và video. Vedee theo giấy phép MIT (xem `LICENSE`); các thành phần bên thứ ba có giấy phép riêng, xem
[THIRD_PARTY.md](THIRD_PARTY.md).

Cần có: Node.js 20.19+, 22.13+ hoặc 24+, `ffmpeg`, Python 3 cho giọng đọc VieNeu, và Claude (đăng nhập Claude Code
bằng lệnh `claude`, hoặc đặt `ANTHROPIC_API_KEY`).

1. Tạo thư mục làm việc và cài Vedee vào đó. Trong giai đoạn thử và xây (đến khi vào sản xuất) Vedee không có tag:
   cài theo một commit của `main` (`<sha>` là mã commit, ví dụ lấy từ trang commit trên GitHub):

   ```bash
   mkdir my-channel && cd my-channel && npm init -y
   npm install github:vedee-lab/vedee#<sha>
   ```

   Muốn lên một commit mới hơn thì chạy lại đúng lệnh đó với sha mới. Chỉ sửa sha trong `package.json` rồi chạy
   `npm install` thì **không** đủ: npm giữ commit cũ đã ghi trong `package-lock.json` và không cập nhật lockfile
   (#173). Khi đã vào sản xuất, `#<sha>` được thay bằng một tag (`#v0.2.53`), cùng cách cài.

2. Cài giọng đọc (một lần), trong thư mục làm việc:

   ```bash
   python3 -m venv .venv && .venv/bin/pip install -r node_modules/vedee/core/pipeline/requirements.txt
   ```

   Trên Windows (PowerShell), Python của venv nằm trong `Scripts\`; Vedee tự tìm ở đó:

   ```powershell
   py -m venv .venv; .venv\Scripts\pip install -r node_modules\vedee\core\pipeline\requirements.txt
   ```

   Workspace có `.gitattributes` để mọi máy lấy file với xuống dòng LF: lock so dấu vân tay theo từng byte, nên
   một bản checkout CRLF (Windows với `core.autocrlf=true`) sẽ trông như đã sửa. Workspace tạo bằng bản Vedee cũ
   hơn thì chép `.gitattributes` từ `node_modules/vedee/core/workspace/template/gitattributes`.

3. Tạo kênh từ kênh mẫu, rồi sửa `channels/<id>/channel.json` (tên, người xem, giọng văn, màu):

   ```bash
   npx vedee init . --channel my-channel --name "Kênh của tôi"
   ```

4. Làm video đầu tiên. `vedee run` chạy tới khi cần bạn duyệt, và in ra lệnh duyệt tiếp theo:

   ```bash
   npx vedee new "cà phê muối"
   npx vedee run <project>
   ```

Thử toàn bộ quy trình mà không tốn lượt gọi Claude: đặt `VEDEE_LLM_FIXTURES=node_modules/vedee/core/pipeline/test-fixtures`
trước các lệnh trên (nội dung là dữ liệu giả, chỉ để xem máy chạy). Luật nền và bản đồ Việt Nam đi cùng Vedee: mọi
hình thể hiện toàn bộ Việt Nam đều có Hoàng Sa và Trường Sa, và không kênh nào bỏ được luật này.

Windows: viết, xem thử, `vedee check` và `vedee lint` chạy được trên Windows; video phát hành dựng trên Linux hoặc WSL2, xem [docs/guide/windows-wsl2.md](docs/guide/windows-wsl2.md).

The rest of this file is a map for whoever develops Vedee; the details are in [docs/](docs/README.md).

## Three layers

| Layer | Folder | Holds | Changes |
|---|---|---|---|
| **Core** | `core/` | pipeline phases, renderer, captions, voice-driven timing, generic scenes, schemas, the `vedee` command | rarely, versioned in `core/VERSION` |
| **Channel** | `channels/<id>/` | brand kit: colours, font, voice, format, pacing, shared art and scenes | when the channel's identity changes |
| **Project** | `projects/<id>/` | one video: its data files, its own art and scenes, generated media, output | one folder per video |

Rules:

1. Dependencies point one way: project → channel → core. Core never names a topic, with one exception: the map of
   Vietnam (`core/renderer/vietnam/`, the `map` scene and the `vietnam` art), so that every channel draws the
   country the one permitted way (law L-001).
2. Channels and projects import only from `@vedee/core` (`core/renderer/kit.ts`), React and Remotion, and never a map
   library (law L-001). `vedee check` refuses a render otherwise, and `vedee lint` runs ESLint and TypeScript
   over a workspace's channels and projects with these rules (`core/workspace/`), wherever the workspace is.
   Scenes animate only through Vedee's timing (`tween`, `pop`, `ease`, `drawIn`, and `span` for a GSAP timeline or a
   swing): each reports the frames it animates over, which is where the layout check measures (ADR 0006). ESLint
   refuses a bare Remotion `interpolate()` in core's scenes and in a workspace's channels and projects.
   Every text, illustration and decoration a scene draws carries `data-box` (`text`, `art`, `decor`): the
   `Layout` composition (`core/renderer/layout.tsx`) stages one scene alone at a frame and reports, on the browser
   console, its spans and the box of each of them, for the layout check.
3. A project plugs in through `index.tsx` (`scenes`, `art`). Nobody edits core for one video.
4. Promotion: used by two projects → move to the channel; used by two channels → move to core.
5. `project.json` records the core version it was made with; `vedee check` flags a mismatch.
6. Two roots (`core/pipeline/paths.mjs`): Vedee itself (`core/`, `remotion.config.ts`, `node_modules`) and the
   **workspace** holding `channels/`, `projects/`, `plan/`, `vedee.tools.json` and the `.vedee/` build folder.
   `VEDEE_WORKSPACE` names the workspace; without it, it is the folder the command runs in when Vedee is installed
   as a package (`npx vedee …`), and this folder in a checkout of Vedee, e.g.
   `VEDEE_WORKSPACE=~/my-channel npm run vedee -- status`.

```
core/
  cli/vedee.mjs         the command line (runs a command); cli/commands/ the commands, cli/shared.mjs what they share
  pipeline/phases.mjs   facade: laws' checks and CHECK_SINCE, re-exports phases/*.mjs (words, storyboard, direction, art, sound, review…); llm.mjs talks to Claude (CLI or API)
  pipeline/voice.py     VieNeu TTS + word timings
  renderer/             Remotion: Video shell, timing, chrome, registry, scenes/core.tsx
  schemas/              JSON Schemas for every data file
channels/vedee/
  channel.json          voice, format, pacing, theme, editorial profile, gates
  index.ts              registers the channel's scenes (map) and art
projects/2026-11-che-dau/   one video that went through all 12 phases (id: date + keyword without accents)
  project.json          channel, core version, status of every phase, the angle picked at gate 1
  project.lock.json     fingerprints: what each phase was built from, what was approved
  1-brief.json          phase 1 brief            (strategist)
  2-angles.json         phase 2 angles           (strategist; gate 1: you pick one)
  3-research.json       phase 3 research         (researcher)
  3-verification.json   phase 4 verification     (editor)
  4-script.json         phase 5 script           (writer; editor accepts; no owner gate)
  owner-notes.json      what you asked research to also answer when you returned the script (optional)
  5-direction.json      phase 6 direction        (director)
  6-storyboard.json     phase 7 storyboard       (scene designer; director accepts in phase 12)
  6-art-brief.json      phase 7 art to draw      (scene designer)
  art/                  phase 8 illustrations, English kebab-case names, manifest.json (illustrators)
  music.json, sfx.json  phase 9 sound            (sound designer; synthesised into media/kit/)
  timeline.json         phase 7 voice durations + word timestamps (generated; never hand-edit)
  media/                phase 7 and 10: voice takes and sound kit: kept in git, the voice cannot be re-synthesised identically
  out/                  phase 11 video, post text, captions, cover: not in git, download after approval
  review.json           phase 12 director's review (gate 2: you approve the video)
  work/                 work orders and the leads' reviews, kept as the video's record
  index.tsx, scenes/    what only this video needs in code (usually just index.tsx)
plan/calendar.json      dated topics: { "date", "keyword", "channel"? }
```

One project folder, file by file and phase by phase, with who makes and accepts each file and what the lock
records: [docs/guide/project-anatomy.md](docs/guide/project-anatomy.md) (Vietnamese).

## The pipeline

| # | Phase | Writes | Who does it |
|---|---|---|---|
| 1 | `brief` | `1-brief.json` | **Strategist**: keyword → intent, audience, goal; open questions with assumed answers |
| 2 | `angle` | `2-angles.json` | **Strategist**: web scouting → 3–5 storytelling angles. **Gate: you pick one** |
| 3 | `research` | `3-research.json` | **Researcher**: questions → sources → claims → gaps → insights |
| 4 | `verify` | `3-verification.json` | **Editor**: opens every source and gives each claim a verdict (supported, partly, unsupported, unverified) |
| 5 | `script` | `4-script.json` | **Writer**, then the editor reads the draft against the confirmed claims and returns beats (at most twice). No owner gate (ADR 0019); to make the video also answer something, `vedee research <id> --note "<topic>"` (kept in `owner-notes.json`, read on every research round), then `vedee run` |
| 6 | `direction` | `5-direction.json` | **Director**: this video's own concept, palette, stage, drawing style, motion, music and sound briefs, and the criteria it will accept work on |
| 7 | `voice` | `timeline.json`, `media/audio/` | VieNeu TTS, one take per chapter, + caption word timings. **Gate: you hear the voice** (`out/voice-sheet.html`) before anything is drawn; `vedee voice <id> --say "Oxford=Óc-phợt"` corrects a word in the channel's dictionary |
| 8 | `storyboard` | `6-storyboard.json`, `6-art-brief.json` | **Scene designer**: which scene shows each beat; lists illustrations to make |
| 9 | `art` | `art/*.svg`, `art/*.png` | **Illustrators**, in parallel batches; then the director looks at a sheet of the results and returns what is not right (at most twice) |
| 10 | `sound` | `music.json`, `sfx.json`, `media/kit/` | **Sound**: one agent writes the music bed's notes and the effects' settings; a synthesiser plays them |
| 11 | `render` | `out/<id>.mp4`, `out/<id>.publish.txt`, `out/<id>.srt` | Video, post text, and a caption file with the phrases the video shows |
| 12 | `review` | `review.json`, `out/<id>.cover.png` | The director watches one frame per scene, returns blockers to the scene designer or illustrators, re-renders and watches once more, and picks the scene for the cover (rendered without captions; `vedee cover <id> [scene]` renders another). Blockers still open after that stop the phase at `failed`. **Gate: you approve the video**, which opens only on a render the director watched and accepted |

The one-page structural summary is [blueprint.md](blueprint.md).

After `direction` the voice is recorded and waits for you (ADR 0037). Then two lines of work run at the same time: `storyboard → art` and `sound`.

Two leads (editor and director) and one loop (assign, make, machine check, lead's review) run every creative item; nothing in the loop waits for a person, and you approve three gates: the angle, the voice and the finished video (the script has no gate of its own: the editor and the machine checks answer for it, and the video gate refuses a script that still has problems, ADR 0019). Details, how a channel and a project share decisions, and the four data layers: [docs/reference/pipeline.md](docs/reference/pipeline.md).

## Laws

Laws are the memory of serious mistakes: each has a rule, a reason, the phases it applies to, the incident it came from and the name of its machine check if it has one. Nine base laws (L-001 to L-009, `core/laws.json`) hold for every channel and a channel cannot drop them; a channel adds its own from L-101 (`channels/<id>/laws.json`, `vedee law add`). `vedee law list` shows both. How they are enforced: [docs/reference/laws.md](docs/reference/laws.md).

## Raster images

Vedee does not paint raster pictures itself: the `art` phase uses the first image tool in `vedee.tools.json` that is installed, or accepts pictures handed in with `vedee submit`, and falls back to vector. Set-up and checks: [docs/reference/raster-images.md](docs/reference/raster-images.md).

## A new workspace

`vedee init <folder> [--channel <id>] [--name "<name>"]` makes a workspace for a new channel, outside this
repository if you like:

- `channels/<id>/` from the template (`core/workspace/template`): a neutral palette and editorial profile to
  rewrite, the Lexend font (SIL Open Font License), a sound kit synthesised from code by `soundkit.py`, and an
  empty list of channel laws to extend (the brand rules are base laws now);
- empty `projects/` and `plan/`, and a `.gitignore` for the build folder and rendered videos.

The new `channel.json` holds only what makes the channel its own: `id`, `name`, `editorial` and `theme`. Every
other setting (format, pacing, voices, speech, gates, captions, audio, effects) comes from Vedee's base,
`core/channel-defaults.json`, until the channel sets it: Vedee paints channel.json over the base (objects key by
key; arrays and plain values replace) and checks the result against the schema on every project command. A
default Vedee adds or improves later then reaches every channel that did not set it. `vedee channel show` prints
the settings a channel works with; `vedee channel trim` rewrites a channel.json made before 0.2.18 to only what
differs from the base, without changing a setting (the fingerprints in `project.lock.json` stay the same).

Base laws and the map of Vietnam are not copied: they come with Vedee. Work in it with `VEDEE_WORKSPACE`:

```bash
npm run vedee -- init ~/my-channel --channel my-channel --name "Kênh của tôi"
VEDEE_WORKSPACE=~/my-channel npm run vedee -- new "cà phê muối"
```

## Commands

```bash
npm install
python3 -m venv .venv && .venv/bin/pip install -r core/pipeline/requirements.txt
claude            # log in once (subscription); or: export ANTHROPIC_API_KEY=... on a server

npm run vedee -- new "phở"                       # create a project folder
npm run vedee -- run <project>                   # advance until done, a failed check, or a gate
npm run vedee -- show <project> angle            # what gate 1 asks
npm run vedee -- approve <project> angle --pick a2
npm run vedee -- show <project> script           # the script, to read
npm run vedee -- editor <project>                # the editor's reading of the current script
npm run vedee -- show <project> direction        # this video's concept, palette, music
npm run vedee -- show <project> art              # HTML sheet of the generated illustrations
npm run vedee -- tools                           # Claude backend and image tool on this machine
npm run vedee -- doctor [--json] [--probe]       # what this machine has, the way around what is missing, model providers
npm run vedee -- next <project> [--json]         # the work the project waits for, as work orders any agent can follow
npm run vedee -- show <project> review           # the director's notes on the finished video
npm run vedee -- render <project> --draft          # a quick half-size look, out/<id>.draft.mp4; changes no phase
npm run vedee -- approve <project> video           # only a render the director accepted; else --force --reason "<why>"
npm run vedee -- redo <project> <phase>          # reset a phase and everything after it
npm run vedee -- resolve <project> direction     # keep the direction after the script was reworded (checked against it)
npm run vedee -- resolve <project> storyboard    # after mending by hand the scenes the director returned
npm run vedee -- storyboard <project> --note "<note>"  # your note for the storyboard ("c01-s1: dùng tableau"); applied however the phase runs
npm run vedee -- migrate <project>               # move a project made for an older core release to this one
npm run vedee -- status
npm run vedee -- lint                            # ESLint + TypeScript over the workspace's channels and projects
npm run vedee -- plan tick                       # scheduler entry point: create due projects, advance all
```

Single phases: `brief [--ask]`, `angle`, `research [--note]`, `verify`, `script`, `direction`, `storyboard [--note]`, `art`, `sound`, `review`, `voice [--say] [--force [<chapter>]]`, `check`, `render`, `studio`.

Test the flow without the API: `VEDEE_LLM_FIXTURES=core/pipeline/test-fixtures npm run vedee -- run <project>`.

Host mode ([docs/plan/host-mode.md](docs/plan/host-mode.md)): with `VEDEE_LLM=host`, or `"llm": "host"` in the workspace's
`vedee.tools.json`, the agent driving Vedee answers every ask itself. An ask it has not answered becomes a ticket,
`projects/<id>/work/asks/<ticket>.json`, and its line of work waits (the phase shows `waiting`, not failed).
`vedee next <project> --json` lists the tickets under `orders` (those with `handIn.via: "answer"`), each with what it `expects`; `vedee answer <project>
<ticket> <file> --provider <name> --model <name>` hands one in (the JSON the schema asks for; for an ask that searched,
`{ "text", "urls" }` with the pages actually opened), checked before anything is written; the next `vedee run` replays
it. Only one `vedee` works on a project at a time (`work/.running`); reading commands and `answer` take no lock, so
subagents can answer side by side. `npm run test:e2e` runs the whole pipeline this way, with a fake host answering
from the test fixtures.

Vedee keeps what is made and whether it passes; model providers (Anthropic, Antigravity, or the agent driving Vedee) decide how.
`doctor` lists each provider with its access (subscription or API), interface and the capabilities a probe has
verified on this machine (`--probe [<provider>]` runs the probes; nothing is called without it); `next` gives any
agent the work a project waits for. See [docs/plan/providers.md](docs/plan/providers.md) for the registry and the router
([ADR 0008](docs/adr/0008-provider-registry-and-router.md)), and [docs/guide/provider-guide.md](docs/guide/provider-guide.md)
for the guide an agent follows to hand work in (it ships with Vedee, and `vedee next --json` gives its path).

## Renderer

Stage tiers, sound, transitions, camera, marks, motion feels, the scene library and the checks on figures and text: [docs/reference/renderer.md](docs/reference/renderer.md). Every frame is a pure function of its number: [docs/reference/reproducibility.md](docs/reference/reproducibility.md).

## Releasing

Trial and build (owner's decision 30/11/2026, [ADR 0013](docs/adr/0013-vedee-lean.md)): versioning is suspended (`core/production.json`, `"enforceVersioning": false`), there are no tags, each piece of work raises `core/VERSION` once with `npm run bump`, and the studio pins a commit of `main`. How releasing works in production: [docs/reference/releasing.md](docs/reference/releasing.md).

## Tests

- `npm test` runs every `core/tests/**/*.test.mjs` with node's own test runner (several minutes; some cases render).
  In `core/tests/checks.test.mjs` every machine check that enforces a law (numbers-from-claims, numbers-in-text,
  text-claims, claim-hedge, font-glyphs, certainty-from-verdict, marks, calm-motion, morph-silhouette, focus,
  journeys, the direction checks) gets cases that must pass and cases that must fail, plus the reading of Vietnamese
  numbers. Each check
  was broken on purpose once to confirm a test catches it. A new or changed check gets its cases in the same
  change.
- `npm test` also checks the base and channel laws (`laws.test.mjs`), the import rules (`imports.test.mjs`), that
  the core version names the renderer when versioning is enforced (`version.test.mjs`, `core/production.json`) and that the template channel is valid
  (`template.test.mjs`).
- `npm run test:e2e` (about 3 min, needs the Python voice) does what a new user does without Claude: `vedee init`
  a workspace in a temporary folder, a project, the whole pipeline on the test fixtures with the angle gate
  approved, a rendered video, `vedee check` and `vedee lint`. Run it after changing the CLI, the template or how
  the workspace is read.
- `npm run test:render` (several minutes) renders everything GSAP animates and a poll fading in under a rising title
  (`core/tests/outro.tsx`), and fails unless each frame is identical on repeat and in a parallel render, moves,
  and is drawn in one compositor layer (counted through Chrome's DevTools protocol). It also renders a whole
  `VedeeVideo` (`core/tests/full-video.tsx`: two chapters, transitions, the camera moving), at full size as videos
  are rendered. It runs on Ubuntu only: videos for release are rendered on Linux (Ubuntu, or WSL2 on a Windows PC),
  because Chrome on Windows drew the same frame differently from one render to the next (owner's decision O17). Run it after touching `core/renderer/` or upgrading
  Remotion or GSAP.

## Not built yet

- The `api` backend has not been run live yet (the `cli` backend has).

What comes next, and in what order, is in [docs/plan/roadmap.md](docs/plan/roadmap.md) (in Vietnamese); the direction behind
it is in [docs/plan/vision.md](docs/plan/vision.md), and every document is listed in [docs/README.md](docs/README.md).

## License

Vedee is released under the [MIT License](LICENSE). Its dependencies keep their own licenses, and MIT does not
cover them; the list, with what each asks of you, is in [THIRD_PARTY.md](THIRD_PARTY.md).

Remotion, which draws every frame, has its own license: free for individuals and for companies of up to 3 people;
a larger company must buy a Remotion company license before rendering videos with Vedee. GSAP (free under
Webflow's "Standard No Charge" license, not open source), VieNeu (Apache-2.0) and the Lexend font (SIL OFL) also
keep theirs. Read THIRD_PARTY.md before you use Vedee for a company.

## Credits

Map outline, far islands and the entities of Hoàng Sa and Trường Sa: Natural Earth (public domain), plus published island coordinates (`core/renderer/vietnam/islets-geo.ts`). Font: Lexend (OFL).
