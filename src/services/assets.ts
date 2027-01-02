// The single-file build embeds the same validated manifest and SVGs.
declare global {
  interface Window {
    hushOffline?: {
      localMap?: import("../collection/campus").CampusPack;
      campus: unknown;
      images: Record<string, string>;
    };
    hushRoom?: string;
    hushDashboard?: boolean;
  }
}
export const mapUrl = (path: string) =>
  window.hushOffline?.images[path] ?? path;

// HTTP on a local network may not expose crypto.randomUUID.
export function newId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
