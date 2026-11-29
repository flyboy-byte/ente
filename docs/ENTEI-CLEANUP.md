# Entei cleanup development

Status: Linux cleanup implemented and tested; Logan has reviewed existing-account face results. Authenticated batch deletion remains unverified by Codex (2026-11-29).

## Decisions already made with Logan (do not re-ask)

- Linux Electron first; Android later. Use the existing Ente account.
- ~~Any unnamed face always qualifies, including mixed named/unnamed photos.~~ Revised on 2026-11-29 after existing-account review: a switch controls whether photos with named people are excluded; protection defaults on.
- Cleanup studio never preselects photos. A separate People-page action trashes a reviewed person's whole group after an explicit count-and-scope confirmation (2026-11-29).
- Priorities: unnamed faces, screenshots, large videos, blurry photos, duplicates and similar shots.
- AI should suggest explainable groups. Plain-language discovery and keeper suggestions can follow.
- Keep future feature work cheap: small strategy modules, one shared review/mutation workflow.

## Run and iterate

From the repository root:

```sh
./scripts/entei-linux setup  # one-time dependencies, WASM and native bindings
./scripts/entei-linux dev    # Electron + renderer hot reload
./scripts/entei-linux check  # focused cleanup tests and lint
```

Requires Node 24+, Rust with `wasm32-unknown-unknown`, and the normal Ente native build dependencies.
This checkout has Node in `.local-tools/bin`; the launcher prefers it and keeps Cargo's
download cache in `.local-tools/cargo`. These paths are ignored by git.
Ordinary UI/strategy edits hot reload; native dependencies only need rebuilding when they change.

The launcher sets `ENTEI_PROFILE=1`, giving Electron its own `entei-photos` profile.
Sign in to the existing account in this window. It shares the account's cloud library,
but builds its own local session/indexes. Open **Settings → Free up space → Cleanup studio**.
Face scanning uses the local face index; allow machine learning/indexing to complete.
Each scan reports coverage. A missing index never means “this photo has no named people.”
Cleanup now shows live ML preparation progress and an **Open People** action. Face scans
wait for preparation to finish and explicitly sync saved person names before matching.

## Where to change things

- `web/apps/photos/src/services/cleanup/types.ts`: strategy contract and results.
- `.../cleanup/strategies.ts`: registry and initial matching rules.
- `.../cleanup/library.ts`: snapshot loading, ownership/hidden-file filtering, confirmed trash IDs.
- `.../cleanup/face-readiness.ts`: readiness and progress messages for face-dependent strategies.
- `.../cleanup/person-trash.ts` and `.../people/TrashPersonButton.tsx`: whole-person batch planning and confirmation from the People page.
- `web/apps/photos/src/components/gallery/sections/cleanup/CleanupView.tsx`: shared review screen.
- `web/apps/photos/tests/cleanup*.test.ts`: matching and mutation-boundary tests.
- `desktop/src/main/entei-profile.ts`: optional development profile, loaded before stores.

To add a strategy, implement `CleanupStrategy`, register it, and test its matching edge cases.
It receives eligible files and optional local face data, and returns groups, reasons and notes.
Set `needsFaces` only when necessary; an optional numeric threshold gets a shared input.
Optional boolean `toggles` provide shared switches; `analyze` receives their values as its third argument.
Changing a setting clears results and selection and requires another scan.
Strategies do not receive a trash callback. Keep account I/O and confirmation in the shared layer.
Extract individual strategy files when they grow; avoid a plugin loader, server or separate database.

## Current behavior and limitations

- Unnamed-face review shows the full photo and crops of the faces that triggered the match.
  Legacy ignored/hidden names and rejected named assignments count as unnamed.
- Screenshot detection uses original filename patterns; it is a heuristic.
- Large-video review defaults to 100 MiB, with an adjustable minimum and largest-first ordering.
- Ente's existing exact-duplicate workflow is linked separately; it has its own group selection behavior.
- Shared review paginates thumbnails and offers explicit selection of the current page; selections persist across pages and reset on a new scan/strategy.
- Hidden photos and files owned by others are excluded; album memberships are deduplicated.
- Trash rechecks eligibility and refreshes even after a failed batch. No permanent-delete endpoint is used.

Not yet implemented: similar-shot grouping, whole-image blur scoring, AI recommendations,
saved presets, grouped comparison UI, and naming faces inside cleanup. Face blur scores are
not a reliable whole-image quality score. Do not present them as such.

Parked at Logan's request (2026-11-29): a cleanup scan over the existing People groups.
Keep the current People workflow as-is until he asks to revisit that idea.

## Verification

Verified on 2026-11-29:

- ~~Initial Photos test suite: 62 files, 556 tests passed (15 focused cleanup cases).~~
  Current: 65 files, 593 tests passed, including 52 focused cleanup/crop cases.
- Photos TypeScript check passed after compiling the existing WASM modules.
- Changed web files and desktop entry/profile files passed ESLint.
- Both prelogin and Photos WASM release builds passed.
- Launcher shell syntax passed.
- Native Linux release bindings compiled successfully.
- Desktop TypeScript compilation passed.
- Desktop gallery renderer compiled and returned HTTP 200.
- Headless Electron smoke test reached the email login form at `ente://app/` and confirmed
  the isolated profile path. Tested with a temporary profile, not Logan's authenticated account.

Logan has exercised existing-account face review and requested the refinements below.
Authenticated batch deletion has not been independently exercised by Codex. Codex has not deleted account photos.

### Loading-state correction (2026-11-29)

~~Initial face scan could return an empty result while the new profile was still loading indexes.~~
Fixed after Logan reported `0 of 3344` indexed photos. The app logs showed background index
loading, then face grouping completed. This was not evidence that the library had no unnamed faces.

- Face cleanup blocks while ML is disabled, loading, indexing, grouping, or reporting preparation failure.
- Zero indexed photos now produces an explicit unavailable-data error, never a successful no-matches result.
- A completed ML status can precede named-person sync; cleanup awaits that sync before reconstructing people.
  A sync failure stops the scan instead of treating missing names as unnamed people.
- The strategy selector explicitly displays the human-readable title.
- Reverified: 63 Photos test files / 568 tests passed, including 27 focused cleanup tests; TypeScript and focused lint passed.
- Existing-account scan results and deletion have not been independently verified after this correction.

### Named-person protection switch (2026-11-29)

Logan reported that mixed named/unnamed matches included actual memories. Added
**Keep photos with named people out of results**, enabled by default. On excludes any
photo with a detected named face; off restores mixed-photo results. Unnamed-only photos
remain eligible in both modes; named-only and faceless photos do not qualify. Recognition
uses Ente's saved face assignments, not an assumption that every person in a photo was recognized.

The switch uses a small reusable boolean-setting contract for future strategies. Changes clear
the prior result and selection; the user scans again. Matching regression tests cover default,
on, off, mixed photos, unnamed-only photos and named-only photos. All 30 focused cleanup
tests and lint pass.

### Whole-person batch trash from People (2026-11-29)

Logan reviews faces on the existing People page and uses its existing naming/assignment
controls to save or combine recognized people. The new **Trash all photos of this person**
button lives on that person's header, including unnamed and ignored people.

This action deliberately includes photos with other named people, regardless of the Cleanup
studio protection switch. It uses the whole person's file-ID group, not the currently filtered
People gallery. Before mutation it calculates an exact eligible count and asks “Are you sure?”,
explicitly explaining mixed photos, active filters, and propagation to Ente trash on all devices.
Unavailable, hidden, and unowned items are excluded and counted. Confirmation snapshots the
IDs; the shared mutation path rechecks eligibility and refreshes even after a partial failure.
Successful completion returns to the People overview. The action does not reset a face group
or delete the saved person entity; it moves that group's eligible library items to trash.

New tests cover whole-group eligibility, mixed photos, deduplication, omitted/unrelated items,
empty groups, confirmation scope/count, and deferring the callback until confirmation.
Verified: 64 Photos test files / 575 tests passed, including 34 focused cleanup tests;
Photos TypeScript and lint for all changed code passed (2026-11-29).
Actual authenticated batch deletion has not been executed by Codex.

### Multi-select unnamed people (2026-11-29)

Open **People → Select unnamed people**, then select multiple face tiles. Check marks
and a live person count show the selection; named people are disabled in this mode.
**Select all listed** adds unnamed people from the primary list and the expanded More faces
list, if open. **Clear selection** and **Cancel selection** are available. Selections persist
while scrolling and expanding/collapsing the list, but leaving the overview resets them.
Removed people or people who acquire a saved name are excluded from the current selection.

**Trash photos of selected people** unions the selected people's entire photo groups and
uses the existing confirmation and mutation workflow. Shared photos and unavailable items
are counted once, including for the exclusion count. The confirmation states the number
of people and eligible library items, and includes mixed photos with named people as agreed.
Selection controls are disabled during batch preparation and mutation, and clear on success.
The single-person page retains its existing trash action through the same shared component.

Verified: 578 Photos tests passed, including 37 focused cleanup tests; Photos TypeScript,
lint for changed code, launcher syntax and diff whitespace checks passed. Regression cases
cover overlapping groups, deduplicated counts, stale/named selections, and confirmation.
Authenticated multi-person batch deletion has not been executed by Codex.

### Invalid face-crop dimensions (2026-11-29)

Logan reported `OffscreenCanvas: Value is not of type 'unsigned long'` while browsing faces.
Zero-area detection boxes reproduce a path that divides by zero and yields NaN crop dimensions;
the exact offending account face box was not inspected. Crop generation now validates finite,
positive, overlapping geometry before padding and again after clipping, and passes positive
integer dimensions within the unsigned-long range to the canvas. Subpixel crops round up to
one pixel rather than becoming a zero-sized canvas.

An invalid crop or failed conversion is isolated from other faces in the same image. Face
tiles and suggestion previews catch crop-fetch failures; tiles display a placeholder for
missing/failed crops. Failed file-level fetch/decode promises are removed from the in-flight
cache so later requests can retry. Bitmap resources are closed. No face assignments or photo
data are removed or reindexed by this fix. Reload the renderer to clear old failed requests.

Verified: 15 crop regression cases and the complete 593-test Photos suite passed. Cases include
zero/negative dimensions, NaN/infinity, fully/partially out-of-bounds boxes, subpixel crops,
mixed valid/invalid faces and failed canvas conversion. The focused launcher check now includes
crop tests and lint for the shared crop/thumbnail code.
