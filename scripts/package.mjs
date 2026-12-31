import console from "node:console";
import {
  mkdirSync,
  readFileSync,
  writeFileSync,
  readdirSync,
  chmodSync,
} from "node:fs";
import { build } from "esbuild";

const read = (name) => readFileSync(name, "utf8");
const url = (name, mime) =>
  "data:" + mime + ";base64," + readFileSync(name).toString("base64");
const assets = readdirSync("dist/assets");
function asset(extension) {
  const hits = assets.filter((x) => x.endsWith(extension));
  if (hits.length !== 1) throw Error("Unexpected output for " + extension);
  return "dist/assets/" + hits[0];
}
const campus = JSON.parse(read(asset(".json")));
const images = {};
for (const file of ["/mark.svg", ...campus.floors.map((f) => f.mapAssetPath)]) {
  images[file] = url("dist" + file, "image/svg+xml");
}
const data = JSON.stringify({ campus, images }).replaceAll("<", "\\u003c");
const css = read(asset(".css")).replace(
  /url\((["']?)\/assets\/([^"')]+\.woff2)\1\)/g,
  (_, quote, file) => "url(" + url("dist/assets/" + file, "font/woff2") + ")",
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
const html = read("dist/index.html")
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
writeFileSync("release/Hush.html", html);
writeFileSync("dist/ThirdPartyNotices.txt", licenses);
await build({
  entryPoints: ["scripts/room.ts"],
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  outfile: "release/Hush-room.mjs",
  minify: true,
  banner: {
    js: "/*! qrcode-generator, Copyright (c) 2009 Kazuhiko Arase. MIT. See ThirdPartyNotices.txt */",
  },
});
writeFileSync(
  "release/ThirdPartyNotices.txt",
  licenses + "\n\nqrcode-generator\n" + read("scripts/qr-license.txt"),
);
const launcher = "release/同网扫码试填.command";
writeFileSync(launcher, read("scripts/start.command"));
chmodSync(launcher, 0o755);
console.log("Built release/Hush.html and the optional room server.");
