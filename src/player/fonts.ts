// The stage's own copies of Inter and JetBrains Mono (OFL, latin subsets, ~90 KB together),
// registered under private names so they never replace the page's fonts. Recording waits for them,
// so a video looks the same on every machine.
// new URL(…, import.meta.url): bundlers (Vite, Rollup, webpack) copy the files and plain ESM
// resolves them next to this module, so the compiled package works without Vite's ?url
const inter = new URL("../fonts/inter.woff2", import.meta.url).href;
const mono = new URL("../fonts/jetbrains-mono.woff2", import.meta.url).href;

let ready: Promise<void> | null = null;

export function loadStageFonts(): Promise<void> {
  if (ready) return ready;
  if (typeof document === "undefined" || typeof FontFace === "undefined") return (ready = Promise.resolve());
  const faces = [
    new FontFace("TS Inter", `url(${inter}) format("woff2")`, { weight: "100 900", display: "swap" }),
    new FontFace("TS JetBrains Mono", `url(${mono}) format("woff2")`, { weight: "100 800", display: "swap" }),
  ];
  ready = Promise.all(
    faces.map(async (face) => {
      document.fonts.add(face);
      await face.load();
    }),
  ).then(
    () => undefined,
    () => undefined, // a font that fails to load falls back to the system face; never block the stage
  );
  return ready;
}
