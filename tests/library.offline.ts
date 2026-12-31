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
  await expect(p.locator(".marker")).toHaveCount(4);
  await expect(p.locator(".floorLine button")).toHaveText(["5F", "6F"]);
  await check("5F");
  await tap(button("Group study rooms"));
  await expect(p.locator(".where")).toContainText("5F · W");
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
  await expect(p.locator('.paper[data-floor="library-6"] .marker')).toHaveCount(
    4,
  );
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
