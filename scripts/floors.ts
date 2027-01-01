import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Plan } from "../src/floors/Plan";
import { build } from "esbuild";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  readdirSync,
} from "node:fs";
import { floors } from "../src/floors/levels";
import {
  prepare,
  prepareDetails,
  prepareNote,
  accessSchema,
  reviewDetails,
} from "../src/floors/geometry";

const read = (path: string) => readFileSync(path, "utf8");
const test = process.argv.includes("--fixture");
const input = test ? ".local/floor-tests/input" : ".local/floor-geometry";
const output = test
  ? ".local/floor-tests/fixture.html"
  : "release/Campus-Floors.html";
mkdirSync(input, { recursive: true });
mkdirSync("release", { recursive: true });
const files = readdirSync(input);
if (
  files.some(
    (f) => f !== ".DS_Store" && !floors.some((a) => a.floorId + ".json" === f),
  )
)
  throw Error("Use only one normalized geometry JSON per listed floor");
const policy =
  !test && existsSync(".local/floor-use.json")
    ? accessSchema.parse(JSON.parse(read(".local/floor-use.json")))
    : undefined;
if (
  policy &&
  Object.keys(policy.floors).some((id) => !floors.some((f) => f.floorId === id))
)
  throw Error("Unrecognized floor in access settings");
const sheets = floors.map((f) => {
  const path = input + "/" + f.floorId + ".json";
  const drawing = existsSync(path) ? prepare(f, JSON.parse(read(path))) : null;
  const overlay = ".local/room-details/" + f.floorId + ".json";
  const rawDetails =
    !test && drawing && existsSync(overlay)
      ? prepareDetails(drawing, JSON.parse(read(overlay)))
      : undefined;
  const use = policy?.floors[f.floorId];
  if (use && (!drawing || !rawDetails))
    throw Error("Missing drawing for review overlay");
  const details =
    use && rawDetails && drawing
      ? reviewDetails(drawing, rawDetails, use, policy!.revision)
      : rawDetails;
  const noteFile = ".local/floor-notes/" + f.floorId + ".json";
  const note =
    !test && drawing && existsSync(noteFile)
      ? prepareNote(drawing, JSON.parse(read(noteFile)))
      : undefined;
  return { ...f, drawing, details, note };
});
if (!test) {
  writeFileSync(
    ".local/campus-sheets.json",
    JSON.stringify({
      revision: policy?.mapRevision,
      sheets: sheets.map(({ drawing, details, floorId, label }) => ({
        drawing,
        details,
        floorId,
        label,
      })),
    }),
    { mode: 0o600 },
  );
  for (const { drawing, floorId, details } of sheets) {
    if (!drawing) continue;
    if (details) {
      const out = "release/Room-SVG/" + drawing.revision;
      mkdirSync(out, { recursive: true, mode: 0o700 });
      writeFileSync(
        out + "/" + floorId + ".svg",
        renderToStaticMarkup(
          createElement(Plan, { drawing, details, standalone: true }),
        ),
        { mode: 0o600 },
      );
    }
    const folder = "release/Floor-SVG/" + drawing.revision;
    mkdirSync(folder, { recursive: true, mode: 0o700 });
    writeFileSync(
      folder + "/" + floorId + ".svg",
      renderToStaticMarkup(createElement(Plan, { drawing, standalone: true })),
      { mode: 0o600 },
    );
  }
}
const bundle = await build({
  entryPoints: ["src/floors/Atlas.tsx"],
  platform: "browser",
  bundle: true,
  jsx: "automatic",
  format: "iife",
  write: false,
  minify: true,
  define: { "process.env.NODE_ENV": '"production"' },
});

const css = read("src/floors/atlas.css");
const js = bundle.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
function writePage(file: string, data: typeof sheets) {
  const payload = JSON.stringify({ test, sheets: data }).replaceAll(
    "<",
    "\\u003c",
  );
  writeFileSync(
    file,
    `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'none'; form-action 'none'; base-uri 'none'">
<title>Hush · 分层底图核对</title><style>${css}</style></head><body>
<div id="root"></div><script type="application/json" id="sheets">${payload}</script>
<script>${js}</script></body></html>`,
    { mode: 0o600 },
  );
}
writePage(output, sheets);
// Build from an allowlist so the outline handoff contains no hidden room detail.
if (!test)
  writePage(
    "release/Campus-Outlines.html",
    sheets.map(({ floorId, label, sourceUp, drawing }) => ({
      floorId,
      label,
      sourceUp,
      drawing,
      details: undefined,
      note: undefined,
    })),
  );
console.log(
  output,
  sheets.filter((f) => f.drawing).length + "/11 local drawings",
);
