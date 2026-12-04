# Ảnh raster và công cụ tạo ảnh

How pictures painted outside the vector pipeline come in: image tools, async submission, Antigravity CLI.

Vedee does not generate images itself. For illustrations the scene designer marks `"medium": "raster"`, the
`art` phase uses the first image tool in `vedee.tools.json` that is installed, one image at a time, and falls
back to a vector drawing when no tool is installed or a call fails. A painted picture has a flat background
(no transparency), so it is shown as a rounded card. The director reviews painted pictures on the same sheet
as drawn ones. Routing pictures to OpenAI, Google or Antigravity through the provider router is a next step
([docs/plan/providers.md](../plan/providers.md), section 6; order in [docs/plan/roadmap.md](../plan/roadmap.md)).

Every painted picture passes the same machine checks (`core/pipeline/raster.mjs`): PNG or JPEG, the shorter side at
least 1024 px, square, the edges the page colour, something in the middle. A picture that fails is dropped and that
illustration is drawn as vector. Who painted each one is kept in `art/manifest.json` (`provenance`).

## Async submission: pictures painted outside Vedee

A model that Vedee cannot call directly (an assistant in a chat, an agent on another machine) can paint the raster
illustrations and hand them in (../plan/providers.md, section 5). The older entry in `vedee.tools.json` turns this on
and is read as an async-submission painter (`waitMinutes` is its timeout):

```json
{ "image": [ { "name": "outside-painter", "satellite": true, "waitMinutes": 30 } ] }
```

Then the `art` phase draws the vector illustrations and waits (`…` in `vedee status`). The painter reads what to
paint and hands each picture in, following [docs/guide/provider-guide.md](../guide/provider-guide.md):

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

## Antigravity CLI (`agy`)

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
