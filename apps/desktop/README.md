# Ping World Desktop

Tauri 2 + React + Vite desktop client. This is a dedicated desktop renderer, not a remote website wrapper.

## Local setup

1. Install Node.js 22.13 or newer in the 22.x line.
2. Install Rust 1.90 or newer and the native build prerequisites for your operating system.
3. From this directory run `npm install`.
4. Run `npm run tauri dev` for the desktop development window.
5. Run `npm run build` to validate the renderer bundle.

The initial shell intentionally has no filesystem plugin permissions. File access will be introduced only through narrow, user-granted capabilities after the file workflow is implemented.

## Shared code

The app consumes the serializable catalogue, product config and brand tokens from `../../packages`. Keep platform-specific UI in this app and business logic in the shared packages.
