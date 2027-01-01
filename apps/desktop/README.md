# Ping World Desktop

Tauri 2 + Next.js App Router static-export renderer. The desktop client uses the same React and Next.js development stack as the web product; it does not use Vite or package a Node server.

## Local setup

1. Install Node.js 22.13 or newer in the 22.x line.
2. Install Rust 1.97 or newer and the native build prerequisites for your operating system.
3. From this directory run `npm install`.
4. Run `npm run tauri dev` to open the desktop development window.
5. Run `npm run typecheck` and `npm run build` to validate the Next.js renderer.
6. Run `npm run tauri -- build` to package the native desktop application.

The renderer uses Next.js static export. It contains no server API routes and must never include server-only secrets. The existing web backend remains the authority for authenticated network-dependent operations. Local-first tool engines should be shared through `packages/`.

## Shared code

The app consumes product identity, tokens, tool definitions, contracts and domain engines from `../../packages`. Keep platform-specific navigation and native interactions in this app; keep portable business logic in shared packages.

## File permissions

The Tauri app uses explicit native file dialogs. File access is restricted to user-selected paths and the app-cache temporary export area. Do not grant unrestricted filesystem access.
