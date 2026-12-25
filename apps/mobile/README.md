# Ping World Mobile

Expo + React Native client with a native, touch-first interface. The initial shell uses the shared serializable tool catalogue and clearly marks native tool engines as planned until they are actually ported.

## Setup

1. Use Node.js 22.13.x or newer in the supported 22.x line.
2. From this directory run `npm install`.
3. Run `npx expo install --fix` to validate and align native package versions with the installed Expo SDK.
4. Run `npm start`, then use an Android emulator/device or an iOS simulator/device.
5. Use `npm run typecheck` for TypeScript validation.

SDK 58 is the selected stable baseline (React Native 0.88 / React 19.3). SDK 59 is still beta as of this scaffold, so it is intentionally not used for the initial native client.

## Adaptive behavior

The shell adapts its tool grid to available width and supports orientation changes. Native navigation, safe-area handling and touch interaction are kept separate from the web renderer.
