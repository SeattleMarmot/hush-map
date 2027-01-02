import { test, expect, type Page } from "@playwright/test";
import { spawn } from "node:child_process";
import { pathToFileURL } from "node:url";
import { join, resolve } from "node:path";
import { readdirSync, readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { intents } from "../src/domain/matching";

const btn = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
const radio = (p: Page, name: string) =>
  p.getByRole("radio", { name, exact: true });
async function answer(p: Page, level = 3) {
  await p
    .locator("input[name=noise]")
    .nth(level - 1)
    .check();
  await radio(p, "Busy").check();
  await radio(p, "Limited").check();
}
async function width(p: Page) {
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBeTruthy();
}
async function audit(p: Page) {
  await p.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      document.getAnimations().map((a) => a.finished.catch(() => {})),
    );
  });
  const result = await new AxeBuilder({ page: p })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(
    result.violations.flatMap((x) =>
      x.nodes.map((n) => [x.id, n.target, n.failureSummary]),
    ),
  ).toEqual([]);
}
test("rank → inspect weights → rate → recompute, with fresh activity and time", async ({
  page: p,
  isMobile,
}) => {
  await p.goto("/");
  await expect(p.locator(".matchRow")).toHaveCount(3);
  await audit(p);
  await btn(p, "View all 20 spaces").click();
  await expect(p.locator(".matchRow")).toHaveCount(20);
  for (const status of [
    "Recent reports",
    "Limited data",
    "Historical pattern",
    "Unknown",
  ])
    expect(
      await p.locator('[data-source="' + status + '"]').count(),
    ).toBeGreaterThan(0);
  await btn(p, "Show top three").click();
  const best = new Set<string>();
  for (const label of intents) {
    await btn(p, label).click();
    await expect(btn(p, label)).toHaveAttribute("aria-pressed", "true");
    const first = p.locator(".matchRow").first();
    best.add(await first.locator("strong").innerText());
    await expect(p.locator(".featured")).toContainText(
      await first.locator("strong").innerText(),
    );
    await width(p);
  }
  expect(best.size).toBe(5);
  await btn(p, "Online Meeting").click();
  await expect(p.locator(".matchRow").first()).toContainText(
    "Historical pattern",
  );
  await expect(p.locator(".results")).not.toContainText("Library F");
  await btn(p, "Deep Focus").click();
  await btn(p, "Hush Index").click();
  await expect(p.locator("dialog")).toContainText("55%");
  await p.keyboard.press("Escape");
  await p.locator(".matchRow").first().click();
  await expect(p.locator(".matchDetail")).toContainText("100 × 55%");
  await expect(p.locator(".marker[aria-pressed=true]")).toBeVisible();
  await audit(p);
  if (isMobile) {
    await btn(p, "Show map").tap();
    await expect(p.locator(".marker[aria-pressed=true]")).toBeInViewport();
  }
  await btn(p, "Quick report").click();
  await expect(p.locator(".editHead h2")).toHaveText("Library F");
  await expect(btn(p, "Submit report")).toBeDisabled();
  await answer(p, 5);
  await btn(p, "Submit report").click();
  await expect(p.locator(".success")).toContainText("4 reports");
  await expect(p.locator(".success")).toContainText("Reports disagree");
  await btn(p, "Done").click();
  await p.getByRole("link", { name: "Find a space" }).click();
  await expect(p.locator(".matchRow").first()).not.toContainText("Library F");
  await p.reload();
  await expect(p.locator(".matchRow").first()).not.toContainText("Library F");
});
test("survey hides ratings in the entire selection flow and reveals only after save", async ({
  page: p,
}) => {
  await p.goto("/#survey");
  await expect(p.locator(".marker")).toHaveCount(4);
  await expect(
    p.locator(".marker .meter,.row .meter,.row .meta,.details,.matchRow,.hist"),
  ).toHaveCount(0);
  await expect(p.locator(".marker").first()).toHaveAccessibleName("Library C");
  await expect(p.locator(".row").first()).not.toContainText(
    /quiet|report|[0-9]m ago/i,
  );
  await btn(p, "Library 6F").click();
  await btn(p, "Library F").click();
  await expect(p.locator(".marker .meter,.details,.hist")).toHaveCount(0);
  await expect(btn(p, "Submit survey")).toBeDisabled();
  await answer(p, 5);
  await radio(p, "Moderate").check();
  await expect(btn(p, "Submit survey")).toBeDisabled();
  for (const name of ["Reading", "Studying", "Foot traffic"])
    await p.getByRole("checkbox", { name, exact: true }).check();
  await expect(p.locator(".marker .meter,.details,.hist")).toHaveCount(0);
  await audit(p);
  await btn(p, "Submit survey").click();
  await expect(p.getByText("Survey saved")).toBeVisible();
  await expect(p.locator(".details")).toContainText("4 reports");
  await expect(p.locator(".hist b")).toHaveText(["2", "1", "0", "0", "0"]);
  await expect(p.locator(".surveyNotes")).toContainText("Foot traffic");
  await btn(p, "Done").click();
  await expect(
    p.locator(".marker .meter,.details,.hist,.row .meta"),
  ).toHaveCount(0);
  const latest = await p.evaluate(() =>
    JSON.parse(localStorage.getItem(localStorage.key(0)!)!).reports.at(-1),
  );
  expect(latest).toMatchObject({
    mode: "survey",
    seats: "Limited",
    crowd: "Busy",
    lighting: "Moderate",
    activities: ["Reading", "Studying"],
    distractions: ["Foot traffic"],
  });
});
test("new flows fit narrow widths and retain keyboard focus", async ({
  page: p,
}) => {
  await p.goto("/");
  for (const widthPx of [
    320, 375, 390, 600, 700, 768, 880, 900, 1024, 1194, 1440,
  ]) {
    await p.setViewportSize({ width: widthPx, height: 800 });
    await btn(p, "Group Discussion").press("Enter");
    await width(p);
    const collisions = await p.locator(".pinLabel").evaluateAll((labels) => {
      const r = labels.map((e) => e.getBoundingClientRect());
      return r.some((a, i) =>
        r
          .slice(i + 1)
          .some(
            (b) =>
              a.left < b.right &&
              b.left < a.right &&
              a.top < b.bottom &&
              b.top < a.bottom,
          ),
      );
    });
    expect(collisions, "campus labels at " + widthPx).toBe(false);
    await p.locator(".matchRow").first().press("Enter");
    await expect(btn(p, "All matches")).toBeFocused();
    await width(p);
    await btn(p, "All matches").press("Enter");
    await btn(p, "Take a Break").press("Enter");
    await width(p);
  }
});
const release = resolve(process.env.HUSH_RELEASE || "release/legacy");
test("double-clickable file loads all floor plans offline and stores a report", async ({
  page: p,
  context,
}) => {
  const outside: string[] = [];
  const errors: string[] = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("request", (r) => {
    if (!r.url().startsWith("file:") && !r.url().startsWith("data:"))
      outside.push(r.url());
  });
  await context.setOffline(true);
  await p.goto(pathToFileURL(join(release, "Hush.html")).href);
  await expect(p.locator(".matchRow")).toHaveCount(3);
  await p.getByRole("link", { name: "Explore map" }).click();
  for (const [floor, n] of [
    [1, 2],
    [2, 8],
    [3, 1],
    [4, 1],
    [5, 4],
    [6, 4],
  ] as const) {
    await btn(p, floor + "F").click();
    await expect(p.locator(".marker")).toHaveCount(n);
  }
  await p.locator(".row").first().click();
  await answer(p);
  await btn(p, "Submit report").click();
  await expect(p.locator(".success")).toContainText("4 reports");
  await p.reload();
  await btn(p, "6F").click();
  await expect(p.locator(".row").first()).toContainText("4 reports");
  expect(outside).toEqual([]);
  expect(errors).toEqual([]);
});

test("shared demo with two isolated browsers, server persistence and browser deduplication", async ({
  page: p,
  browser,
  isMobile,
}, info) => {
  const dir = info.outputPath("data");
  const guest = await browser.newPage(
    isMobile
      ? { viewport: { width: 1366, height: 840 } }
      : {
          isMobile: true,
          hasTouch: true,
          viewport: { width: 390, height: 844 },
        },
  );
  const host = spawn(process.execPath, [join(release, "Hush-room.mjs")], {
    env: { ...process.env, HUSH_PORT: "0", HUSH_DATA_DIR: dir },
  });
  try {
    const url = await new Promise<string>((done, reject) => {
      let log = "";
      host.stdout.on("data", (d) => {
        log += d;
        const hit = log.match(/Hush demo (http:\/\/[^\n]+)\n/);
        if (hit) done(hit[1]);
      });
      host.stderr.on("data", (d) => {
        console.log(String(d));
      });
      host.on("exit", () => reject(Error("room startup failed")));
    });
    await p.goto(new URL("/", url).href);
    await expect(p.locator("section svg")).toHaveCount(2);
    await p.goto(url);
    await expect(p.locator(".matchRow").first()).toContainText("Unknown");
    await expect(btn(p, "Reset demo")).toHaveCount(0);
    const visit = async (q: Page, n: number) => {
      await q.goto(url + "#map/periodicals");
      await answer(q, n);
      await btn(q, "Submit report").click();
      await expect(q.locator(".success")).toContainText(
        "Saved to this shared demo",
      );
      await btn(q, "Done").click();
    };
    await visit(guest, 1);
    await expect(p.locator(".matchRow").first()).toContainText("Periodicals", {
      timeout: 8500,
    });
    await visit(guest, 5);
    await expect(guest.locator("#row-periodicals")).toContainText("1 report");
    await visit(p, 1);
    await expect(p.locator("#row-periodicals")).toContainText("2 reports");
    await expect(p.locator("#row-periodicals")).toContainText(
      "Reports disagree",
    );
    await expect(guest.locator("#row-periodicals")).toContainText("2 reports", {
      timeout: 8500,
    });
    const rows = JSON.parse(
      readFileSync(join(dir, readdirSync(dir)[0]), "utf8"),
    );
    expect(rows).toHaveLength(3);
    expect(rows[0].source).toBe("demoSession");
    expect(rows[0]).not.toHaveProperty("device");
    expect(rows[0].reporter).toEqual(rows[1].reporter);
    expect(rows[0].reporter).not.toEqual(rows[2].reporter);
  } finally {
    host.kill();
    await guest.close();
  }
});
