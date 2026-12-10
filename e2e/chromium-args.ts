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
