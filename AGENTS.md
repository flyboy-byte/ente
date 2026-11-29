# Entei Photos — personal fork of Ente

Logan's personal fork of `ente-io/ente` (AGPL-3.0). Goal: a personal Ente Photos
client with better cleanup tools, search, and on-device AI. Personal use only; if
ever shared, publish source and drop Ente's name/logo.

## Decisions so far

- **Primary target: Linux Electron app** (`desktop/`, renderer in `web/apps/photos`).
- Use Logan's **existing account**. Cleanup requires manual selection and a trash confirmation.
- Unnamed-face cleanup has a named-person protection switch, enabled by default; details in the cleanup guide.
- Android is secondary. The `mine` flavor remains untested.
- Read [docs/ENTEI-CLEANUP.md](docs/ENTEI-CLEANUP.md) for agreed behavior, current state,
  extension points, verification results, and remaining work. Do not re-ask settled choices.

## Run the Linux fork

```sh
./scripts/entei-linux setup  # first-time dependency/build setup
./scripts/entei-linux dev    # hot-reloading Electron app
./scripts/entei-linux check  # focused cleanup tests and lint
```

The launcher uses a separate local `entei-photos` profile. Sign into the existing account.
Changes still affect that account's library on all devices.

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

Needs Node 24+ and Rust (wasm builds). From `web/`:

```
npm ci
npm run dev        # Photos app on :3000
```

Tunnel from your machine: `ssh -L 3000:localhost:3000 user@vps`, open http://localhost:3000.

## Plan

The current implementation and remaining strategy work are tracked in
[docs/ENTEI-CLEANUP.md](docs/ENTEI-CLEANUP.md). Keep strategies small and reuse the shared
loading, review, selection and trash workflow.

## Conventions

- Keep changes in small, separate commits so rebasing on upstream stays easy.
- Remotes: `origin` = flyboy-byte/ente (fork); add `upstream` = ente-io/ente to sync.
