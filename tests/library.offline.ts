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
      /Hush Index|recommend|other ratings|report[s]? saved|Typical only|recent reports|Top matches|lighting/i,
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
  await expect(p.locator(".options.noise small")).toHaveCount(5);
  await expect(p.locator(".options.crowd small")).toHaveCount(4);
  await tap(option("crowd", "Busy"));
  await tap(option("seats", "A few left"));
  await tap(button("Clear seat answer"));
  await expect(p.locator(".seats input:checked")).toHaveCount(0);
  await expect(submit).toBeEnabled();
  await check("now");
  await tap(submit);
  await expect(p.getByText("Thanks for sharing!")).toBeVisible();
  await check("saved");
  await tap(button("Add another spot"));
  await tap(button("6F"));
  await expect(
    p.locator('.localSheet[data-floor="library-6"] .marker'),
  ).toHaveCount(3);
  await expect(p.locator(".accessNote")).toContainText("Restricted");
  await expect(
    p.locator('[data-place="n606"], [data-area="n606"]'),
  ).toHaveCount(0);
  await tap(p.locator(".lockedPin"));
  await expect(p.locator("form")).toHaveCount(0);
  await tap(button("Add a pin"));
  await tap(p.locator(".lockedPin"));
  await expect(
    p.locator(".previewCell, .confirmArea, [data-zone='3']"),
  ).toHaveCount(0);
  await tap(button("Cancel"));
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
  await tap(option("day", "Weekend"));
  await tap(option("noise", "Very quiet"));
  await tap(option("seats", "Easy to find"));
  await tap(option("crowd", "Busy"));
  await expect(submit).toBeDisabled();
  await tap(option("recency", "Past 7 days"));
  await expect(
    p.locator(".crowd input:checked,.noise input:checked,.seats input:checked"),
  ).toHaveCount(0);
  await tap(p.locator('input[name=noise][value="2"]'));
  await tap(option("seats", "A few left"));
  await tap(option("crowd", "Not sure"));
  await check("typical");
  await tap(submit);
  await tap(button("Done"));
  await p.reload();
  await tap(button("6F"));
  await tap(button("Library D"));
  await tap(option("visit", "Typical"));
  await tap(option("slot", "Morning"));
  await tap(option("noise", "Very quiet"));
  await tap(option("visit", "Now"));
  await expect(p.locator(".slot,.noise input:checked")).toHaveCount(0);
  await tap(option("noise", "Soft talk"));
  await tap(option("crowd", "Some people"));
  await tap(option("seats", "None free"));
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
    seats: "",
    day_type: "weekday",
    visit_recency: "",
    observed_date_local: "2026-12-31",
  });
  expect(rows.find((r) => r.place_id === "n6-f")).toMatchObject({
    floor_id: "library-6",
    report_type: "typical",
    time_block: "evening",
    observed_at_utc: "",
    noise_level: "2",
    crowd: "",
    seats: "Limited",
    day_type: "weekend",
    visit_recency: "past_7_days",
    observed_date_local: "",
  });
  expect(places.find((r) => r.place_id === "n606")).toMatchObject({
    status: "restricted",
    resolved_place_id: "",
  });
  expect(rows.some((r) => r.place_id === "n606")).toBe(false);
  expect(rows.find((r) => r.place_id === "n6-d")).toMatchObject({
    seats: "No",
    floor_id: "library-6",
    noise_level: "3",
    crowd: "Some people",
  });
  expect(errors).toEqual([]);
});

test("all seven accessible map pins select the matching reference on their floor", async ({
  page: p,
  isMobile,
}) => {
  await p.goto(file);
  for (const level of ["5F", "6F"]) {
    await p.getByRole("button", { name: level, exact: true }).click();
    const pins = p.locator(".marker");
    await expect(pins).toHaveCount(level === "5F" ? 4 : 3);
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
  await expect
    .poll(() => drawing.evaluate((el) => el.clientWidth))
    .toBeGreaterThan(160);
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
  await expect(p.locator(".zoneHit")).toHaveCount(3);
  await p.screenshot({
    path: ".local/evidence/" + info.project.name + "-add.png",
    fullPage: true,
  });
  // A tap near a known pin must reuse its original ID.
  const allowed = p.locator('[data-zone="1"]');
  const box = (await allowed.boundingBox())!;
  const near = { x: box.width * 0.16, y: box.height * 0.4 };
  if (isMobile) await allowed.tap({ position: near });
  else await allowed.click({ position: near });
  await tap(button("Use Academic Commons"));
  await expect(p.locator("form h2")).toHaveText("Academic Commons");
  await tap(button("Change spot"));
  for (const fraction of [0.8, 0.815, 0.94]) {
    await tap(button("Add a pin"));
    const area = p.locator('[data-zone="1"]');
    const r = (await area.boundingBox())!;
    const position = { x: r.width * fraction, y: r.height * 0.28 };
    if (isMobile) await area.tap({ position });
    else await area.click({ position });
    await expect(p.locator(".previewCell")).toHaveCount(1);
    await expect(p.locator(".mapHelp")).toContainText("Pending review");
    await tap(button("Use this area"));
    await expect(p.locator("form h2")).toHaveText("Suggested study area");
    await expect(p.locator(".marker")).toHaveCount(1);
    await expect(p.locator(".groupHit,.wingZone")).toHaveCount(0);
    // Wait for ResizeObserver to apply the new panel width before measuring.
    await expect
      .poll(() =>
        viewport.evaluate((frame) => {
          const sheet = frame
            .querySelector(".localSheet")!
            .getBoundingClientRect();
          return Math.abs(sheet.width - (frame.clientWidth - 34) * 2.3);
        }),
      )
      .toBeLessThan(1);
    const pin = (await p.locator(".marker").boundingBox())!,
      v = (await viewport.boundingBox())!;
    expect(Math.abs(pin.x + pin.width / 2 - v.x - v.width / 2)).toBeLessThan(2);
    expect((await drawing.boundingBox())!.width).toBeGreaterThan(
      original.width * 1.9,
    );
    for (const item of ["visit", "noise", "crowd"])
      await tap(p.locator("." + item + " label").first());
    await tap(button("Submit demo"));
    if (fraction < 0.9) await tap(button("Add another spot"));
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
  const pending = places.filter((row) => row.includes(",pending,demo"));
  expect(pending).toHaveLength(2);
  expect(rows).toHaveLength(3);
  const ids = rows.map((row) => row.split(",")[1]);
  expect(ids[0]).toBe(ids[1]);
  expect(ids[1]).not.toBe(ids[2]);
  for (const id of ids)
    expect(pending.some((row) => row.startsWith(id + ","))).toBe(true);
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
  const target = p.locator('[data-zone="2"]');
  const rect = (await target.boundingBox())!;
  const at = { x: rect.width * 0.19, y: rect.height * 0.77 };
  if (isMobile) await target.tap({ position: at });
  else await target.click({ position: at });
  await tap(button("Use this area"));
  await expect(p.locator(".where")).toContainText("6F · N · N6");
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
test("keyboard preview clears on list selection and a locked room cannot confirm it", async ({
  page: p,
}) => {
  const button = (name: string) => p.getByRole("button", { name, exact: true });
  await p.goto(file);
  await button("6F").click();
  await button("Add a pin").click();
  const zone = p.locator('[data-zone="2"]');
  await zone.press("Enter");
  await zone.press("ArrowLeft");
  await expect(button("Use this area")).toBeVisible();
  await p.locator('[data-place="n6-f"]').click();
  await expect(p.locator("form h2")).toHaveText("Library F");
  await expect(p.locator(".previewCell")).toHaveCount(0);
  await expect(p.locator(".marker span").last()).toBeVisible();
  await button("Change spot").click();
  await expect(button("Add a pin")).toBeVisible();
  await expect(p.locator(".confirmArea")).toHaveCount(0);
  await button("Add a pin").click();
  await zone.press("ArrowDown");
  await expect(p.locator(".confirmArea")).toHaveCount(1);
  await p.locator(".lockedPin").click();
  await expect(p.locator(".previewCell,.confirmArea,form")).toHaveCount(0);
  await expect(p.locator(".mapHelp")).toContainText("restricted");
  await zone.press("ArrowDown");
  await zone.press("Enter");
  await expect(p.locator("form h2")).toHaveText("Suggested study area");
  await expect(p.locator("form .tip")).toContainText("Pending review");
  await button("Change spot").click();
  await expect(p.locator(".spots button")).toHaveCount(3);
  expect(await p.evaluate(() => localStorage.length)).toBe(0);
});

test("old impressions, a legacy restricted row and a new check-in export together", async ({
  page: p,
}) => {
  await p.clock.setFixedTime(new Date("2027-01-01T16:03:00Z"));
  await p.goto(file);
  await p.evaluate(() => {
    const version = "library-checkin-1";
    const mapRevision = "library-demo-1";
    const entries = [
      {
        placeId: "pending-n5-04",
        floorId: "library-5",
        reportType: "typical",
        timeBlock: "morning",
      },
      {
        placeId: "n606",
        floorId: "library-6",
        reportType: "live",
        timeBlock: "afternoon",
        observedAt: "2026-12-31T06:00:00.000Z",
      },
    ];
    entries.forEach((v, i) => {
      const reportId = String(i + 1).repeat(32);
      const key = [
        "hush",
        "experiment",
        version,
        "grove",
        mapRevision,
        reportId,
      ].join(":");
      localStorage.setItem(
        key,
        JSON.stringify({
          ...v,
          reportId,
          mapRevision,
          version,
          source: "demo",
          crowd: "Busy",
          noiseLevel: 3,
          submittedAt: "2026-12-31T06:00:00.000Z",
        }),
      );
    });
  });
  const button = (name: string) => p.getByRole("button", { name, exact: true });
  await button("5F").click();
  await button("Academic Commons").click();
  for (const [name, value] of [
    ["visit", "live"],
    ["noise", "2"],
    ["crowd", "Busy"],
    ["seats", "Yes"],
  ]) {
    await p
      .locator('input[name="' + name + '"][value="' + value + '"]')
      .check();
  }
  await button("Submit demo").click();
  await button("Done").click();
  await p.locator("summary").click();
  const csv = async (name: string) => {
    const download = p.waitForEvent("download");
    await button(name + ".csv").click();
    return (await readFile(await (await download).path(), "utf8"))
      .trim()
      .split("\r\n")
      .slice(1);
  };
  const places = await csv("Places");
  const rows = await csv("Observations");
  expect(places.filter((row) => row.includes(",pending,demo,"))).toHaveLength(
    1,
  );
  expect(rows).toHaveLength(3);
  expect(rows.find((r) => r.includes(",pending-n5-04,"))).toMatch(
    /library-checkin-1,demo,,,,,$/,
  );
  expect(rows.find((r) => r.includes(",n606,"))).toMatch(
    /library-checkin-1,demo,,weekday,,2026-12-31,$/,
  );
  expect(rows.find((r) => r.includes(",n505,"))).toMatch(
    /library-checkin-2,demo,Yes,weekend,,2027-01-02,n505$/,
  );
  expect(await p.evaluate(() => localStorage.length)).toBe(3);
});
