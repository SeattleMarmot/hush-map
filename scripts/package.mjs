import { Buffer } from "node:buffer";
import process from "node:process";
import console from "node:console";
import {
  mkdirSync,
  readFileSync,
  writeFileSync,
  readdirSync,
  chmodSync,
} from "node:fs";
import { build } from "esbuild";

process.umask(0o077);
const read = (name) => readFileSync(name, "utf8");
const url = (name, mime) =>
  "data:" + mime + ";base64," + readFileSync(name).toString("base64");
const central = process.argv.includes("--collection");
const integrated = process.argv.includes("--campus");
const unified = process.argv.includes("--unified");
const dir = unified ? ".local/unified" : ".local";
const legacy = process.argv.includes("--legacy");
if (
  (integrated && !unified && central) ||
  (legacy && (unified || integrated || central))
)
  throw Error("Incompatible build modes");
const library =
  unified || integrated || central || process.argv.includes("--library");
const dist = legacy
  ? ".local/legacy-build"
  : central
    ? dir + "/central-build"
    : integrated
      ? ".local/private-build"
      : unified
        ? "dist"
        : ".local/library-build";
const input = legacy ? "legacy.html" : unified ? "index.html" : "library.html";
if (library || legacy) {
  const { build: bundle } = await import("vite");
  await bundle({
    define: { "import.meta.env.CENTRAL": JSON.stringify(central) },
    build: { outDir: dist, rollupOptions: { input } },
  });
  if (legacy) writeFileSync(dist + "/index.html", read(dist + "/legacy.html"));
}
const assets = readdirSync(dist + "/assets");
function asset(extension) {
  const hits = assets.filter((x) => x.endsWith(extension));
  if (hits.length !== 1) throw Error("Unexpected output for " + extension);
  return dist + "/assets/" + hits[0];
}
const campus = JSON.parse(
  read(library ? "src/data/campus.demo.json" : asset(".json")),
);
const images = {};
const floors = library
  ? campus.floors.filter((f) => f.libraryZones && [5, 6].includes(f.sortOrder))
  : campus.floors;
for (const file of ["/mark.svg", ...floors.map((f) => f.mapAssetPath)]) {
  images[file] = url(dist + file, "image/svg+xml");
}
let localMap = integrated
  ? JSON.parse(read(".local/campus-sheets.json"))
  : undefined;
if (
  integrated &&
  (!localMap.revision ||
    localMap.sheets.length !== 11 ||
    localMap.sheets.some((x) => !x.drawing || !x.details))
)
  throw Error("Local geometry, room details and review overlay required");
if (unified && !integrated) {
  const bundle = await build({
    entryPoints: ["src/dashboard/sample.ts"],
    bundle: true,
    write: false,
    format: "esm",
    platform: "node",
  });
  const { samplePack } = await import(
    "data:text/javascript;base64," +
      Buffer.from(bundle.outputFiles[0].contents).toString("base64")
  );
  localMap = samplePack();
}
const data = JSON.stringify({ campus, images, localMap }).replaceAll(
  "<",
  "\\u003c",
);
const css = read(asset(".css")).replace(
  /url\((["']?)\/assets\/([^"')]+\.woff2)\1\)/g,
  (_, quote, file) =>
    "url(" + url(dist + "/assets/" + file, "font/woff2") + ")",
);
const js = read(asset(".js")).replace(/<\/script/gi, "<\\/script");
const licenses = [
  "@fontsource-variable/dm-sans",
  "lucide-react",
  "react",
  "react-dom",
  "scheduler",
  "zod",
]
  .map((name) => name + "\n" + read("node_modules/" + name + "/LICENSE"))
  .join("\n\n");
const html = read(dist + "/" + input)
  .replace('href="/mark.svg"', 'href="' + images["/mark.svg"] + '"')
  .replace(/<link rel="stylesheet"[^>]*>/, () => "<style>" + css + "</style>")
  .replace(
    /<script type="module"[^>]*><\/script>/,
    () =>
      "<script>window.hushOffline=" +
      data +
      '</script><script type="module">' +
      js +
      "</script>",
  )
  .replace(
    "</html>",
    () => "<!--\n" + licenses.replaceAll("--", "–") + "\n-->\n</html>",
  );
if (/(src|href)="\//.test(html) || css.includes("/assets/"))
  throw Error("Unbundled assets");
mkdirSync("release", { recursive: true });
if (central) {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  if (unified)
    writeFileSync(dir + "/pack.json", JSON.stringify(localMap), {
      mode: 0o600,
    });
  writeFileSync(
    dir + "/collection.html",
    html
      .replace("connect-src 'none'", "connect-src 'self'")
      .replace("Offline demo", "Shared demo"),
  );
  const desk = await build({
    entryPoints: ["src/collection/ReviewDesk.tsx"],
    bundle: true,
    platform: "browser",
    format: "iife",
    minify: true,
    write: false,
    define: { "process.env.NODE_ENV": '"production"' },
  });
  writeFileSync(
    dir + "/review.html",
    `<!doctype html><html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; form-action 'none'; base-uri 'none'"><title>Hush · 团队审核</title><style>${read("src/collection/review.css")}</style></head><body><div id="root"></div><script>window.hushOffline=${data};</script><script>${desk.outputFiles[0].text.replaceAll("</script", "<\\/script")}</script></body></html>`,
  );
  await build({
    entryPoints: ["scripts/collection/main.ts"],
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node22",
    outfile: dir + "/collector.mjs",
  });
} else if (unified) {
  const out = integrated ? "release/Hush-Campus.html" : "release/Hush.html";
  writeFileSync(out, html, { mode: integrated ? 0o600 : 0o644 });
  if (!integrated) writeFileSync("dist/index.html", html);
  console.log("Built " + out);
} else if (integrated) {
  writeFileSync(
    "release/Campus-Checkin.html",
    html.replace("Campus check-in · Offline demo", "Hush · Campus check-in"),
    { mode: 0o600 },
  );
  console.log("Built private release/Campus-Checkin.html");
} else if (library) {
  writeFileSync("release/Library-5F-6F.html", html);
  console.log("Built release/Library-5F-6F.html");
} else await packageOriginal();
async function packageOriginal() {
  mkdirSync("release/legacy", { recursive: true });
  writeFileSync("release/legacy/Hush.html", html);
  writeFileSync("dist/ThirdPartyNotices.txt", licenses);
  await build({
    entryPoints: ["scripts/room.ts"],
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node22",
    outfile: "release/legacy/Hush-room.mjs",
    minify: true,
    banner: {
      js: "/*! qrcode-generator, Copyright (c) 2009 Kazuhiko Arase. MIT. See ThirdPartyNotices.txt */",
    },
  });
  writeFileSync(
    "release/legacy/ThirdPartyNotices.txt",
    licenses + "\n\nqrcode-generator\n" + read("scripts/qr-license.txt"),
  );
  const launcher = "release/legacy/同网扫码试填.command";
  writeFileSync(launcher, read("scripts/start.command"));
  chmodSync(launcher, 0o755);
  console.log("Built release/legacy/Hush.html and the optional room server.");
}
