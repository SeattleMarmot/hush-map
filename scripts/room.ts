import { createServer } from "node:http";
import { randomBytes, createHash } from "node:crypto";
import { networkInterfaces } from "node:os";
import { execFile } from "node:child_process";
import {
  readFileSync,
  existsSync,
  writeFileSync,
  renameSync,
  mkdirSync,
} from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import qrcode from "qrcode-generator";
import { z } from "zod";
import {
  inputSchema,
  reportSchema,
  campusSchema,
} from "../src/domain/validation";
import raw from "../src/data/campus.demo.json";
import type { Observation } from "../src/domain/types";

const campus = campusSchema.parse(raw);
const base = fileURLToPath(new URL(".", import.meta.url));
const db = process.env.HUSH_DATA_DIR || join(base, "room-data");
const store = join(db, campus.campusId + "-" + campus.mapRevision + ".json");
const lan = process.argv.includes("--lan");
const room = "/r/" + randomBytes(12).toString("hex");
const local = "127.0.0.1";
const privateIP = (ip: string) =>
  /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);
const ips = lan
  ? Object.values(networkInterfaces())
      .flat()
      .flatMap((i) =>
        i?.family === "IPv4" && privateIP(i.address) && !i.internal
          ? [i.address]
          : [],
      )
  : [];
const addresses = [local, ...new Set(ips)];
const page = readFileSync(join(base, "Hush.html"), "utf8").replace(
  "<head>",
  "<head><script>window.hushRoom=" + JSON.stringify(room) + "</script>",
);
const reports: Observation[] = existsSync(store)
  ? z.array(reportSchema).parse(JSON.parse(readFileSync(store, "utf8")))
  : [];
if (
  reports.some(
    (r) =>
      r.source !== "demoSession" ||
      !r.reporter ||
      r.mapRevision !== campus.mapRevision ||
      !campus.places.some((p) => p.placeId === r.placeId),
  )
)
  throw Error("Unexpected room data. Check " + store);

function save(record: Observation) {
  mkdirSync(db, { recursive: true, mode: 0o700 });
  const temp = store + "." + process.pid + ".tmp";
  writeFileSync(temp, JSON.stringify([...reports, record]), {
    mode: 0o600,
    flush: true,
  });
  renameSync(temp, store);
  reports.push(record);
}
function qr(url: string) {
  const code = qrcode(0, "M");
  code.addData(url);
  code.make();
  return code.createSvgTag({ cellSize: 6, margin: 24, scalable: true });
}
function hostPage(port: number) {
  const home = "http://" + local + ":" + port + room;
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>Hush · 同网试填</title><style>
body{font:16px/1.6 system-ui,sans-serif;color:#22223a;background:#f7f7fc;margin:0}
main{max-width:680px;padding:4vh 6vw;margin:auto}h1{font-size:28px;margin:0}
h1 span,a{color:#5834c7}div{display:flex;flex-wrap:wrap;gap:16px}
section{flex:1;min-width:220px;text-align:center;background:white;border-radius:18px;padding:14px}svg{width:min(100%,250px);display:block;margin:auto}section a{display:block;font-size:13px;overflow-wrap:anywhere}p{color:#50516a}.open{display:inline-block;margin:20px 0;color:white;background:#6443dc;border-radius:12px;padding:10px 16px;text-decoration:none}
</style><main><h1><span>Hush</span> · 同网试填</h1>
<p>演示用的地图和设施尚未核实。请用虚构反馈。打开完整调研时，提交前看不到其他评分。</p>
${ips.length === 0 ? "<p>当前仅可在本机打开。若要用手机，连接同一私人 Wi-Fi 后以 --lan 启动。</p>" : ""}
${(ips.length ? ips : [local])
  .map((ip) => {
    const root = "http://" + ip + ":" + port + room;
    return (
      "<div>" +
      [
        ["完整调研", "#survey"],
        ["快速反馈", "#map"],
      ]
        .map(
          ([label, hash]) =>
            "<section><b>" +
            label +
            "</b>" +
            qr(root + hash) +
            '<a href="' +
            root +
            hash +
            '">' +
            root +
            hash +
            "</a></section>",
        )
        .join("") +
      "</div>"
    );
  })
  .join("")}
<a class="open" href="${home}#find" target="_blank" rel="noreferrer">查看共享推荐 ↗</a>
<p>仅限可信小组，持有链接的人可以查看演示数据并提交。电脑保持唤醒，终端按 Control + C 停止。下次启动会换链接，已有记录保存在 room-data 文件夹。</p></main></html>`;
}
const submission = z.strictObject({
  device: z.string().regex(/^[0-9a-f]{32}$/),
  report: inputSchema,
});
const attempts = new Map<string, number[]>();
let port = 0;
const server = createServer(async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  const send = (status: number, body: unknown) => {
    const html = typeof body === "string";
    res.writeHead(status, {
      "Content-Type":
        (html ? "text/html" : "application/json") + "; charset=utf-8",
    });
    res.end(html ? body : JSON.stringify(body));
  };
  const remote = req.socket.remoteAddress ?? "";
  const host = req.headers.host;
  if (
    !addresses.some((ip) => host === ip + ":" + port) ||
    (remote !== local && !privateIP(remote))
  )
    return send(403, {});
  if (
    req.method === "GET" &&
    req.url === "/" &&
    remote === local &&
    host === local + ":" + port
  )
    return send(200, hostPage(port));
  if (req.method === "GET" && req.url === room) return send(200, page);
  if (req.url !== room + "/reports") return send(404, {});
  if (req.method === "GET") return send(200, { reports, now: Date.now() });
  if (
    req.method !== "POST" ||
    req.headers["content-type"] !== "application/json" ||
    req.headers.origin !== "http://" + host
  )
    return send(403, {});
  const recent = (attempts.get(remote) ?? []).filter(
    (t) => t > Date.now() - 60000,
  );
  if (recent.length >= 60) return send(429, {});
  attempts.set(remote, [...recent, Date.now()]);
  try {
    let body = "";
    req.setEncoding("utf8");
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 4096) return send(413, {});
    }
    const { device, report } = submission.parse(JSON.parse(body));
    const { requestId, floorId, ...input } = report;
    if (
      !campus.places.some(
        (p) =>
          p.placeId === input.placeId &&
          p.floorId === floorId &&
          p.mapRevision === input.mapRevision,
      )
    )
      return send(400, {});
    const previous = reports.find((r) => r.reportId === requestId);
    const stamp = previous?.submittedAt ?? new Date().toISOString();
    // No device string, IP or free text is written to disk. Scope the alias to one place.
    const reporter = createHash("sha256")
      .update(device + "/" + input.placeId)
      .digest("hex");
    const record = reportSchema.parse({
      ...input,
      ...(input.reportType === "live" && { observedAt: stamp }),
      source: "demoSession",
      submittedAt: stamp,
      reporter,
      reportId: requestId,
    });
    if (previous && JSON.stringify(record) !== JSON.stringify(previous))
      return send(409, {});
    if (!previous) {
      if (reports.length >= 3000) return send(507, {});
      try {
        save(record);
      } catch {
        return send(500, {});
      }
    }
    send(200, { report: previous ?? record, reports, now: Date.now() });
  } catch {
    send(400, {});
  }
});
server.requestTimeout = 15000;
server.listen(
  Number(process.env.HUSH_PORT ?? 4329),
  ips.length ? "0.0.0.0" : local,
  () => {
    const addr = server.address();
    if (typeof addr !== "object" || !addr) return;
    port = addr.port;
    const url = "http://" + local + ":" + port;
    console.log("Hush host " + url + "/");
    console.log("Hush demo " + url + room);
    for (const ip of ips)
      console.log("Survey http://" + ip + ":" + port + room + "#survey");
    console.log("Keep this window open. Press Control + C to stop.");
    if (process.argv.includes("--open") && process.platform === "darwin")
      execFile("open", [url + "/"]);
  },
);
