# Ping World

A hybrid, adaptive multi-utility platform for web, desktop and mobile.

## Applications

| Client | Location | Stack | Status |
|---|---|---|---|
| Web | repository root | Next.js 16, React 19, TypeScript | Existing application |
| Desktop | `apps/desktop` | Tauri 2, Next.js static export | Native shell scaffold |
| Mobile | `apps/mobile` | Expo SDK 58, React Native 0.88 | Native shell scaffold |

## Shared foundations

- `packages/core`: capability resolution, adaptive layout decisions and bounded task orchestration.
- `packages/config`: canonical product metadata.
- `packages/tokens`: brand and semantic design tokens.
- `packages/contracts`: platform ports for interactions, files, storage and media engines.
- `packages/catalogue`: serializable tool definitions and per-platform readiness.

The shared packages contain domain contracts and logic, not platform UI. Each client owns its navigation and renderer.

## Development

### Existing web app

From the repository root:

```sh
npm install
npm run dev
```

### Desktop

```sh
cd apps/desktop
npm install
npm run tauri dev
```

Requires Node.js 22.13+ and Rust 1.90+ with the native build prerequisites for your OS.

### Mobile

```sh
cd apps/mobile
npm install
npx expo install --fix
npm start
```

Requires Node.js 22.13.x or newer in the supported 22.x line. Use an Android device/emulator or iOS simulator/device. Expo SDK 58 is the selected stable baseline; SDK 59 is still beta at the time of this scaffold.

Each app has its own package manifest and install context. The existing root npm lockfile and Vercel deployment assumptions are intentionally left unchanged while the shared-package integration is validated.

## Important status note

The desktop and mobile shells currently expose the shared tool catalogue and navigation. The tool engines have not yet been ported to those clients. The catalogue marks those integrations as planned until they are implemented and tested. Existing web tools remain the working product.

See [the project context](docs/PROJECT_CONTEXT.md), [architecture](docs/platforms/architecture.md) and [implementation status](docs/platforms/implementation-status.md).
