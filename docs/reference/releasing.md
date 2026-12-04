# Phát hành


**Now (trial and build, owner's decision 30/11/2026, [ADR 0013](../adr/0013-vedee-lean.md)):** versioning is
suspended by `core/production.json` (`"enforceVersioning": false`). A renderer change needs no new version and no
`vedee stamp`; a new core does not make a rendered video out of date, so no `vedee lock` after an upgrade. Each batch
of work raises `core/VERSION` once (`npm run bump`), there are no tags, and the studio pins a commit of `main`. The
rest of this section is how releasing works in production, when the flag is `true` again. Turning it back on is the
flag plus one bump and stamp, in one pull request: set `"enforceVersioning": true` and run `npm run bump -- --picture`
(the flag alone turns `npm test` red whenever the renderer has changed since the last stamp). `--picture` makes every video
rendered before it out of date once; then tag, and each workspace locks or re-renders its finished videos once.

`core/VERSION` (and `package.json`, `package-lock.json`, which must match) goes up in the pull request that needs it,
just before auto-merge is enabled (`CLAUDE.md`, Shipping):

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
