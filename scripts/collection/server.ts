import type { CampusPack } from "../../src/collection/campus";
import { createServer, type IncomingMessage } from "node:http";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { z } from "zod";
import { queue } from "./review";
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
export function serve(
  port: number,
  dir: string,
  html: string,
  desk: string,
  pack?: CampusPack,
) {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const store = openStore(
    dir +
      (pack && pack.revision !== "illustration-1"
        ? "/private-v2.sqlite"
        : "/demo-v2.sqlite"),
    undefined,
    Date.now,
    pack,
  );
  const secret = randomBytes(32).toString("hex");
  let pass = "",
    expires = 0;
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
        if (pack && req.method === "GET" && req.url === "/api/conditions")
          return finish(200, JSON.stringify(store.feed()), "application/json");
        if (req.method === "GET" && req.url === "/review")
          return finish(200, desk, "text/html");
        const team = [
          "/team/pass",
          "/team/queue",
          "/team/decision",
          "/team/snapshot",
          "/team/review",
        ].includes(req.url ?? "");
        if (team) {
          const actual = Buffer.from(req.headers.authorization ?? "");
          const matches = (value: string) => {
            const expected = Buffer.from("Bearer " + value);
            return (
              actual.length === expected.length &&
              timingSafeEqual(actual, expected)
            );
          };
          const owner = matches(secret);
          const reviewer = pass !== "" && Date.now() < expires && matches(pass);
          if (!owner && !reviewer) return finish(401);
          if (req.url === "/team/queue" && req.method === "GET")
            return finish(
              200,
              JSON.stringify(queue(store.snapshot())),
              "application/json",
            );
          if (!owner && req.url !== "/team/decision") return finish(403);
          if (req.url === "/team/pass" && req.method === "POST") {
            pass = randomBytes(16).toString("hex");
            expires = Date.now() + 1800000;
            return finish(
              200,
              JSON.stringify({ pass, url: origin + "/review" }),
              "application/json",
            );
          }
          if (req.url === "/team/snapshot" && req.method === "GET")
            return finish(
              200,
              JSON.stringify(store.snapshot()),
              "application/json",
            );
        }
        if (
          req.method !== "POST" ||
          ![
            "/api/feedback",
            "/api/observations",
            "/team/review",
            "/team/decision",
          ].includes(req.url ?? "")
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
        if (req.url === "/api/feedback") return finish(store.feedback(input));
        if (req.url === "/team/decision") return finish(store.decide(input));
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
      (action === "pass" ? "pass" : action ? "review" : "snapshot"),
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
