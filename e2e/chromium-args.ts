/**
 * Software WebGL so the 3D canvas renders on machines and CI runners without a GPU,
 * plus a fake microphone (auto-granted) for the voice smoke test.
 */
export const CHROMIUM_ARGS = [
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
  '--use-fake-ui-for-media-stream',
  '--use-fake-device-for-media-stream',
];

/**
 * Optional installed browser channel, e.g. `msedge`. Playwright's bundled Chromium is
 * x64-only on Windows, so on Windows ARM64 it runs emulated and two software-rendered 3D
 * pages starve each other; the native ARM64 Edge (`E2E_CHANNEL=msedge`) does not.
 */
export const E2E_CHANNEL = process.env.E2E_CHANNEL || undefined;
