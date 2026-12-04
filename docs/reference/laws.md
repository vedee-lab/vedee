# Luật: cách vận hành

Danh sách luật nằm trong `core/laws.json` (`vedee law list`); bảng luật cũ sang mới ở [../laws-v2.md](../laws-v2.md). Trang này ghi cách luật được giữ.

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
