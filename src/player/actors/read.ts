// Reading props safely: a scene is data someone wrote, so a missing or mistyped prop falls back.
import type { Props } from "../../core/scene.ts";

export const num = (p: Props, k: string, d: number) => (typeof p[k] === "number" ? (p[k] as number) : d);
export const str = (p: Props, k: string, d = "") => (typeof p[k] === "string" ? (p[k] as string) : d);
export const flag = (p: Props, k: string, d = false) => (typeof p[k] === "boolean" ? (p[k] as boolean) : d);
export const point = (p: Props, k: string, d: [number, number]): [number, number] => {
  const v = p[k];
  return Array.isArray(v) && v.length === 2 && v.every((x) => typeof x === "number") ? [v[0] as number, v[1] as number] : d;
};
export const lines = (p: Props, k: string): string[] => {
  const v = p[k];
  return Array.isArray(v) ? v.map(String) : typeof v === "string" ? v.split("\n") : [];
};

/** Named tones map to theme variables; anything else is taken as a CSS colour. */
export function tone(value: string, fallback: string): string {
  const named: Record<string, string> = {
    accent: "var(--ts-accent)",
    ok: "var(--ts-ok)",
    danger: "var(--ts-danger)",
    ink: "var(--ts-ink)",
    dim: "var(--ts-dim)",
    line: "var(--ts-line)",
  };
  if (named[value]) return named[value];
  // a CSS colour only: no url(), var() or anything else that could reach outside the stage
  return /^(#[0-9a-f]{3,8}|(rgb|rgba|hsl|hsla|oklch|oklab)\([\d\s.,%/+-]+\)|[a-z]{3,20})$/i.test(value) ? value : fallback;
}

/**
 * SVG path data, or "" when it holds anything else: only path commands, numbers and separators, at
 * most 4000 characters, so a scene cannot slip markup or url() into the stage.
 */
export function pathData(d: string): string {
  return d.length <= 4000 && /^[MmLlHhVvCcSsQqTtAaZz0-9\s,.eE+-]*$/.test(d) && /^\s*[Mm]/.test(d) ? d : "";
}

export const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/**
 * Typing effect: how many characters of `texts` (taken in order) are visible when `reveal` of
 * them is shown. Returns, per text, the shown and the still-hidden part; the hidden part keeps its
 * room so the layout does not move while it types.
 */
export function reveal(texts: string[], amount: number): { shown: string; hidden: string }[] {
  const total = texts.reduce((n, t) => n + [...t].length, 0);
  let left = Math.round(clamp01(amount) * total);
  return texts.map((t) => {
    const chars = [...t];
    const k = Math.min(left, chars.length);
    left -= k;
    return { shown: chars.slice(0, k).join(""), hidden: chars.slice(k).join("") };
  });
}

/**
 * Image sources a scene may use: https, inline images, and relative paths that stay inside the
 * scene's own folder. A path that climbs out of it, or starts at the root ("/x", "\x"), is refused:
 * on the recorder's local server it could reach routes that are not images.
 */
export function safeSrc(src: string, base?: string): string | null {
  if (!src) return null;
  if (/^data:image\/(png|jpeg|gif|webp|avif|svg\+xml)[;,]/i.test(src)) return src;
  if (/^https:\/\//i.test(src)) {
    try {
      return new URL(src).href;
    } catch {
      return null;
    }
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(src) || /^[/\\]/.test(src)) return null;
  if (!base) return /(^|[/\\])\.\.([/\\]|$)/.test(src) ? null : src;
  try {
    // a base may be a full URL or a site path ("/scenes/cache/"); a path stays a path, so the page
    // and its server render agree
    const absolute = /^[a-z][a-z0-9+.-]*:/i.test(base);
    const root = absolute ? base : new URL(base, "http://stage.invalid/").href;
    const url = new URL(src, root);
    if (!url.href.startsWith(new URL(".", root).href)) return null;
    return absolute ? url.href : url.pathname + url.search;
  } catch {
    return null;
  }
}
