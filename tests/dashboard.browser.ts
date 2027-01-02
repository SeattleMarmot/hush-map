import { test, expect } from "@playwright/test";
import { pathToFileURL } from "node:url";
import { mkdtempSync } from "node:fs";
import { resolve } from "node:path";
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import { context } from "../src/dashboard/signals";
const local = process.env.PRIVATE_MAP === "1";
for (const width of [1366, 930, 390, 320]) {
  test("map and rankings stay linked at " + width, async ({ browser }) => {
    const p = await browser.newPage({
      viewport: { width, height: width === 320 ? 680 : 864 },
      isMobile: width < 500,
      hasTouch: width < 500,
      offline: true,
      reducedMotion: "reduce",
    });
    const errors: string[] = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("request", (r) => {
      if (/^http/.test(r.url())) errors.push(r.url());
    });
    const button = (name: string) =>
      p.getByRole("button", { name, exact: true });
    await p.goto(
      pathToFileURL(
        resolve("release/" + (local ? "Hush-Campus" : "Hush") + ".html"),
      ).href,
    );
    await expect(p.locator(".floorRail button")).toHaveCount(11);
    await expect(p.locator("[data-result]")).toHaveCount(7);
    await expect(p.locator(".surveyPane")).toBeInViewport();
    expect(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    if (width > 820) {
      const m = (await p.locator(".mapDesk").boundingBox())!,
        r = (await p.locator(".indexDesk").boundingBox())!;
      expect(m.x + m.width).toBeLessThan(r.x);
      expect(r.y).toBe(m.y);
    }
    for (const id of [
      "n6-e",
      "w5-groups",
      "n6-d",
      "n5-c",
      "n5-a",
      "n505",
      "n6-f",
    ]) {
      await p.locator('[data-result="' + id + '"]').click();
      const pin = p.locator('[data-pin="' + id + '"]');
      await expect(pin).toHaveAttribute("aria-pressed", "true");
      await expect(pin).toBeInViewport();
      await expect(p.locator(".surveyPane")).toHaveAttribute(
        "data-zoom",
        "2.65",
      );
      expect(
        await p.locator(".rankRow[aria-pressed=true] strong").innerText(),
      ).toEqual(await p.locator(".mapFocus strong").innerText());
      expect(
        await p.locator(".rankRow[aria-pressed=true] .rankNumber").innerText(),
      ).toEqual(await pin.evaluate((el) => el.firstChild!.textContent));
    }
    await button("Fit map").click();
    await button("Locate Library D").click();
    await expect(p.locator('[data-result="n6-d"]')).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await p.getByRole("combobox").selectOption("Individual Work");
    await p.locator(".atSpot").click();
    await expect(p.locator(".entry form h2")).toHaveText("Library D");
    await expect(p.locator(".rankList")).toHaveCount(0);
    await button("Back to map").click();
    await expect(p.locator('[data-pin="n6-d"]')).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(p.getByRole("combobox")).toHaveValue("Individual Work");
    await p.getByRole("combobox").selectOption("Online Meeting");
    await expect(p.locator("[data-result]")).toHaveCount(1);
    await p.locator(".rankRow").click();
    await expect(p.locator(".mapFocus")).toContainText("Group study rooms");
    await button("Now only").click();
    await expect(p.locator(".rankRow")).toHaveCount(0);
    await p.locator(".stackSwitch").click();
    await expect(p.locator(".floorStack g")).toHaveCount(11);
    await button("View 7F").press("Enter");
    await expect(button("7F")).toHaveAttribute("aria-pressed", "true");
    await expect(p.locator("[data-pin]")).toHaveCount(0);
    if (local) {
      const data = await p.evaluate(() =>
        window.hushOffline!.localMap!.sheets.flatMap(
          (s) => s.details.use?.meetingRooms ?? [],
        ),
      );
      expect(data).toHaveLength(13);
      for (const code of data) {
        await p.getByLabel("Search campus").fill(code);
        await p.getByLabel("Search campus").press("Enter");
        await expect(p.locator(".mapFocus")).toContainText(code);
        await expect(p.locator('[data-room="' + code + '"]')).toBeInViewport();
        await expect(p.locator(".atSpot")).toHaveCount(0);
      }
    }
    await p.getByLabel("Search campus").fill("Library E");
    await p.getByLabel("Search campus").press("Enter");
    await expect(p.locator(".mapFocus")).toContainText("Library E");
    await p.getByRole("link", { name: "Check in" }).click();
    await expect(p.locator(".entry")).toContainText("Choose a floor");
    expect(errors).toEqual([]);
    await p.close();
  });
}
test("a blind survey, the review desk and a fresh browser agree on the same area", async ({
  browser,
  request,
}) => {
  const cwd = mkdtempSync(resolve(".local/test-dashboard-")),
    cli = resolve(".local/unified/collector.mjs");
  const child = spawn(process.execPath, [cli, "serve", "--unified"], {
    cwd,
    env: { ...process.env, COLLECTION_PORT: "0" },
  });
  try {
    const url = await new Promise<string>((ok, fail) => {
      child.stdout.on("data", (v) =>
        ok(v.toString().match(/http:\/\/127\.0\.0\.1:\d+/)[0]),
      );
      child.once("exit", () => fail(Error("Unexpected server exit")));
      child.stderr.pipe(process.stderr);
    });
    const worker = await browser.newPage(),
      map = await browser.newPage();
    await map.goto(url);
    await expect(map.locator(".rankEmpty")).toBeVisible();
    await expect(map.locator("[data-result]")).toHaveCount(0);
    const { day, block } = context(Date.now());
    for (let i = 0; i < 3; i++) {
      const p = await browser.newPage();
      await p.goto(url + "/#survey");
      await expect(p.locator(".indexDesk")).toHaveCount(0);
      await p.getByRole("button", { name: "5F", exact: true }).click();
      await p.locator('[data-campus-pin="n505"]').click();
      for (const value of [
        "typical",
        day,
        block,
        "past_7_days",
        "2",
        "Busy",
        "Yes",
      ])
        await p.locator('input[value="' + value + '"]').click();
      await p.getByRole("button", { name: "Submit demo" }).click();
      await expect(p.locator(".receipt")).toBeVisible();
      await p.close();
    }
    const feed = async () =>
      await (await request.get(url + "/api/conditions")).json();
    expect((await feed()).areas).toEqual({});
    expect((await request.get(url + "/team/queue")).status()).toBe(401);
    const pass = execFileSync(process.execPath, [cli, "review", "--unified"], {
      cwd,
      encoding: "utf8",
    })
      .trim()
      .split("\n")
      .at(-1)!;
    await worker.goto(url + "/review");
    await worker.getByLabel("临时码").fill(pass);
    await worker.getByRole("button", { name: "进入审核" }).click();
    await worker
      .locator("aside button")
      .filter({ hasText: "Academic Commons" })
      .click();
    const act = async (choice: string) => {
      await worker.getByLabel("审核意见").selectOption(choice);
      await worker.getByRole("button", { name: "记录意见" }).click();
    };
    await act("keep");
    await expect
      .poll(async () => (await feed()).areas.n505?.typical?.count)
      .toBe(3);
    expect(JSON.stringify(await feed())).not.toMatch(
      /request_id|submitted_at|observation_id|feedback|client_at|session/,
    );
    await map.reload();
    await expect(map.locator('[data-result="n505"]')).toContainText("Typical");
    await map.locator(".rankRow").click();
    await expect(map.locator(".mapFocus")).toContainText("Academic Commons");
    await act("open");
    await expect.poll(async () => (await feed()).areas).toEqual({});
    await map.reload();
    await expect(map.locator(".rankEmpty")).toBeVisible();
    await map.close();
    await worker.close();
  } finally {
    if (child.exitCode === null) {
      child.kill();
      await once(child, "exit");
    }
  }
});
