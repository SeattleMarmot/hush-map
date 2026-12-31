import { expect, test, type Locator } from "@playwright/test";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { readFile } from "node:fs/promises";

const file = pathToFileURL(resolve("release/Library-5F-6F.html")).href;
test("offline map, independent answers, storage and both CSVs", async ({
  page: p,
  isMobile,
}, info) => {
  const errors: string[] = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  p.on("request", (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url());
  });
  const tap = (l: Locator) => (isMobile ? l.tap() : l.click());
  const button = (name: string) => p.getByRole("button", { name, exact: true });
  const option = (group: string, text: string) =>
    p.locator("fieldset." + group + " label").filter({ hasText: text });
  const submit = button("Submit demo");
  async function check(name: string) {
    await p.evaluate(async () => {
      await document.fonts.ready;
      await Promise.allSettled(document.getAnimations().map((a) => a.finished));
    });
    expect(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBeTruthy();
    await expect(p.locator("body")).not.toContainText(
      /Hush Index|recommend|other ratings|report[s]? saved|Typical only|recent reports|Top matches|seats|lighting/i,
    );
    await expect(
      p.locator(
        "input:not([type=radio]),textarea,.meter,.hist,.details,.summary",
      ),
    ).toHaveCount(0);
    await p.screenshot({
      path: ".local/evidence/" + info.project.name + "-" + name + ".png",
      fullPage: true,
    });
  }
  async function download(name: string) {
    const result = p.waitForEvent("download");
    await tap(button(name + ".csv"));
    const dl = await result;
    expect(dl.suggestedFilename()).toBe(name + "-demo.csv");
    if (info.project.name === "desktop")
      await dl.saveAs(".local/evidence/" + dl.suggestedFilename());
    const raw = await readFile(await dl.path(), "utf8");
    const [header, ...rows] = raw.trim().split("\r\n");
    return rows.map((row) =>
      Object.fromEntries(
        header.split(",").map((h, i) => [h, row.split(",")[i]]),
      ),
    );
  }
  await p.clock.setFixedTime(new Date("2026-12-31T06:00:00Z"));
  await p.goto(file);
  await expect(p.locator(".pinLabel")).toHaveCount(4);
  await expect(p.locator(".model .chosen,.marker")).toHaveCount(0);
  await check("campus");
  await tap(button("5F"));
  await expect(p.locator(".marker")).toHaveCount(4);
  await expect(p.locator(".floorLine button")).toHaveText(["5F", "6F"]);
  await check("5F");
  await tap(button("Group study rooms"));
  await expect(p.locator(".where")).toContainText("5F · W");
  await expect(p.locator(".wingZone,.model,.focusedWing")).toHaveCount(0);
  await expect(p.locator(".marker[aria-pressed=true]")).toHaveCount(1);
  await expect(p.locator("input:checked")).toHaveCount(0);
  await expect(submit).toBeDisabled();
  await tap(option("visit", "Now"));
  await tap(option("noise", "Not sure"));
  await tap(option("crowd", "Not sure"));
  await expect(submit).toBeDisabled();
  await tap(option("crowd", "Busy"));
  await expect(submit).toBeEnabled();
  await check("now");
  await tap(submit);
  await expect(p.getByText("Thanks for sharing!")).toBeVisible();
  await check("saved");
  await tap(button("Add another spot"));
  await tap(button("6F"));
  await expect(
    p.locator('.localSheet[data-floor="library-6"] .marker'),
  ).toHaveCount(4);
  await check("6F");
  await tap(p.locator("[data-place=n6-f]"));
  await expect(p.locator(".where")).toContainText("6F · N");
  await expect(p.locator("input:checked")).toHaveCount(0);
  await tap(option("visit", "Typical"));
  await expect(p.locator(".slot input:checked")).toHaveCount(0);
  await tap(option("noise", "Very loud"));
  await tap(option("crowd", "Full"));
  await expect(submit).toBeDisabled();
  await tap(option("slot", "Evening"));
  await expect(
    p.locator(".crowd input:checked,.noise input:checked"),
  ).toHaveCount(0);
  await tap(option("noise", "2Quiet"));
  await tap(option("crowd", "Not sure"));
  await check("typical");
  await tap(submit);
  await tap(button("Done"));
  await p.reload();
  await tap(button("6F"));
  await tap(button("Scholar’s Space"));
  await tap(option("visit", "Typical"));
  await tap(option("slot", "Morning"));
  await tap(option("noise", "Very quiet"));
  await tap(option("visit", "Now"));
  await expect(p.locator(".slot,.noise input:checked")).toHaveCount(0);
  await tap(option("noise", "Soft talk"));
  await tap(option("crowd", "Some people"));
  await tap(submit);
  await tap(button("Done"));
  await tap(p.locator("summary"));
  await check("export");
  const places = await download("Places"),
    rows = await download("Observations");
  expect(places).toHaveLength(8);
  expect(new Set(places.map((r) => r.place_id)).size).toBe(8);
  expect(rows).toHaveLength(3);
  for (const row of rows) {
    expect(row.source).toBe("demo");
    expect(row.map_revision).toBe("library-demo-1");
    expect(row.timezone).toBe("Asia/Shanghai");
    expect(
      places.filter(
        (x) =>
          x.place_id === row.place_id &&
          x.floor_id === row.floor_id &&
          x.map_revision === row.map_revision,
      ),
    ).toHaveLength(1);
  }
  expect(rows.find((r) => r.place_id === "w5-groups")).toMatchObject({
    floor_id: "library-5",
    report_type: "live",
    time_block: "afternoon",
    observed_at_utc: "2026-12-31T06:00:00.000Z",
    noise_level: "",
    crowd: "Busy",
  });
  expect(rows.find((r) => r.place_id === "n6-f")).toMatchObject({
    floor_id: "library-6",
    report_type: "typical",
    time_block: "evening",
    observed_at_utc: "",
    noise_level: "2",
    crowd: "",
  });
  expect(rows.find((r) => r.place_id === "n606")).toMatchObject({
    floor_id: "library-6",
    noise_level: "3",
    crowd: "Some people",
  });
  expect(errors).toEqual([]);
});

test("all eight neutral map pins select the matching reference on their floor", async ({
  page: p,
  isMobile,
}) => {
  await p.goto(file);
  for (const level of ["5F", "6F"]) {
    await p.getByRole("button", { name: level, exact: true }).click();
    const pins = p.locator(".marker");
    await expect(pins).toHaveCount(4);
    for (const pin of await pins.all()) {
      const label = await pin.getAttribute("aria-label");
      if (isMobile) await pin.tap();
      else await pin.press("Enter");
      await expect(p.locator("form h2")).toHaveText(label!);
      await expect(p.locator(".where")).toContainText(level);
      await expect(p.locator("input:checked")).toHaveCount(0);
      await p.keyboard.press("Escape");
    }
  }
  await p.goto(file + "#export");
  await p.reload();
  await expect(p.locator("summary")).toHaveText("Demo CSV exports");
  expect(await p.evaluate(() => Object.keys(localStorage))).toEqual([]);
});

test("overview, zoom, pan and grouped pending pin", async ({
  page: p,
  isMobile,
}, info) => {
  const button = (name: string) => p.getByRole("button", { name, exact: true });
  const tap = (l: Locator) => (isMobile ? l.tap() : l.click());
  await p.goto(file);
  await tap(button("West Hall"));
  await expect(p.locator(".model .focusedWing")).toHaveCount(1);
  await tap(button("5F"));
  await tap(button("Campus overview"));
  await expect(p.locator(".pinLabel")).toHaveCount(4);
  await tap(button("5F"));
  const viewport = p.locator(".detailFrame");
  const drawing = p.locator(".localSheet");
  const original = (await drawing.boundingBox())!;
  await tap(button("Zoom in"));
  expect((await drawing.boundingBox())!.width).toBeGreaterThan(
    original.width * 1.58,
  );
  const before = await viewport.evaluate((el) => el.scrollLeft);
  if (!isMobile) {
    const r = (await viewport.boundingBox())!;
    await p.mouse.move(r.x + r.width * 0.7, r.y + r.height * 0.55);
    await p.mouse.down();
    await p.mouse.move(r.x + r.width * 0.45, r.y + r.height * 0.55, {
      steps: 6,
    });
    await p.mouse.up();
    expect(await viewport.evaluate((el) => el.scrollLeft)).toBeGreaterThan(
      before,
    );
  } else {
    const c = await p.context().newCDPSession(p);
    const r = (await viewport.boundingBox())!,
      x = r.x + r.width / 2,
      y = r.y + r.height / 2;
    const fingers = (d: number) => [
      { x: x - d, y, id: 0 },
      { x: x + d, y, id: 1 },
    ];
    await c.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: fingers(35),
    });
    await c.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: fingers(60),
    });
    await c.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await expect
      .poll(async () => Number(await viewport.getAttribute("data-zoom")))
      .toBeGreaterThan(2);
  }
  await tap(button("Fit map"));
  await expect(viewport).toHaveAttribute("data-zoom", "1");
  await drawing.click({
    position: { x: original.width * 0.8, y: original.height * 0.82 },
  });
  await expect(p.locator("form")).toHaveCount(0);
  await tap(button("Add a pin"));
  await expect(p.locator(".groupHit[data-show=true]")).toHaveCount(5);
  await p.screenshot({
    path: ".local/evidence/" + info.project.name + "-add.png",
    fullPage: true,
  });
  // A tap near a known pin must reuse its original ID.
  await p.locator('[data-area="n505"]').press("Enter");
  await expect(p.locator("form h2")).toHaveText("Academic Commons");
  await tap(button("Change spot"));
  for (const fraction of [0.25, 0.75]) {
    await tap(button("Add a pin"));
    const area = p.locator(".groupHit[data-new=true]");
    const r = (await area.boundingBox())!;
    const position = { x: r.width * fraction, y: r.height * 0.5 };
    if (isMobile) await area.tap({ position });
    else await area.click({ position });
    await expect(p.locator("form h2")).toHaveText("Suggested study area");
    await expect(p.locator(".marker")).toHaveCount(1);
    await expect(p.locator(".groupHit,.wingZone")).toHaveCount(0);
    const pin = (await p.locator(".marker").boundingBox())!,
      v = (await viewport.boundingBox())!;
    expect(Math.abs(pin.x + pin.width / 2 - v.x - v.width / 2)).toBeLessThan(2);
    expect((await drawing.boundingBox())!.width).toBeGreaterThan(
      original.width * 1.9,
    );
    for (const item of ["visit", "noise", "crowd"])
      await tap(p.locator("." + item + " label").first());
    await tap(button("Submit demo"));
    if (fraction < 0.5) await tap(button("Add another spot"));
  }
  await tap(button("Done"));
  await tap(p.locator("summary"));
  async function csv(name: string) {
    const download = p.waitForEvent("download");
    await tap(button(name + ".csv"));
    return (await readFile(await (await download).path(), "utf8"))
      .trim()
      .split("\r\n")
      .slice(1);
  }
  const places = await csv("Places"),
    rows = await csv("Observations");
  expect(places.filter((row) => row.includes(",pending,demo"))).toHaveLength(1);
  expect(rows).toHaveLength(2);
  for (const r of rows) expect(r).toContain(",pending-n5-04,library-5,");
});

test("a zoomed 6F area opens the right close-up and returns to zoom", async ({
  page: p,
  isMobile,
}, info) => {
  const tap = (l: Locator) => (isMobile ? l.tap() : l.click());
  const button = (name: string) => p.getByRole("button", { name, exact: true });
  await p.goto(file);
  await tap(button("6F"));
  await tap(button("Zoom in"));
  await tap(button("Add a pin"));
  const viewport = p.locator(".detailFrame");
  await expect(viewport).toHaveAttribute("data-zoom", "1.6");
  await p.screenshot({
    path: ".local/evidence/" + info.project.name + "-6F-zoom.png",
    fullPage: true,
    animations: "disabled",
  });
  await tap(p.locator("[data-area=pending-n6-04]"));
  await expect(p.locator(".where")).toContainText("6F · N · N6-04");
  await expect(p.locator(".marker")).toHaveCount(1);
  await tap(button("Change spot"));
  await expect(viewport).toHaveAttribute("data-zoom", "1.6");
  await tap(button("Fit map"));
  await tap(button("Library D"));
  await expect(p.locator("form h2")).toHaveText("Library D");
  await expect(p.locator(".groupHit,.wingZone,.model")).toHaveCount(0);
});

test("optional feedback stays separate from the offline questionnaire", async ({
  page: p,
}) => {
  await p.goto(file);
  const btn = (name: string) => p.getByRole("button", { name, exact: true });
  await btn("Feedback / Report an issue").click();
  await p.getByLabel("Topic").selectOption("Something broke");
  await p.locator("textarea").fill("Demo\nzoom issue");
  await btn("Save feedback locally").click();
  await btn("Back to check-in").click();
  await p.goto(file + "#export");
  await p.reload();
  await p.locator("summary").click();
  for (const kind of ["Feedback", "Observations"]) {
    const dl = p.waitForEvent("download");
    await btn(kind + ".csv").click();
    const result = await readFile(await (await dl).path(), "utf8");
    if (kind === "Feedback") expect(result).toContain("Demo zoom issue");
    else expect(result.trim().split("\r\n")).toHaveLength(1);
  }
});
