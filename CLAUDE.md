# Entei Photos — personal fork of Ente

Logan's personal fork of `ente-io/ente` (AGPL-3.0). Goal: a personal Ente Photos
client with better cleanup tools, search, and on-device AI. Personal use only; if
ever shared, publish source and drop Ente's name/logo.

## Decisions so far
- **Primary target: web app, run on the Linux VPS** (`web/apps/photos`, TypeScript/Next.js),
  used through an SSH tunnel in the browser. Electron (`desktop/`) is a later wrapper.
- Android is secondary. A `mine` flavor exists (`io.ente.photos.mine`, app name
  "Entei Photos", Google Services plugin skipped, push off) so a clone can install
  next to the official app. **Untested** — never built.
- Develop against a **throwaway test account** first; cleanup tools delete things.

## Repo map
- Web gallery: `web/apps/photos`, shared code in `web/packages/new/photos/`
- Web ML (CLIP, faces, clustering): `web/packages/new/photos/services/ml/`
  (`clip.ts`, `face.ts`, `cluster.ts`, `worker.ts`, `db.ts`)
- Mobile (Flutter): `mobile/apps/photos`
  - Exact dupes: `lib/services/deduplication_service.dart`, `lib/ui/tools/deduplicate_page.dart`
  - Near-dupes: `lib/services/machine_learning/similar_images_service.dart`,
    `lib/ui/tools/similar_images_page.dart`
  - Search: `lib/services/search_service.dart`, `.../semantic_search/`
  - OCR: `lib/services/machine_learning/ocr_service.dart`
- CLI (Go): `cli/` — useful for exporting/decrypting a library for offline experiments

## Run the web app
Needs Node 22 and Rust (wasm builds). From `web/`:
```
npm ci
npm run dev        # Photos app on :3000
```
Tunnel from your machine: `ssh -L 3000:localhost:3000 user@vps`, open http://localhost:3000.

## Plan
1. **Similar photos page for web** (the web app has no similar-images/dedupe UI as far as
   I could tell — verify first). Reuse the CLIP embeddings from the ML worker, group by
   cosine similarity, pre-select the best frame (sharpness/resolution), side-by-side review,
   threshold slider, confirm before trashing.
2. Cleanup presets: screenshots, tiny files, large videos; dry-run / review queue.
3. Search: combined filters (people + place + date + type), saved searches, expose OCR text search.
4. Custom AI (captioning, quality scoring) as a new local pipeline stage — last.
5. Optionally port the cleanup ideas to the Flutter app (existing code is listed above).

## Conventions
- Keep changes in small, separate commits so rebasing on upstream stays easy.
- Remotes: `origin` = flyboy-byte/ente (fork); add `upstream` = ente-io/ente to sync.
