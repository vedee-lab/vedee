# Vedee

Storyboard-driven explainer videos: Remotion (visuals) + VieNeu TTS (voice).

Project vocabulary (Vietnamese): [glossary.md](glossary.md).

## Bắt đầu nhanh

Vedee là một công cụ dòng lệnh: bạn đưa một từ khoá, nó nghiên cứu, viết kịch bản, vẽ minh hoạ, lồng tiếng và dựng
thành video dọc. Bạn chỉ duyệt ba lần: góc kể, kịch bản, video. Vedee theo giấy phép MIT (xem `LICENSE`); các thành phần bên thứ ba có giấy phép riêng, xem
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

### Dựng video phát hành trên Windows (WSL2)

Video phát hành dựng trên Linux, vì Chrome trên Windows vẽ khung hình không giống nhau giữa các lần dựng (quyết
định O17). Trên máy Windows, Windows chỉ để viết, xem thử, `vedee check` và `vedee lint`; `vedee render` cho bản
phát hành chạy trong Ubuntu qua WSL2.

1. Bật WSL2 và cài Ubuntu (PowerShell chạy bằng quyền quản trị, rồi khởi động lại máy):

   ```powershell
   wsl --install -d Ubuntu
   ```

2. Trong Ubuntu, cài ffmpeg, Python và các thư viện Chrome cần để vẽ khung hình:

   ```bash
   sudo apt-get update
   sudo apt-get install -y ffmpeg python3 python3-venv git curl \
     libnss3 libdbus-1-3 libatk1.0-0 libasound2t64 libxrandr2 libxkbcommon0 libxfixes3 \
     libxcomposite1 libxdamage1 libgbm1 libcups2
   ```

   Ubuntu 22.04 gọi gói âm thanh là `libasound2`, không có đuôi `t64`.

3. Cài Node đúng phiên bản trong `package.json` (`engines`: 20.19+, 22.13+ hoặc 24+), ví dụ bằng nvm:

   ```bash
   curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.1/install.sh | bash
   source ~/.bashrc && nvm install 22
   ```

4. Đặt workspace (ví dụ vedee-studio) trong hệ file của Linux, như `~/vedee-studio`. Không đặt ở `/mnt/c`:
   đọc ghi qua ổ Windows chậm hơn nhiều lần và làm hỏng quyền file.

   ```bash
   git clone <địa chỉ vedee-studio> ~/vedee-studio && cd ~/vedee-studio
   git config core.autocrlf input
   npm ci
   ```

5. Cài giọng đọc VieNeu vào `.venv` của workspace (Vedee tự tìm ở đó; ở chỗ khác thì đặt `VEDEE_PYTHON` trỏ tới
   Python của venv):

   ```bash
   python3 -m venv .venv && .venv/bin/pip install -r node_modules/vedee/core/pipeline/requirements.txt
   ```

6. Chrome cho Remotion: lần dựng đầu tiên Remotion tự tải Chrome Headless Shell về, nên chỉ cần có mạng. Nếu
   dựng báo thiếu thư viện, quay lại bước 2.

7. Kiểm tra máy:

   ```bash
   npx vedee doctor
   ```

   `doctor` báo workspace, Claude, công cụ ảnh, Python có VieNeu, ffmpeg, mô hình giọng đọc và ổ đĩa trống. Nó không
   kiểm Chrome: lỗi Chrome chỉ hiện khi dựng. Đăng nhập Claude Code trong Ubuntu bằng `claude` (đăng nhập bên Windows
   không dùng được ở đây), hoặc đặt `ANTHROPIC_API_KEY`.

The rest of this file describes how Vedee works, for whoever develops it.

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
   The motion library (`MOTION_PRESETS` in `@vedee/core`, `core/renderer/fx/`; docs/animation.md, "Thư viện chuyển động (D)")
   holds the approved effects: follow-through, depth tint, ambient, cast shadow, parallax, squash-stretch, puff, trail, reflection.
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
  cli/vedee.mjs         the command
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
  4-script.json         phase 5 script           (writer; editor accepts; gate 2: you approve)
  owner-notes.json      what you asked research to also answer when you returned the script (optional)
  5-direction.json      phase 6 direction        (director)
  6-storyboard.json     phase 7 storyboard       (scene designer; director accepts in phase 12)
  6-art-brief.json      phase 7 art to draw      (scene designer)
  art/                  phase 8 illustrations, English kebab-case names, manifest.json (illustrators)
  music.json, sfx.json  phase 9 sound            (sound designer; synthesised into media/kit/)
  timeline.json         phase 10 voice durations + word timestamps (generated; never hand-edit)
  media/                phase 9-10 voice takes and sound kit: kept in git, the voice cannot be re-synthesised identically
  out/                  phase 11 video, post text, captions, cover: not in git, download after approval
  review.json           phase 12 director's review (gate 3: you approve the video)
  work/                 work orders and the leads' reviews, kept as the video's record
  index.tsx, scenes/    what only this video needs in code (usually just index.tsx)
plan/calendar.json      dated topics: { "date", "keyword", "channel"? }
```

One project folder, file by file and phase by phase, with who makes and accepts each file and what the lock
records: [docs/giai-phau-mot-du-an.md](docs/giai-phau-mot-du-an.md) (Vietnamese).

## The pipeline

| # | Phase | Writes | Who does it |
|---|---|---|---|
| 1 | `brief` | `1-brief.json` | **Strategist**: keyword → intent, audience, goal; open questions with assumed answers |
| 2 | `angle` | `2-angles.json` | **Strategist**: web scouting → 3–5 storytelling angles. **Gate: you pick one** |
| 3 | `research` | `3-research.json` | **Researcher**: questions → sources → claims → gaps → insights |
| 4 | `verify` | `3-verification.json` | **Editor**: opens every source and gives each claim a verdict (supported, partly, unsupported, unverified) |
| 5 | `script` | `4-script.json` | **Writer**, then the editor reads the draft against the confirmed claims and returns beats (at most twice). **Gate: you approve**, or return it with what the video must also answer: `vedee research <id> --note "<topic>"` (kept in `owner-notes.json`, read on every research round), then `vedee run` |
| 6 | `direction` | `5-direction.json` | **Director**: this video's own concept, palette, stage, drawing style, motion, music and sound briefs, and the criteria it will accept work on |
| 7 | `storyboard` | `6-storyboard.json`, `6-art-brief.json` | **Scene designer**: which scene shows each beat; lists illustrations to make |
| 8 | `art` | `art/*.svg`, `art/*.png` | **Illustrators**, in parallel batches; then the director looks at a sheet of the results and returns what is not right (at most twice) |
| 9 | `sound` | `music.json`, `sfx.json`, `media/kit/` | **Sound**: one agent writes the music bed's notes and the effects' settings; a synthesiser plays them |
| 10 | `voice` | `timeline.json`, `media/audio/` | VieNeu TTS, one take per chapter, + caption word timings |
| 11 | `render` | `out/<id>.mp4`, `out/<id>.publish.txt`, `out/<id>.srt` | Video, post text, and a caption file with the phrases the video shows |
| 12 | `review` | `review.json`, `out/<id>.cover.png` | The director watches one frame per scene, returns blockers to the scene designer or illustrators, re-renders and watches once more, and picks the scene for the cover (rendered without captions; `vedee cover <id> [scene]` renders another). Blockers still open after that stop the phase at `failed`. **Gate: you approve the video**, which opens only on a render the director watched and accepted |

The one-page structural summary is [blueprint.md](blueprint.md).

After `direction`, three lines of work run at the same time: `storyboard → art`, `sound`, and `voice`.

### Two leads, one loop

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

### The stage: background and backdrops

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

### Laws

Laws are the memory of serious mistakes. Each law has the rule, the reason, the phases it applies to, the incident
it came from, and the name of its machine check if it has one. Two layers:

- **Base laws**, `core/laws.json`: come with Vedee and hold for every channel; nine laws in three tiers (owner's decision, 29/11/2026; `docs/laws-v2.md` maps the old sixteen to the new nine, and each law's `merged` field lists its old ids). Tier 1, hard: L-001 `sovereignty` (the map of Vietnam, always with Hoàng Sa and Trường Sa, drawn only through Vedee's own map), L-002 `truth` (numbers and claims on screen are what the editor confirmed, said as firmly as they earned), L-003 `respect-legal` (nobody mocked, no real portraits, nothing copyrighted, no covert advertising). Tier 2, each with its numbers in `tolerance`: L-004 `readable` (contrast, caption zone, characters the channel font draws), L-005 `layout` (text over text, covers, margins, title lines), L-006 `timing` (everything has appeared before the cut), L-007 `sound` (the voice always heard). Tier 3, style guidance whose existing machine checks still block: L-008 `calm-motion`, L-009 `art` (one picture per thing, no text in pictures). A channel cannot drop or replace them; a
  channel law using a base law's id is refused. The numbers a check uses are the `tolerance` of its law, read by `core/pipeline/tolerance.mjs`: no check types its own threshold.
- **Channel laws**, `channels/<id>/laws.json`: the channel's own, from L-101 (the template channel has none; the brand rules it once had are L-003 and L-007).
  `vedee law add` writes here, numbered from L-101. `vedee law list` shows both.
- Ids: base laws are L-001 to L-009 and stay below L-100; a channel's laws start at L-101, so a new base law never
  takes the id of a law a channel already has. A channel that still has its own L-005 to L-008 (the old template's
  brand rules) must drop them when it upgrades: those ids are base laws now.


- Every agent a law applies to is told it, with the reason, on every run.
- Where a check exists it is the guarantee: `vedee check` and the storyboard phase reject a violation
  (the same illustration used for two different things in one scene; a callouts label that is not one of the
  `parts` its illustration was asked to show, check `art-parts-named`; an illustrator asked to draw a map).
- A check added after some videos were made (`CHECK_SINCE` in `core/pipeline/phases.mjs`) only warns on a project
  created before it: `vedee check` prints what it finds as a warning and still passes, so older videos are reviewed
  in stage C instead of blocking the workspace (owner's decision, 28/11/2026). New work is held to every check.
- L-001 (Vietnam is always shown with the Hoàng Sa and Trường Sa archipelagos) is structural: the country is
  drawn in exactly one component, which always includes them. The `map` scene and the `vietnam` art that use it
  are core's (`core/renderer/vietnam/owned.json`): a channel, project or illustration registered under either name
  is refused by the renderer and by `vedee check`, and a channel catalog cannot redefine them (check `core-map`).
- L-001 is also enforced in code: `core/workspace/restrictions.mjs` forbids map libraries, tile services and world datasets
  (maplibre, mapbox, MapTiler, Cesium, Leaflet, d3-geo, world-atlas…) in `core`, `channels` and `projects`
  (check `no-map-libraries`). Map components from Remotion's element libraries are never copied in; see
  `THIRD_PARTY.md`.
- `vedee law list`, and `vedee law add "<rule>" --why "<reason>"` to record a new one in a line.
- A law without a machine check is told to the agents and looked for by the director in the final review, which
  sees every scene. That is a second line of defence, not a guarantee.

### Raster images

Vedee does not generate images itself. For illustrations the scene designer marks `"medium": "raster"`, the
`art` phase uses the first image tool in `vedee.tools.json` that is installed, one image at a time, and falls
back to a vector drawing when no tool is installed or a call fails. A painted picture has a flat background
(no transparency), so it is shown as a rounded card. The director reviews painted pictures on the same sheet
as drawn ones. Routing pictures to OpenAI, Google or Antigravity through the provider router is a next step
([docs/providers.md](docs/providers.md), section 6; order in [docs/roadmap.md](docs/roadmap.md)).

Every painted picture passes the same machine checks (`core/pipeline/raster.mjs`): PNG or JPEG, the shorter side at
least 1024 px, square, the edges the page colour, something in the middle. A picture that fails is dropped and that
illustration is drawn as vector. Who painted each one is kept in `art/manifest.json` (`provenance`).

#### Async submission: pictures painted outside Vedee

A model that Vedee cannot call directly (an assistant in a chat, an agent on another machine) can paint the raster
illustrations and hand them in (docs/providers.md, section 5). The older entry in `vedee.tools.json` turns this on
and is read as an async-submission painter (`waitMinutes` is its timeout):

```json
{ "image": [ { "name": "outside-painter", "satellite": true, "waitMinutes": 30 } ] }
```

Then the `art` phase draws the vector illustrations and waits (`…` in `vedee status`). The painter reads what to
paint and hands each picture in, following [docs/provider-guide.md](docs/provider-guide.md):

```bash
npm run vedee -- next <project> --json     # "orders" with handIn.via "submit": the request (prompt, style, page colour, laws) and the submit command
npm run vedee -- submit <project> art/<name> <file> --provider <provider> --model <model> [--snapshot <id>]
npm run vedee -- run <project>             # the art phase finishes; the director reviews as usual
```

A picture that fails the checks is refused with the reasons and nothing is written. After the timeout from the
first request, whatever was not handed in is drawn as vector, so nothing hangs. Today the first entry of `image` that is
available wins, so list an async-submission painter after the tools Vedee can run (the router will rank it last).

```bash
npm run vedee -- tools        # which image tool is detected
npm run vedee -- tools test   # ask it for one picture and report what came back
```

#### Antigravity CLI (`agy`)

Configured in `vedee.tools.json`. Vedee runs, per image:

```
agy -p "<instruction with the absolute output path>" --add-dir <project art folder> --print-timeout 8m
```

Set-up on the machine that runs Vedee:

1. Install the Antigravity CLI and check `agy --version`.
2. Sign in once by running `agy` interactively (or set `"modelProvider": "gemini"` in
   `~/.gemini/antigravity-cli/settings.json` and export `GEMINI_API_KEY`; the variable alone has no effect).
   An unauthenticated headless run exits with "authentication required".
3. Run `npm run vedee -- tools test`.

What is known and what is not:

- Headless mode (`-p`), `--print-timeout` and the JSON output are from Google's documentation. Image
  generation through the agent's `generate_image` tool is **not** in the official documentation; it is how a
  community wrapper uses the CLI, and this integration has only been exercised here against a stand-in for
  `agy`, never the real tool.
- `agy` ignores the shell's working directory, hence the absolute path and `--add-dir`.
- It writes JPEG whatever the file name says (about 1024×1024); Vedee renames the file to match.
- In headless mode an action that needs approval is refused quietly and the run still exits 0, so Vedee
  treats "no file written" as the failure. If `tools test` reports that, the image tool was probably refused.
  Two ways to allow it, in order of preference:
  1. add narrow rules to `permissions.allow` in `~/.gemini/antigravity-cli/settings.json` for the image tool
     and for writing under this repository's `projects/` folder;
  2. add `"--dangerously-skip-permissions"` to the `run` list in `vedee.tools.json`. This lets the Antigravity
     agent run any command and write any file as you. The prompt it receives contains illustration
     descriptions written by another agent from web research, so do this only on a machine or in a sandbox
     where that is acceptable. It is deliberately not the default.
- Check Antigravity's terms before running it unattended on a schedule.
- Law L-001 forbids asking for maps, and the prompt repeats it, but nothing can verify the content of a
  painted picture except the director's review.

To add another tool, append an entry with `detect` (exits 0 when usable) and `run` (must write an image to
`{out}`; `{prompt}` and `{outDir}` are also replaced). The first detected entry is used.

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
npm run vedee -- show <project> script           # what gate 2 asks
npm run vedee -- editor <project>                # the editor's reading of the current script
npm run vedee -- show <project> direction        # this video's concept, palette, music
npm run vedee -- show <project> art              # HTML sheet of the generated illustrations
npm run vedee -- tools                           # Claude backend and image tool on this machine
npm run vedee -- doctor [--json] [--probe]       # what this machine has, the way around what is missing, model providers
npm run vedee -- next <project> [--json]         # the work the project waits for, as work orders any agent can follow
npm run vedee -- approve <project> script
npm run vedee -- show <project> review           # the director's notes on the finished video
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

Single phases: `brief [--ask]`, `angle`, `research [--note]`, `verify`, `script`, `direction`, `storyboard [--note]`, `art`, `sound`, `review`, `voice [--force]`, `check`, `render`, `studio`.

Test the flow without the API: `VEDEE_LLM_FIXTURES=core/pipeline/test-fixtures npm run vedee -- run <project>`.

Host mode ([docs/host-mode.md](docs/host-mode.md)): with `VEDEE_LLM=host`, or `"llm": "host"` in the workspace's
`vedee.tools.json`, the agent driving Vedee answers every ask itself. An ask it has not answered becomes a ticket,
`projects/<id>/work/asks/<ticket>.json`, and its line of work waits (the phase shows `waiting`, not failed).
`vedee next <project> --json` lists the tickets under `orders` (those with `handIn.via: "answer"`), each with what it `expects`; `vedee answer <project>
<ticket> <file> --provider <name> --model <name>` hands one in (the JSON the schema asks for; for an ask that searched,
`{ "text", "urls" }` with the pages actually opened), checked before anything is written; the next `vedee run` replays
it. Only one `vedee` works on a project at a time (`work/.running`); reading commands and `answer` take no lock, so
subagents can answer side by side. `npm run test:e2e` runs the whole pipeline this way, with a fake host answering
from the test fixtures.

Vedee keeps what is made and whether it passes; model providers (Anthropic, OpenAI, Google, Antigravity) decide how.
`doctor` lists each provider with its access (subscription or API), interface and the capabilities a probe has
verified on this machine (`--probe [<provider>]` runs the probes; nothing is called without it); `next` gives any
agent the work a project waits for. See [docs/providers.md](docs/providers.md) for the registry and the router
([ADR 0008](docs/adr/0008-provider-registry-and-router.md)), and [docs/provider-guide.md](docs/provider-guide.md)
for the guide an agent follows to hand work in (it ships with Vedee, and `vedee next --json` gives its path).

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

## Releasing

**Now (trial and build, owner's decision 30/11/2026, [ADR 0013](docs/adr/0013-vedee-lean.md)):** versioning is
suspended by `core/production.json` (`"enforceVersioning": false`). A renderer change needs no new version and no
`vedee stamp`; a new core does not make a rendered video out of date, so no `vedee lock` after an upgrade. Each batch
of work raises `core/VERSION` once (`npm run bump`), there are no tags, and the studio pins a commit of `main`. The
rest of this section is how releasing works in production, when the flag is `true` again. Turning it back on is the
flag plus one bump and stamp, in one pull request: set `"enforceVersioning": true` and run `npm run bump -- --picture`
(the flag alone turns `npm test` red whenever the renderer has changed since the last stamp). `--picture` makes every video
rendered before it out of date once; then tag, and each workspace locks or re-renders its finished videos once.

`core/VERSION` (and `package.json`, `package-lock.json`, which must match) goes up in the pull request that needs it,
just before it goes into the merge queue (no rebase: the queue tests it on the latest `main`; `CLAUDE.md`, Shipping):

```sh
npm run bump                     # a change that leaves finished videos as they are
npm run bump -- --picture        # a change outside core/renderer/ that alters videos (how the CLI builds a video's settings, the mix)
npm run bump -- --keep-picture   # a renderer change that draws the same pixels (a new export, comments)
```

`npm run bump` (`core/cli/bump.mjs`) fetches `origin/main`, takes its `core/VERSION` plus one in the last number,
writes it into the three files, records it with `vedee stamp` and prints the new number. Counting from `main` keeps
two branches from taking the same number (both took 0.2.22 once). Run it again if `main` moved on: it counts from
`main` again, and keeps `--picture` or `--keep-picture` if the branch already said so. Two pull requests that both raise the
version conflict in the queue, so they take their turn one at a time.

A renderer change moves the stamp's `picture` without being told. A renderer change that draws the same pixels (a
new export, comments; `npm run test:render` green) keeps it with `--keep-picture`: the stamp then says `keptPicture`,
a claim that needs an independent review.

A tag (`v` + the version, on a commit of `main` with green CI) is a release that workspaces install; when to tag is
in `CLAUDE.md`, under Shipping. A cloud session tags through the Release workflow (`.github/workflows/release.yml`).

Until production a workspace installs a commit of `main`: `npm install github:vedee-lab/vedee#<sha>`, run again with
the new sha to move. Editing the sha in `package.json` and running `npm install` does not move it: npm keeps the commit
recorded in `package-lock.json` and leaves the lockfile as it was (#173). A tag is installed the same way (`#v<version>`).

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
  a workspace in a temporary folder, a project, the whole pipeline on the test fixtures with the two first gates
  approved, a rendered video, `vedee check` and `vedee lint`. Run it after changing the CLI, the template or how
  the workspace is read.
- `npm run test:render` (several minutes; CI splits it into three parallel parts) renders everything GSAP animates and a poll fading in under a rising title
  (`core/tests/outro.tsx`), and fails unless each frame is identical on repeat and in a parallel render, moves,
  and is drawn in one compositor layer (counted through Chrome's DevTools protocol). It also renders a whole
  `VedeeVideo` (`core/tests/full-video.tsx`: two chapters, transitions, the camera moving), at full size as videos
  are rendered. It runs on Ubuntu only: videos for release are rendered on Linux (Ubuntu, or WSL2 on a Windows PC),
  because Chrome on Windows drew the same frame differently from one render to the next (owner's decision O17). Run it after touching `core/renderer/` or upgrading
  Remotion or GSAP.
- `npm run owns -- --package <id> [--base origin/main]` (`core/cli/owns.mjs`) fails when a file changed since the
  merge base with `base` lies outside the `owns` of the work package `build/packages/<id>.yaml` (`docs/agents.md`).
  Every package's `verify` runs it.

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

## Reproducibility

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
`Layout` composition) and measures it at its checkpoints ([ADR 0006](docs/adr/0006-layout-checkpoints.md)): where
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

## Not built yet

- The `api` backend has not been run live yet (the `cli` backend has).

What comes next, and in what order, is in [docs/roadmap.md](docs/roadmap.md) (in Vietnamese); the direction behind
it is in [docs/vision.md](docs/vision.md), and every document is listed in [docs/README.md](docs/README.md).

## License

Vedee is released under the [MIT License](LICENSE). Its dependencies keep their own licenses, and MIT does not
cover them; the list, with what each asks of you, is in [THIRD_PARTY.md](THIRD_PARTY.md).

Remotion, which draws every frame, has its own license: free for individuals and for companies of up to 3 people;
a larger company must buy a Remotion company license before rendering videos with Vedee. GSAP (free under
Webflow's "Standard No Charge" license, not open source), VieNeu (Apache-2.0) and the Lexend font (SIL OFL) also
keep theirs. Read THIRD_PARTY.md before you use Vedee for a company.

## Credits

Map outline, far islands and the entities of Hoàng Sa and Trường Sa: Natural Earth (public domain), plus published island coordinates (`core/renderer/vietnam/islets-geo.ts`). Font: Lexend (OFL).
