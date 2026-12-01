// src/lib/cloudinary.ts
// Shared Cloudinary URL helpers (server + client safe, no React imports).

const MARKER = "/upload/";

/**
 * Rewrites a Cloudinary URL to deliver a correctly-sized, compressed image.
 * Existing transformations are kept except f/q/w/c, which are replaced.
 * Non-Cloudinary URLs pass through unchanged.
 *
 * quality: "auto" | "auto:good" | "auto:eco" | "auto:low"  (or a number 1-100)
 */
export function cloudinaryImage(
  url: string | undefined | null,
  width: number,
  quality: string | number = "auto"
): string {
  if (!url) return "";
  const i = url.indexOf(MARKER);
  if (i === -1 || !url.includes("res.cloudinary.com")) return url;

  const prefix = url.slice(0, i + MARKER.length);
  const segments = url.slice(i + MARKER.length).split("/");
  const firstIsTransform = /^(f_|q_|w_|h_|c_|dpr_|e_|fl_)/.test(segments[0]);
  const existing = firstIsTransform ? segments.shift()!.split(",") : [];
  const keep = existing.filter((p) => !/^(f_|q_|w_|c_)/.test(p));

  const transforms = ["f_auto", `q_${quality}`, `w_${width}`, "c_limit", ...keep].join(",");
  return `${prefix}${transforms}/${segments.join("/")}`;
}

/** Builds a `srcset` string: "url1 480w, url2 720w, ..." */
export function cloudinarySrcSet(
  url: string | undefined | null,
  widths: number[],
  quality: string | number = "auto"
): string {
  if (!url) return "";
  return widths.map((w) => `${cloudinaryImage(url, w, quality)} ${w}w`).join(", ");
}

/**
 * Optional: a next/image loader that goes straight to the Cloudinary CDN
 * instead of Cloudinary -> /_next/image -> browser (double transform).
 * Usage:  <Image loader={cloudinaryLoader} src={url} ... />
 */
export function cloudinaryLoader({
  src,
  width,
  quality,
}: {
  src: string;
  width: number;
  quality?: number;
}): string {
  return cloudinaryImage(src, width, quality ? `auto:${quality <= 55 ? "eco" : "good"}` : "auto");
}
