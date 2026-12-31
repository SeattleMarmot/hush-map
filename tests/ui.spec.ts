import { test, expect, type Page, type Locator } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import original from "../src/data/campus.demo.json" with { type: "json" };

const demoKey = "hush:demo:1:grove:" + original.mapRevision;
const storage = (p: Page) =>
  p.evaluate((key) => JSON.parse(localStorage.getItem(key)!), demoKey);
const btn = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
async function shot(p: Page, name: string) {
  await p.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      document.getAnimations().map((a) => a.finished.catch(() => {})),
    );
  });
  await p.screenshot({
    path: ".local/evidence/" + test.info().project.name + "-" + name + ".png",
  });
}
async function widthOK(p: Page) {
  expect(
    await p.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
}
async function openDemoFloor(p: Page) {
  await p
    .locator(".rail button")
    .filter({ hasText: /^(2F|L2)$/ })
    .click();
  await btn(p, "Campus").click();
}
async function boot(p: Page) {
  await p.goto("/#map");
  await openDemoFloor(p);
  await expect(p.locator(".row").first()).toBeVisible();
  await expect(p.getByText("Demo · Sample data").first()).toBeVisible();
  await widthOK(p);
}
async function restOfQuick(p: Page) {
  await p.getByRole("radio", { name: "Some people", exact: true }).click();
  await p.getByRole("radio", { name: "Yes", exact: true }).click();
}
async function contrast(p: Page) {
  await p.evaluate(() =>
    Promise.all(
      document.getAnimations().map((a) => a.finished.catch(() => {})),
    ),
  );
  const result = await new AxeBuilder({ page: p })
    .withRules(["color-contrast"])
    .analyze();
  expect(
    result.violations.flatMap((v) =>
      v.nodes.map((n) => [n.target, n.failureSummary]),
    ),
  ).toEqual([]);
}
test("floor → wing → report → persisted map and list", async ({
  page: p,
  isMobile,
}) => {
  const outside: string[] = [];
  p.on("request", (r) => {
    if (!r.url().startsWith("http://127.0.0.1:") || r.method() !== "GET")
      outside.push(r.url());
  });
  const tap = (loc: Locator) => (isMobile ? loc.tap() : loc.click());
  await boot(p);
  await shot(p, "01-overview");
  await tap(btn(p, "North Hall"));
  await expect(p.locator(".row[data-highlight]").first()).toContainText(
    "Loft desks",
  );
  await tap(btn(p, "West Hall"));
  await tap(btn(p, "Floor plan"));
  await expect(p.locator(".marker")).toHaveCount(8);
  await expect(p.locator('.paper[data-floor="a2"] .marker')).toHaveCount(4);
  await shot(p, "02-floor");
  const t = Date.now();
  await tap(btn(p, "Study booths, Loud"));
  await tap(p.getByRole("radio", { name: /Little or no conversation/ }));
  await shot(p, "03-report");
  await restOfQuick(p);
  await tap(btn(p, "Submit report"));
  await expect(p.getByText("Report saved")).toBeVisible();
  console.log(
    test.info().project.name,
    "scripted floor-to-confirmation ms",
    Date.now() - t,
  );
  await expect(p.locator(".details")).toContainText("3 reports");
  await expect(p.locator(".details")).toContainText("Reports disagree");
  await shot(p, "04-summary");
  await tap(btn(p, "Done"));
  await expect(p.locator("#row-study-booths")).toContainText("3 reports");
  await tap(btn(p, "Study booths, Loud"));
  await tap(p.getByRole("radio", { name: /Little or no conversation/ }));
  await restOfQuick(p);
  await tap(btn(p, "Submit report"));
  await expect(p.getByText("Report saved")).toBeVisible();
  await tap(btn(p, "Done"));
  await expect(btn(p, "Study booths, Loud")).toBeVisible();
  await p.reload();
  await openDemoFloor(p);
  await expect(p.locator("#row-study-booths")).toContainText("3 reports");
  await expect(p.locator("#row-study-booths")).toContainText(
    "Reports disagree",
  );
  expect(await p.evaluate(() => Object.keys(localStorage))).toEqual([demoKey]);
  expect(outside).toEqual([]);
  p.once("dialog", (d) => d.accept());
  await Promise.all([p.waitForEvent("load"), btn(p, "Reset demo").click()]);
  await openDemoFloor(p);
  await expect(p.locator("#row-study-booths")).toContainText("2 reports");
});
test("keyboard, floor isolation, reduced motion, empty, unknown and stale", async ({
  page: p,
}) => {
  await p.emulateMedia({ reducedMotion: "reduce" });
  await boot(p);
  expect(
    await p
      .locator(".slice")
      .first()
      .evaluate((e) => getComputedStyle(e).transitionDuration),
  ).toBe("0s");
  await btn(p, "2F").focus();
  await p.keyboard.press("ArrowUp");
  await expect(btn(p, "3F")).toBeFocused();
  await expect(p.locator(".marker")).toHaveCount(1);
  await expect(btn(p, "Periodicals, Unknown")).toBeVisible();
  await p.keyboard.press("ArrowUp");
  await btn(p, "West Hall").press("Enter");
  await expect(p.locator(".marker")).toHaveCount(1);
  await expect(p.locator('[data-floor="a4"] .marker')).toHaveCount(0);
  await expect(p.locator(".row[data-highlight]")).toHaveCount(0);
  await expect(p.locator(".mapNote")).toContainText("No spots in this wing");
  await btn(p, "1F").click();
  await btn(p, "Garden bench, Stale").press("Enter");
  await expect(p.locator(".details")).toContainText("Last reported");
  await expect(btn(p, "Back to spots")).toBeFocused();
  await p.keyboard.press("Escape");
  await expect(p.locator("#row-garden-bench")).toBeFocused();
  await btn(p, "2F").click();
  await btn(p, "Window nook, Very quiet").press("Enter");
  await p.getByRole("radio").first().press("Space");
  await p.keyboard.press("ArrowDown");
  await expect(p.getByRole("radio").nth(1)).toBeChecked();
  await p.keyboard.press("Tab");
  await p.keyboard.press("Space");
  await p.keyboard.press("Tab");
  await p.keyboard.press("Space");
  await p.keyboard.press("Tab");
  await p.keyboard.press("Enter");
  await expect(p.getByText("Report saved")).toBeVisible();
  await p.keyboard.press("Escape");
  await btn(p, "East Hall").press("Enter");
  await expect(p.locator(".marker")).toHaveCount(8);
  await expect(p.locator('.marker[aria-pressed="true"]')).toHaveCount(0);
  await expect(p.locator('[data-floor="c2"] .marker')).toContainText(
    "Studio tables",
  );
});
test("typical stays separate from live and other time blocks", async ({
  page: p,
}) => {
  await boot(p);
  await p.locator(".row").first().click();
  await btn(p, "Typical").click();
  await p.getByLabel("Typical time block").selectOption("all day");
  await expect(p.locator(".details")).toContainText("Unknown");
  await p.getByRole("radio", { name: /Sustained loud activity/ }).click();
  await restOfQuick(p);
  await btn(p, "Submit report").click();
  await expect(p.locator(".details")).toContainText("1 report");
  await expect(p.locator(".details")).toContainText("Submitted");
  await btn(p, "Done").click();
  await expect(p.locator(".row").first()).toContainText("Very loud");
  await p.getByLabel("Typical time block").selectOption("morning");
  await expect(p.locator(".row").first()).toContainText("3 reports");
  await btn(p, "Now").click();
  await expect(p.locator(".row").first()).toContainText("6 reports");
  expect((await storage(p)).reports.at(-1)).not.toHaveProperty("observedAt");
});
test("pending pin on portrait asset, non-zero origin and margins", async ({
  page: p,
  isMobile,
}) => {
  await boot(p);
  await btn(p, "North Hall").click();
  await btn(p, "Suggest a spot").click();
  await p.locator("textarea").fill("Corner by the planter");
  const plan = p.locator('.paper[data-floor="b2"]');
  await expect(p.locator(".notice")).toContainText("Tap the plan");
  await p.locator(".plan").click({ position: { x: 2, y: 4 } });
  await expect(p.locator(".cross")).toHaveCount(0);
  const box = await plan.boundingBox();
  // Chrome rounds pointer positions to CSS pixels. Compare storage with
  // the click the map actually received, even for very small demo sheets.
  await plan.evaluate((el) => {
    el.addEventListener(
      "click",
      (event) => {
        const { clientX, clientY } = event as MouseEvent;
        const r = el.getBoundingClientRect();
        el.setAttribute(
          "data-test-click",
          JSON.stringify([clientX - r.x, clientY - r.y]),
        );
      },
      { once: true, capture: true },
    );
  });
  const position = { x: box!.width * 0.32, y: box!.height * 0.68 };
  if (isMobile) await plan.tap({ position });
  else await plan.click({ position });
  await expect(p.locator(".cross")).toBeVisible();
  const [x, y] = JSON.parse((await plan.getAttribute("data-test-click"))!);
  expect(Math.abs(position.x - x)).toBeLessThan(1.01);
  expect(Math.abs(position.y - y)).toBeLessThan(1.01);
  await shot(p, "06-pin");
  await btn(p, "Submit suggestion").click();
  await expect(p.getByText("Suggestion pending")).toBeVisible();
  const data = await storage(p);
  expect(data.suggestions).toHaveLength(2);
  const last = data.suggestions.at(-1);
  expect(last).toMatchObject({
    floorId: "b2",
    status: "pending",
    source: "demoSession",
  });
  expect(last.xNorm).toBeCloseTo(x / box!.width, 3);
  expect(last.yNorm).toBeCloseTo(y / box!.height, 3);
  await p.locator(".success button").click();
  await expect(p.locator(".row")).toHaveCount(8);
  await expect(p.locator(".marker")).toHaveCount(8);
});
test("write error after persistence, retry and double submit", async ({
  page: p,
}) => {
  await boot(p);
  await p.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, v) {
      original.call(this, key, v);
      Storage.prototype.setItem = original;
      throw Error("simulate lost acknowledgment");
    };
  });
  await p.locator(".row").first().click();
  await p.getByRole("radio", { name: /Soft conversation nearby/ }).click();
  await restOfQuick(p);
  await btn(p, "Submit report").evaluate((e) => {
    (e as HTMLButtonElement).click();
    (e as HTMLButtonElement).click();
  });
  await expect(p.getByRole("alert")).toBeVisible();
  await btn(p, "Retry").click();
  await expect(p.getByText("Report saved")).toBeVisible();
  await expect(p.locator(".details")).toContainText("7 reports");
  expect(
    (await storage(p)).reports.filter(
      (r: { source: string }) => r.source === "demoSession",
    ),
  ).toHaveLength(1);
});
test("JSON replacement, new revision, reassigned coordinates, extra floor", async ({
  page: p,
}) => {
  const data = structuredClone(original);
  data.mapRevision = "demo-2";
  const floor = data.floors.find((f) => f.floorId === "a2")!;
  Object.assign(floor, {
    mapAssetPath: "/maps/demo/loft.svg",
    viewBox: [30, 20, 500, 600],
    label: "L2",
  });
  data.floors.push({ ...floor, floorId: "a7", sortOrder: 7, label: "7F" });
  for (const f of data.floors) if (f.sortOrder === 2) f.label = "L2";
  data.floors.reverse();
  for (const f of data.floors) f.mapRevision = data.mapRevision;
  for (const spot of data.places) spot.mapRevision = data.mapRevision;
  Object.assign(data.places[0], {
    label: "Loft nook",
    xNorm: 0.33,
    yNorm: 0.39,
  });
  await p.route(/campus\.demo[^/]*\.json/, (r) =>
    r.request().resourceType() === "fetch"
      ? r.fulfill({ json: data })
      : r.continue(),
  );
  await boot(p);
  await expect(p.locator(".rail button").first()).toHaveText("7F");
  await btn(p, "L2").click();
  const marker = btn(p, "Loft nook, Very quiet");
  await expect(marker).toBeVisible();
  await shot(p, "05-swap");
  const a = (await p.locator('.paper[data-floor="a2"]').boundingBox())!,
    m = (await marker.boundingBox())!;
  expect(a.width / a.height).toBeCloseTo(5 / 6, 2);
  expect((m.x + m.width / 2 - a.x) / a.width).toBeCloseTo(0.33, 2);
  expect((m.y + m.height / 2 - a.y) / a.height).toBeCloseTo(0.39, 2);
  await marker.click();
  await p.getByRole("radio", { name: /Soft conversation nearby/ }).click();
  await restOfQuick(p);
  await btn(p, "Submit report").click();
  await expect(p.getByText("Report saved")).toBeVisible();
  expect(await p.evaluate(() => Object.keys(localStorage))).toEqual([
    "hush:demo:1:grove:demo-2",
  ]);
  await btn(p, "Done").click();
  await btn(p, "7F").click();
  await expect(p.locator(".marker")).toHaveCount(0);
});
test("map error and recovery, then storage recovery", async ({ page: p }) => {
  await p.goto("/#map");
  await btn(p, "West Hall").click();
  await p.route("**/maps/demo/gallery.svg", (r) => r.abort(), { times: 1 });
  await btn(p, "2F").click();
  await p.getByText("Plan unavailable · Retry").click();
  await expect(p.locator(".marker")).toHaveCount(8);
  await p.evaluate((k) => localStorage.setItem(k, "corrupt"), demoKey);
  await p.reload();
  await expect(p.getByText("Can’t load the demo")).toBeVisible();
  p.once("dialog", (d) => d.accept());
  await btn(p, "Reset demo").click();
  await expect(p.locator(".row")).toHaveCount(4);
});
test("contrast and small viewport layout", async ({ page: p }) => {
  await boot(p);
  await contrast(p);
  await p.locator(".row").first().click();
  await contrast(p);
  await p.keyboard.press("Escape");
  for (const width of [320, 375, 600, 768, 900, 1024]) {
    await p.setViewportSize({ width, height: 720 });
    await widthOK(p);
    await btn(p, "Campus").click();
    await widthOK(p);
    await btn(p, "Floor plan").click();
    await widthOK(p);
  }
});
test("clock expiry, hover preview, keyboard pin and pending state after reload", async ({
  page: p,
  isMobile,
}) => {
  await p.clock.install({ time: new Date("2026-12-31T02:00:00.000Z") });
  await boot(p);
  if (!isMobile) {
    await btn(p, "3F").hover();
    await expect(p.locator(".slice.preview")).toHaveCount(4);
    await expect(btn(p, "2F")).toHaveAttribute("aria-pressed", "true");
  }
  await p.clock.fastForward(121 * 60 * 1000);
  await expect(p.locator(".row").first()).toContainText("Stale");
  await btn(p, "Suggest a spot").click();
  const pin = p.locator("button.notice");
  await pin.press("Enter");
  await pin.press("ArrowLeft");
  await p.locator("textarea").fill("Fictional window");
  await btn(p, "Submit suggestion").click();
  await expect(p.getByText("Suggestion pending")).toBeVisible();
  await p.reload();
  await expect(p.locator(".row")).toHaveCount(4);
  expect((await storage(p)).suggestions.at(-1)).toMatchObject({
    xNorm: 0.5,
    yNorm: 0.52,
    status: "pending",
  });
});
test("safe areas and separation of building controls", async ({
  page: p,
  isMobile,
}) => {
  await boot(p);
  if (isMobile) {
    const client = await p.context().newCDPSession(p);
    await client.send("Emulation.setSafeAreaInsetsOverride", {
      insets: { top: 47, bottom: 34 },
    });
    await p.locator(".row").first().tap();
    await expect(p.locator("header")).toHaveCSS("padding-top", "47px");
    await expect(p.locator("aside")).toHaveCSS("padding-bottom", "34px");
    await shot(p, "07-safe-area");
    const edge = await p.locator(".primary").boundingBox();
    expect(edge!.y + edge!.height).toBeLessThanOrEqual(810);
    await p.keyboard.press("Escape");
    await btn(p, "Campus").tap();
  }
  await p.emulateMedia({ reducedMotion: "reduce" });
  for (const width of isMobile
    ? [320, 375, 390, 600]
    : [768, 880, 900, 1024, 1440]) {
    await p.setViewportSize({ width, height: 844 });
    for (let i = 0; i < 4; i++) {
      await p.locator(".pinLabel").nth(i).click();
      const overlap = await p.locator(".pinLabel").evaluateAll((labels) => {
        const boxes = labels.map((el) => el.getBoundingClientRect());
        return boxes.some((r, i) =>
          boxes
            .slice(i + 1)
            .some(
              (s) =>
                Math.min(r.right, s.right) > Math.max(r.left, s.left) &&
                Math.min(r.bottom, s.bottom) > Math.max(r.top, s.top),
            ),
        );
      });
      expect(overlap, "building " + i + " at " + width).toBe(false);
    }
  }
});
test("library pilot · shared 5F, north 6F, direction, reporting and persistence", async ({
  page: p,
  isMobile,
}) => {
  const tap = (l: Locator) => (isMobile ? l.tap() : l.click());
  await p.goto("/#map");
  await expect(p.locator(".location")).toHaveText("N + W · Library 5F");
  await expect(p.locator(".pinLabel strong")).toHaveText(["W", "N", "E", "S"]);
  await expect(p.locator(".compass")).toHaveAccessibleName(
    "North points to the upper left",
  );
  await expect(p.locator(".slice.chosen")).toHaveCount(2);
  await shot(p, "library-overview");
  await contrast(p);
  await tap(btn(p, "Library 5F"));
  await expect(p.locator(".marker")).toHaveCount(4);
  await expect(p.locator(".compass")).toHaveAccessibleName("North up");
  await shot(p, "library-5");
  await contrast(p);
  await tap(btn(p, "Group study rooms, Loud"));
  await expect(p.locator(".editHead")).toContainText("W · Library 5F");
  await expect(p.locator(".location")).toHaveText("W · Library 5F");
  await tap(p.getByRole("radio", { name: /Soft conversation nearby/ }));
  await shot(p, "library-5-report");
  await restOfQuick(p);
  await tap(btn(p, "Submit report"));
  await expect(p.locator(".success")).toContainText("4 reports");
  await tap(btn(p, "Done"));
  await btn(p, "North Hall").click();
  await expect(p.locator("#row-w5-groups")).toContainText("4 reports");
  await btn(p, "West Hall").click();
  await expect(p.locator(".location")).toHaveText("W · Library 5F");
  await expect(p.locator("#row-w5-groups")).toContainText("4 reports");
  await expect(p.locator(".rail button").filter({ hasText: "6F" })).toHaveCount(
    1,
  );
  await btn(p, "Library 6F").press("Enter");
  await expect(p.locator(".location")).toHaveText("N · Library 6F");
  await expect(p.locator(".marker")).toHaveCount(4);
  await expect(p.locator("#row-w5-groups")).toHaveCount(0);
  await shot(p, "library-6");
  await btn(p, "Library F, Very quiet").press("Enter");
  await p.getByRole("radio").nth(1).press("Space");
  await restOfQuick(p);
  await btn(p, "Submit report").press("Enter");
  await expect(p.locator(".success")).toContainText("4 reports");
  await shot(p, "library-6-saved");
  await p.reload();
  await expect(p.locator("#row-w5-groups")).toContainText("4 reports");
  await btn(p, "5F").press("ArrowUp");
  await expect(p.locator("#row-n6-f")).toContainText("4 reports");
  const data = await storage(p);
  expect(
    data.reports
      .filter((r: { source: string }) => r.source === "demoSession")
      .map((r: { placeId: string }) => r.placeId),
  ).toEqual(["w5-groups", "n6-f"]);
  await widthOK(p);
});
test("library pins · blank courtyard rejected and keyboard zones work", async ({
  page: p,
}) => {
  await p.goto("/#map");
  await btn(p, "Suggest a spot").click();
  const paper = p.locator(".paper");
  await expect(p.locator("button.notice")).toBeVisible();
  const bounds = (await paper.boundingBox())!;
  await paper.click({
    position: { x: bounds.width * 0.62, y: bounds.height * 0.75 },
  });
  await expect(p.locator(".cross")).toHaveCount(0);
  await expect(p.locator("button.notice")).toContainText("Outside");
  await paper.click({
    position: { x: bounds.width * 0.13, y: bounds.height * 0.56 },
  });
  await expect(p.locator(".location")).toHaveText("W · Library 5F");
  await p.locator("button.notice").press("Home");
  await expect(p.locator(".location")).toHaveText("N · Library 5F");
  await p.locator("textarea").fill("Demo pin");
  await btn(p, "Submit suggestion").click();
  await expect(p.getByText("Suggestion pending")).toBeVisible();
  await p.reload();
  expect((await storage(p)).suggestions.at(-1)).toMatchObject({
    floorId: "library-5",
    status: "pending",
  });
});
test("floor stays fixed while all four wing outlines remain in view", async ({
  page: p,
  isMobile,
}) => {
  await p.goto("/#map");
  const tap = (l: Locator) => (isMobile ? l.tap() : l.click());
  const names = ["North", "East", "South", "West"];
  const controls = names.map((n) => btn(p, n + " Hall"));
  async function checkOrientation() {
    const [n, e, s, w] = await Promise.all(
      controls.map(async (c) => (await c.boundingBox())!),
    );
    expect(n.x).toBeLessThan(e.x);
    expect(n.y).toBeLessThan(w.y);
    expect(w.x).toBeLessThan(s.x);
    expect(e.y).toBeLessThan(s.y);
  }
  await expect(controls[0]).toBeVisible();
  await p.evaluate(() => document.fonts.ready);
  await checkOrientation();
  await tap(controls[3]);
  await expect(p.locator(".slice.chosen")).toHaveCount(1);
  await expect(p.locator(".pinLabel")).toHaveCount(4);
  await tap(btn(p, "Floor plan"));
  await expect(p.locator(".wingBase.unmapped")).toHaveCount(2);
  await expect(controls[3]).toHaveAttribute("aria-pressed", "true");
  await expect(p.locator(".ring")).not.toContainText(/unavailable/i);
  const south = p.locator('.wingZone[data-direction="S"]');
  const sloping = await south.evaluate((el) => {
    const points = (el as SVGPolygonElement).points;
    return points[1].x > points[0].x && points[1].y < points[0].y;
  });
  expect(sloping).toBe(true);
  await shot(p, "west-focus");
  await checkOrientation();
  const rectangles = () =>
    p
      .locator(".wingZone")
      .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
  const before = await rectangles();
  expect(before).toHaveLength(4);
  for (const [i, c] of controls.entries()) {
    await tap(c);
    await expect(p.locator(".wingZone[data-active=true]")).toHaveAttribute(
      "data-direction",
      "NESW"[i],
    );
    await expect(btn(p, "5F")).toHaveAttribute("aria-pressed", "true");
    await expect(p.locator(".marker")).toHaveCount(4);
    await expect(p.locator(".row")).toHaveCount(4);
    await expect(btn(p, "Focus " + names[i] + " Hall")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(await rectangles()).toEqual(before);
    await expect(p.locator('.wingZone[data-dim="true"]')).toHaveCount(3);
    if (i === 1 || i === 2) {
      await expect(p.locator(".mapNote")).toContainText("Outline only");
      await expect(btn(p, "Suggest a spot")).toBeDisabled();
    }
  }
  await controls[3].press("Enter");
  await expect(btn(p, "All")).toHaveAttribute("aria-pressed", "true");
  await tap(btn(p, "6F"));
  await expect(p.locator(".wingBase.unmapped")).toHaveCount(3);
  await btn(p, "Focus West Hall").press("Enter");
  await expect(p.locator(".location")).toHaveText("W · 6F");
  await expect(p.locator(".wingZone")).toHaveCount(4);
  await expect(p.locator(".marker")).toHaveCount(4);
  await shot(p, "unmapped");
  await btn(p, "All").press("Enter");
  await expect(p.locator(".wingZone[data-active=true]")).toHaveCount(0);
});
