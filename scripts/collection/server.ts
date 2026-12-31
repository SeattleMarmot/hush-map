import { createServer, type IncomingMessage } from "node:http";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { z } from "zod";
import { openStore } from "./store";

const host = "127.0.0.1";
const review = z.strictObject({
  action: z.enum(["exclude", "remove"]),
  id: z.string().regex(/^[a-f0-9]{32}$/),
});
async function body(req: IncomingMessage) {
  let size = 0;
  const parts: Buffer[] = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 2048) return;
    parts.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(parts).toString("utf8"));
  } catch {
    return;
  }
}
export function serve(port: number, dir: string, html: string) {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const store = openStore(dir + "/demo.sqlite");
  const secret = randomBytes(32).toString("hex");
  let origin = "",
    reset = 0,
    used = 0;
  const server = createServer(
    { requestTimeout: 10000, headersTimeout: 8000, maxHeaderSize: 8192 },
    async (req, res) => {
      function finish(status: number, data = "", mime = "text/plain") {
        res.writeHead(status, {
          "Content-Type": mime + "; charset=utf-8",
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
          "X-Frame-Options": "DENY",
          "Referrer-Policy": "no-referrer",
          "Cross-Origin-Resource-Policy": "same-origin",
          "Permissions-Policy": "geolocation=(), camera=(), microphone=()",
        });
        res.end(data);
      }
      try {
        if (
          "http://" + req.headers.host !== origin ||
          (req.headers.origin !== undefined && req.headers.origin !== origin) ||
          (req.headers["sec-fetch-site"] &&
            !["same-origin", "none"].includes(req.headers["sec-fetch-site"]))
        )
          return finish(403);
        if (req.method === "GET" && req.url === "/")
          return finish(200, html, "text/html");
        const team = req.url === "/team/snapshot" || req.url === "/team/review";
        if (team) {
          const actual = Buffer.from(req.headers.authorization ?? "");
          const expected = Buffer.from("Bearer " + secret);
          if (
            actual.length !== expected.length ||
            !timingSafeEqual(actual, expected)
          )
            return finish(401);
          if (req.url === "/team/snapshot" && req.method === "GET")
            return finish(
              200,
              JSON.stringify(store.snapshot()),
              "application/json",
            );
        }
        if (
          req.method !== "POST" ||
          !(req.url === "/api/observations" || req.url === "/team/review")
        )
          return finish(404);
        if (!team) {
          if (Date.now() >= reset) {
            reset = Date.now() + 60000;
            used = 0;
          }
          if (++used > 60) {
            res.setHeader(
              "Retry-After",
              Math.ceil((reset - Date.now()) / 1000),
            );
            return finish(429);
          }
        }
        if (req.headers["content-type"] !== "application/json")
          return finish(415);
        if (Number(req.headers["content-length"]) > 2048) return finish(413);
        const input = await body(req);
        if (input === undefined) return finish(400);
        if (team) {
          const result = review.safeParse(input);
          return finish(
            result.success
              ? store.review(result.data.action, result.data.id)
              : 422,
          );
        }
        finish(store.submit(input));
      } catch {
        finish(503);
      }
    },
  );
  const timer = setInterval(() => store.sweep(), 60000);
  timer.unref();
  server.on("close", () => {
    clearInterval(timer);
    store.close();
  });
  server.listen(port, host, () => {
    const address = server.address();
    if (!address || typeof address === "string")
      throw Error("No local address");
    origin = "http://" + host + ":" + address.port;
    writeFileSync(
      dir + "/team.key",
      JSON.stringify({ port: address.port, secret }),
      { mode: 0o600 },
    );
    console.log("Fictional demo only · " + origin + "/");
  });
  return server;
}

export async function teamRequest(dir: string, action?: string, id?: string) {
  const key = z
    .strictObject({
      port: z.int().min(1).max(65535),
      secret: z.string().regex(/^[a-f0-9]{64}$/),
    })
    .parse(JSON.parse(readFileSync(dir + "/team.key", "utf8")));
  const response = await fetch(
    "http://" +
      host +
      ":" +
      key.port +
      "/team/" +
      (action ? "review" : "snapshot"),
    {
      method: action ? "POST" : "GET",
      redirect: "error",
      signal: AbortSignal.timeout(5000),
      headers: {
        authorization: "Bearer " + key.secret,
        "content-type": "application/json",
      },
      body: action ? JSON.stringify({ action, id }) : undefined,
    },
  );
  if (!response.ok)
    throw Error("Team request rejected (" + response.status + ")");
  return response;
}
