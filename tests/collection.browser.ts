import { test, expect, chromium, type Page } from "@playwright/test";
import { spawn, execFileSync, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, mkdtempSync, readFileSync, copyFileSync } from "node:fs";
import { resolve } from "node:path";

const cli = resolve(".local/collector.mjs");
const evidence = resolve(".local/multi");
mkdirSync(evidence, { recursive: true });
let cwd: string, root: string;
test.beforeEach(() => {
  cwd = mkdtempSync(evidence + "/run-");
  root = cwd + "/.local/collection-demo";
});
let child: ChildProcess;
async function start() {
  const proc = spawn(process.execPath, [cli, "serve"], {
    cwd,
    env: { ...process.env, COLLECTION_PORT: "0" },
  });
  child = proc;
  proc.stderr.pipe(process.stderr);
  return await new Promise<string>((resolve, reject) => {
    proc.stdout.on("data", (buf) => {
      const address = String(buf).match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
      if (address) resolve(address);
    });
    proc.once("exit", () => reject(Error("Test service exited early")));
  });
}
async function stop() {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  const exit = once(child, "exit");
  child.kill("SIGTERM");
  await exit;
}
function exportRows(name: string) {
  const path = root + "/exports/" + name + ".csv";
  copyFileSync(path, evidence + "/" + name + ".csv");
  const [header, ...lines] = readFileSync(path, "utf8").trim().split("\r\n");
  return lines.map((l) =>
    Object.fromEntries(header.split(",").map((h, i) => [h, l.split(",")[i]])),
  );
}
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
const answer = (p: Page, field: string, label: string) =>
  p
    .locator("." + field + " label")
    .filter({ hasText: label })
    .click();
const capture = async (p: Page, name: string) => {
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBe(true);
  await p.screenshot({
    path: evidence + "/" + name + ".png",
    fullPage: true,
    animations: "disabled",
  });
};
test("two Chrome processes, lost acknowledgement, private exports and restart", async ({
  request,
}) => {
  const browsers = [];
  try {
    const url = await start();
    for (let i = 0; i < 2; i++)
      browsers.push(await chromium.launch({ channel: "chrome" }));
    const a = await browsers[0].newPage({
      viewport: { width: 1366, height: 860 },
    });
    const b = await browsers[1].newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    const errors: string[] = [];
    for (const p of [a, b]) {
      p.on("pageerror", (e) => errors.push(e.message));
      await p.goto(url + "/#export");
      await expect(
        p.getByText("Choose a floor", { exact: true }),
      ).toBeVisible();
      await expect(p.getByText("Demo CSV exports")).toHaveCount(0);
    }
    for (const p of [a, b]) {
      await p.locator("summary").click();
      const notice = (await p.locator("details").boundingBox())!;
      expect(notice.y + notice.height).toBeLessThanOrEqual(
        (await p.locator(".workspace").boundingBox())!.y,
      );
    }
    await capture(b, "phone-overview");
    await capture(a, "overview");
    await button(a, "5F").click();
    await button(a, "Group study rooms").click();
    await answer(a, "visit", "Now");
    await answer(a, "noise", "Soft talk");
    await answer(a, "crowd", "Busy");
    await capture(a, "5F-now");
    const payloads: string[] = [];
    a.on("request", (r) => {
      if (r.method() === "POST") payloads.push(r.postData()!);
    });
    await a.route(
      "**/api/observations",
      async (route) => {
        const result = await route.fetch();
        expect(result.status()).toBe(204);
        await route.abort("failed");
      },
      { times: 1 },
    );
    await button(a, "Submit demo").click();
    await expect(a.getByRole("alert")).toContainText("not confirmed");
    await capture(a, "retry");
    await button(a, "Retry").click();
    await expect(a.locator(".finish code")).toBeVisible();
    expect(payloads).toHaveLength(2);
    expect(payloads[0]).toBe(payloads[1]);
    const first = JSON.parse(payloads[0]);
    expect(await a.locator(".finish code").innerText()).toEqual(
      first.row.reportId,
    );
    await button(b, "6F").tap();
    await b.locator("[data-place=n6-f]").tap();
    await answer(b, "visit", "Typical");
    await answer(b, "slot", "Morning");
    await answer(b, "day", "Weekend");
    await answer(b, "recency", "Past 7 days");
    await answer(b, "noise", "2Quiet");
    await answer(b, "crowd", "Not sure");
    await capture(b, "6F-typical");
    await button(b, "Submit demo").tap();
    await expect(b.locator(".finish code")).toBeVisible();
    await capture(b, "saved");
    await button(b, "Done").tap();
    await expect(b.locator("details")).toHaveCount(0);
    expect(await b.evaluate(() => localStorage.length)).toBe(0);
    for (const p of [a, b]) {
      expect(
        await p.evaluate(async () => (await fetch("/team/snapshot")).status),
      ).toBe(401);
      expect(
        await p.evaluate(async () => (await fetch("/api/observations")).status),
      ).toBe(404);
    }
    for (const endpoint of [
      "/.local/collection-demo/team.key",
      "/demo.sqlite",
      "/exports/Observations.csv",
      "/api/observations?all=1",
      "/team/snapshot?key=test",
      "/api/room",
    ])
      expect((await request.get(url + endpoint)).status()).toBe(404);
    expect(
      (
        await request.get(url + "/team/snapshot", {
          headers: { Authorization: "Bearer invalid" },
        })
      ).status(),
    ).toBe(401);
    expect(
      (
        await request.post(url + "/team/review", {
          data: { action: "remove", id: first.row.reportId },
        })
      ).status(),
    ).toBe(401);
    const post = (data: unknown) =>
      request.post(url + "/api/observations", { data });
    expect(
      (await post({ ...first, row: { ...first.row, noiseLevel: 4 } })).status(),
    ).toBe(409);
    expect(
      (
        await post({
          ...first,
          row: { ...first.row, reportId: "b".repeat(32), floorId: "library-6" },
        })
      ).status(),
    ).toBe(422);
    expect(
      (
        await request.post(url + "/api/observations", {
          data: first,
          headers: { Origin: "https://example.org" },
        })
      ).status(),
    ).toBe(403);
    expect((await post({ field: "x".repeat(2100) })).status()).toBe(413);
    const run = (...args: string[]) =>
      execFileSync(process.execPath, [cli, "export", ...args], {
        cwd,
        encoding: "utf8",
      });
    expect(run()).toContain("2 observations");
    const places = exportRows("Places"),
      rows = exportRows("Observations");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      floor_id: "library-5",
      place_id: "w5-groups",
      report_type: "live",
      noise_level: "3",
      crowd_level: "Busy",
      request_id: first.row.reportId,
    });
    expect(rows[0].observed_at).toBe(first.row.submittedAt);
    expect(rows[1]).toMatchObject({
      floor_id: "library-6",
      place_id: "n6-f",
      report_type: "typical",
      time_block: "morning",
      observed_at: "",
      noise_level: "2",
      crowd_level: "",
    });
    for (const r of rows)
      expect(
        places.filter(
          (p) =>
            p.place_id === r.place_id &&
            p.floor_id === r.floor_id &&
            p.map_revision === r.map_revision,
        ),
      ).toHaveLength(1);
    expect(places).toHaveLength(7);
    const summary = exportRows("Summary"),
      coverage = exportRows("Coverage");
    expect(summary).toHaveLength(56);
    expect(coverage).toHaveLength(7);
    expect(coverage.find((c) => c.place_id === "n6-f")).toMatchObject({
      morning: expect.stringContaining(
        "Typical 0 complete / 1 partial / need 3",
      ),
    });
    expect(
      summary.find(
        (c) =>
          c.place_id === "n6-f" &&
          c.report_type === "typical" &&
          c.time_block === "morning",
      ),
    ).toMatchObject({
      noise_median: "2",
      crowd_n: "0",
      crowd_median: "",
      crowd_missing_fraction: "1",
    });
    const old = JSON.parse(readFileSync(root + "/team.key", "utf8"));
    await stop();
    const next = await start();
    expect(
      (
        await request.get(next + "/team/snapshot", {
          headers: { Authorization: "Bearer " + old.secret },
        })
      ).status(),
    ).toBe(401);
    expect(
      (
        await request.post(next + "/api/observations", { data: first })
      ).status(),
    ).toBe(204);
    expect(run()).toContain("2 observations");
    expect(exportRows("Observations")).toEqual(rows);
    run("exclude", rows[0].request_id);
    run("remove", rows[1].request_id);
    expect(run()).toContain("1 observations");
    expect(readFileSync(root + "/exports/Observations.csv", "utf8")).toContain(
      ",excluded",
    );
    await b.goto(next);
    await button(b, "5F").tap();
    await button(b, "Add a pin").tap();
    const target = b.locator('[data-zone="1"]');
    const box = (await target.boundingBox())!;
    await target.tap({
      position: { x: box.width * 0.81, y: box.height * 0.28 },
    });
    await button(b, "Use this area").tap();
    await answer(b, "visit", "Now");
    await answer(b, "noise", "Soft talk");
    await answer(b, "crowd", "Busy");
    await b.context().setOffline(true);
    await button(b, "Submit demo").tap();
    await expect(button(b, "Retry")).toBeVisible();
    await b.context().setOffline(false);
    await button(b, "Retry").tap();
    await expect(b.locator(".finish code")).toBeVisible();
    expect(run()).toContain("2 observations");
    expect(readFileSync(root + "/exports/Observations.csv", "utf8")).toContain(
      ",pending-library-5-1-",
    );
    for (let i = 0; i < 58; i++)
      expect(
        (
          await request.post(next + "/api/observations", { data: first })
        ).status(),
      ).toBe(204);
    expect(
      (
        await request.post(next + "/api/observations", { data: first })
      ).status(),
    ).toBe(429);
    expect(errors).toEqual([]);
  } finally {
    await Promise.all(browsers.map((b) => b.close()));
    await stop();
  }
});

test("optional feedback, other areas, review permissions and durable decisions", async ({
  request,
}) => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const url = await start();
    const student = await browser.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    const team = await browser.newPage({
      viewport: { width: 1300, height: 925 },
    });
    const errors: string[] = [];
    for (const p of [student, team])
      p.on("pageerror", (e) => errors.push(e.message));
    await student.goto(url);
    await button(student, "5F").tap();
    await button(student, "Zoom in").tap();
    await button(student, "Add a pin").tap();
    const target = student.locator('[data-zone="1"]');
    const box = (await target.boundingBox())!;
    await target.tap({
      position: { x: box.width * 0.81, y: box.height * 0.28 },
    });
    await button(student, "Use this area").tap();
    await answer(student, "visit", "Now");
    await answer(student, "noise", "Very quiet");
    await button(student, "Feedback / Report an issue").tap();
    await student.locator("select[name=topic]").selectOption("Map or area");
    await student
      .locator("textarea")
      .fill("The row of tables beside the window looks like one area.");
    await capture(student, "feedback");
    await button(student, "Send feedback").tap();
    await button(student, "Back to check-in").tap();
    await expect(student.locator(".noise input:checked")).toHaveCount(1);
    await answer(student, "crowd", "Busy");
    await button(student, "Submit demo").tap();
    await button(student, "Add another spot").tap();
    await expect(student.locator(".detailFrame")).toHaveAttribute(
      "data-zoom",
      "1.6",
    );
    await student.locator("[data-place=n505]").tap();
    await answer(student, "visit", "Typical");
    await answer(student, "slot", "Morning");
    await answer(student, "day", "Weekend");
    await answer(student, "recency", "Past 7 days");
    await answer(student, "noise", "Very quiet");
    await answer(student, "crowd", "Busy");
    await button(student, "Submit demo").tap();
    await expect(student.locator("[data-suggest]")).toHaveCount(3);
    await capture(student, "other-areas");
    await button(student, "See all 6 other areas").tap();
    await expect(student.locator("[data-suggest=n505]")).toHaveCount(0);
    await student.locator("[data-suggest=n6-f]").tap();
    await expect(student.locator(".where")).toContainText("6F · N");
    await expect(student.locator("input:checked")).toHaveCount(0);
    await answer(student, "visit", "Now");
    await answer(student, "noise", "Soft talk");
    await answer(student, "crowd", "Busy");
    await button(student, "Submit demo").tap();
    await button(student, "Another time here").tap();
    await expect(
      student.locator(
        ".slot input:checked,.crowd input:checked,.noise input:checked",
      ),
    ).toHaveCount(0);
    await expect(student.locator(".where")).toContainText("6F · N");
    await answer(student, "slot", "Morning");
    await answer(student, "day", "Weekend");
    await answer(student, "recency", "Past 7 days");
    await answer(student, "noise", "Soft talk");
    await answer(student, "crowd", "Full");
    await button(student, "Submit demo").tap();
    await button(student, "Done").tap();
    await button(student, "Start again").tap();
    expect((await request.get(url + "/api/feedback")).status()).toBe(404);
    expect((await request.get(url + "/team/queue")).status()).toBe(401);
    expect(
      (await request.post(url + "/team/decision", { data: {} })).status(),
    ).toBe(401);
    expect((await request.post(url + "/team/pass")).status()).toBe(401);
    const issuePass = () =>
      execFileSync(process.execPath, [cli, "review"], { cwd, encoding: "utf8" })
        .trim()
        .split("\n")
        .at(-1)!;
    const pass = issuePass();
    const headers = { Authorization: "Bearer " + pass };
    expect(
      (await request.get(url + "/team/snapshot", { headers })).status(),
    ).toBe(403);
    await team.goto(url + "/review");
    await team.getByLabel("临时码").fill(pass);
    await button(team, "进入审核").click();
    await team.getByRole("button", { name: /候选区 · / }).click();
    await expect(
      team.getByText(
        "The row of tables beside the window looks like one area.",
      ),
    ).toBeVisible();
    await team.getByLabel("审核意见").selectOption("merge/n505");
    await capture(team, "team-review");
    await button(team, "记录意见").click();
    await expect(team.getByText("当前没有需要检查的区域。")).toBeVisible();
    await team.getByRole("button", { name: /反馈 · / }).click();
    await button(team, "标为已处理").click();
    await expect(button(team, "重新打开")).toBeVisible();
    await capture(team, "inbox");
    issuePass();
    expect((await request.get(url + "/team/queue", { headers })).status()).toBe(
      401,
    );
    await stop();
    await start();
    execFileSync(process.execPath, [cli, "export"], { cwd });
    const exported = (name: string) =>
      readFileSync(root + "/exports/" + name + ".csv", "utf8");
    expect(exported("Feedback")).toContain(",1,demo");
    expect(exported("AreaHistory")).toContain(",merge,n505,");
    expect(exported("Observations")).not.toContain("window looks");
    expect(exported("Observations")).toContain(",pending-library-5-1-");
    expect(errors).toEqual([]);
  } finally {
    await browser.close();
    await stop();
  }
});
