import { test, expect, type Page, type Locator } from "@playwright/test";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import {
  cell,
  libraryWindow,
  type CampusPack,
  type SheetData,
} from "../src/collection/campus";
import type { Point } from "../src/floors/levels";

const target = pathToFileURL(
  process.env.CAMPUS_HTML ?? "release/Campus-Checkin.html",
).href;
const pack: CampusPack = JSON.parse(
  readFileSync(".local/campus-sheets.json", "utf8"),
);
const pilots = pack.sheets.filter((s) => s.details.use?.anchors);
const btn = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
const errors = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page }) => {
  const list: string[] = [];
  errors.set(page, list);
  page.on("pageerror", (e) => list.push(e.message));
  page.on("request", (r) => {
    if (/^https?:/.test(r.url())) list.push(r.url());
  });
  page.on("console", (m) => {
    if (m.type() === "error") list.push(m.text());
  });
  await page.goto(target);
  await expect(page.locator(".floorCards")).toBeVisible();
});
test.afterEach(async ({ page }) => {
  expect(errors.get(page)).toEqual([]);
});
async function fit(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
}
async function centered(p: Page, id: string) {
  const pin = p.locator(".currentPin");
  await expect(pin).toHaveAttribute("data-campus-pin", id);
  await expect
    .poll(() =>
      pin.evaluate((el) => {
        const a = el.getBoundingClientRect(),
          b = el.closest(".surveyPane")!.getBoundingClientRect();
        return Math.hypot(
          a.x + a.width / 2 - b.x - b.width / 2,
          a.y + a.height / 2 - b.y - b.height / 2,
        );
      }),
    )
    .toBeLessThan(2);
  await fit(p);
}
test("all floors, facility badges, two-way touch and trackpad zoom", async ({
  page: p,
  isMobile,
}) => {
  const pane = p.locator(".surveyPane");
  const cdp = await p.context().newCDPSession(p);
  for (const s of pack.sheets) {
    await btn(p, s.label).click();
    if (s.details.use?.anchors) await btn(p, "Full floor").click();
    await expect(p.locator(".levelTabs button")).toHaveCount(11);
    await expect(pane).toHaveAttribute("data-zoom", "1");
    await fit(p);
    for (const kind of ["stairs", "lift", "wc"]) {
      const count = s.details.items.filter((i) => i.kind === kind).length;
      const icons = pane.locator('[data-symbol="' + kind + '"] rect');
      await expect(icons).toHaveCount(count);
      expect(
        await icons.evaluateAll((els) =>
          els.every(
            (e) =>
              e.getBoundingClientRect().width > 12 &&
              getComputedStyle(e).visibility === "visible",
          ),
        ),
      ).toBeTruthy();
    }
    await pane.evaluate((e) => e.scrollIntoView({ block: "center" }));
    const box = (await pane.boundingBox())!;
    const x = Math.round(box.x + box.width / 2),
      y = Math.round(box.y + box.height / 2);
    const zoom = async (start: number, end: number) => {
      if (isMobile) {
        const touch = (
          type: "touchStart" | "touchMove" | "touchEnd",
          dist: number,
        ) =>
          cdp.send("Input.dispatchTouchEvent", {
            type,
            touchPoints: dist
              ? [-dist, dist].map((offset, id) => ({ x: x + offset, y, id }))
              : [],
          });
        await touch("touchStart", start);
        await touch("touchMove", (start + end) / 2);
        await touch("touchMove", end);
        await touch("touchEnd", 0);
      } else {
        await cdp.send("Input.dispatchMouseEvent", {
          type: "mouseWheel",
          x,
          y,
          deltaX: 0,
          deltaY: start < end ? -80 : 110,
          modifiers: 2,
        });
      }
    };
    await zoom(24, 65);
    await expect
      .poll(async () => Number(await pane.getAttribute("data-zoom")))
      .toBeGreaterThan(2);
    await expect(
      pane.locator('[data-symbol="stairs"] rect').first(),
    ).toBeVisible();
    await zoom(75, 20);
    await expect(pane).toHaveAttribute("data-zoom", "1");
    expect(await p.evaluate(() => window.visualViewport!.scale)).toBeCloseTo(1);
    await pane.evaluate((target) => {
      for (const [type, scale] of [
        ["gesturestart", 1],
        ["gesturechange", 2],
        ["gestureend", 2],
      ] as const)
        target.dispatchEvent(
          Object.assign(new Event(type, { bubbles: true, cancelable: true }), {
            scale,
          }),
        );
    });
    await expect(pane).toHaveAttribute("data-zoom", "2");
    await btn(p, "Fit map").click();
    await expect(pane).toHaveAttribute("data-zoom", "1");
  }
});
test("upper floors stay read only, all confirmed meeting rooms locate, restrictions block entry", async ({
  page: p,
}) => {
  const upper = pack.sheets.slice(-3);
  for (const s of upper) {
    await btn(p, s.label).click();
    await expect(btn(p, "Add a pin")).toHaveCount(0);
    const names = s.details.use!.meetingRooms!;
    expect(names.length).toBeGreaterThan(0);
    await expect(p.locator(".meetings button")).toHaveText(names);
    await expect(p.locator("polygon[data-meeting]")).toHaveCount(names.length);
    await expect(p.locator('[data-symbol="meeting"]')).toHaveCount(
      names.length,
    );
    await expect(p.locator('[data-symbol="meeting"]').first()).toBeVisible();
    await expect(p.locator(".meetingInfo")).toContainText(
      "Student access has not been verified",
    );
    expect((await p.locator("[data-room]").allTextContents()).sort()).toEqual(
      [...names].sort(),
    );
    await expect(p.locator(".surveyPin")).toHaveCount(0);
    await expect(p.locator("polygon[data-muted]")).toHaveCount(
      s.details.items.length - names.length,
    );
    for (const name of names) {
      await btn(p, name).click();
      const index = s.details.items.findIndex((i) => i.label === name);
      await expect(p.locator("polygon[data-selected]")).toHaveAttribute(
        "data-selected",
        String(index),
      );
      await expect(p.locator('[data-room="' + name + '"]')).toBeInViewport();
      await expect(p.locator("form")).toHaveCount(0);
      await expect(p.locator(".mapHelp")).toContainText(
        name + " · Meeting room",
      );
      await expect(btn(p, name)).toHaveAttribute("aria-pressed", "true");
    }
  }
  await btn(p, "6F").click();
  await btn(p, "Add a pin").click();
  await p
    .locator("polygon[data-restricted]")
    .click({ position: { x: 7, y: 6 } });
  await expect(p.locator(".mapHelp")).toContainText("restricted");
  await expect(btn(p, "Use area")).toHaveCount(0);
  await expect(p.locator(".step-form")).toHaveCount(0);
  expect(await p.evaluate(() => localStorage.length)).toBe(0);
});
test("all pilot pins work at both scales and stay centred during check-in", async ({
  page: p,
  isMobile,
}) => {
  const tap = (l: Locator) => (isMobile ? l.tap() : l.click());
  for (const s of pilots) {
    await tap(btn(p, s.label));
    const entries = Object.entries(s.details.use!.anchors!);
    const view = libraryWindow(s);
    for (const crop of [true, false]) {
      if (!crop) await tap(btn(p, "Full floor"));
      await expect(p.locator(".surveyPin")).toHaveCount(entries.length);
      await expect(p.locator(".campusViewport")).toHaveAttribute(
        "data-crop",
        String(crop),
      );
      for (const [id, [x, y]] of entries) {
        const pin = p.locator('[data-campus-pin="' + id + '"]');
        const at = await pin.evaluate(
          (e: HTMLElement) =>
            [
              parseFloat(e.style.left) / 100,
              parseFloat(e.style.top) / 100,
            ] as Point,
        );
        const [a, b] = crop ? view.toFloor(at) : at;
        expect(a * s.drawing.width).toBeCloseTo(x, 2);
        expect(b * s.drawing.height).toBeCloseTo(y, 2);
        await tap(pin);
        await centered(p, id);
        await tap(btn(p, "Change spot"));
        await expect(p.locator(".campusViewport")).toHaveAttribute(
          "data-crop",
          String(crop),
        );
      }
    }
  }
});
async function submit(p: Page, repeat = false) {
  if (repeat) {
    for (const field of ["day", "slot", "recency"])
      await p
        .locator("." + field + " label")
        .first()
        .click();
  } else await p.locator(".visit label").first().click();
  await p.locator(".noise label").nth(1).click();
  await p.locator(".crowd label").nth(1).click();
  await btn(p, "Submit demo").click();
  await expect(p.getByText("Thanks for sharing!")).toBeVisible();
}
async function csv(p: Page, name: string) {
  const down = p.waitForEvent("download");
  await btn(p, name + ".csv").click();
  const raw = readFileSync(await (await down).path(), "utf8")
    .trim()
    .split("\r\n");
  const header = raw.shift()!.split(",");
  return raw.map((v) =>
    Object.fromEntries(header.map((h, i) => [h, v.split(",")[i]])),
  );
}
function clearPoint(s: SheetData, crop: boolean) {
  const view = crop ? libraryWindow(s) : null;
  for (let j = 1; j < 31; j++)
    for (let i = 1; i < 31; i++) {
      const pt: Point = [(i + 0.5) / 32, (j + 0.5) / 32];
      const region = cell(s, pt);
      if (!region || (view && !view.visible(pt))) continue;
      const [x, y] = view ? view.toView(pt) : pt;
      if (x < 0.06 || x > 0.9 || y < 0.07 || y > 0.92) continue;
      if (
        Object.values(s.details.use?.anchors ?? {}).some(
          ([a, b]) =>
            Math.hypot(
              pt[0] - a / s.drawing.width,
              pt[1] - b / s.drawing.height,
            ) < 0.11,
        )
      )
        continue;
      if (
        [-0.005, 0.005].every((dx) =>
          [-0.005, 0.005].every(
            (dy) => cell(s, [pt[0] + dx, pt[1] + dy])?.id === region.id,
          ),
        )
      )
        return { x, y, id: region.id, pt };
    }
  throw Error("No valid suggestion location");
}
test("coarse areas, repeat entry, feedback and CSV remain offline and versioned", async ({
  page: p,
}) => {
  const unrelated = "hush:experiment:library-checkin-1:old-map:fixture";
  await p.evaluate((key) => localStorage.setItem(key, "legacy"), unrelated);
  const forms = [pack.sheets[4], pilots[1]];
  const suggestions = [];
  for (const s of forms) {
    await btn(p, s.label).click();
    const crop = !!s.details.use?.anchors;
    const a = clearPoint(s, crop);
    suggestions.push(a);
    await btn(p, "Add a pin").click();
    const sheet = p.locator(".surveySheet");
    const box = (await sheet.boundingBox())!;
    await p.mouse.click(box.x + a.x * box.width, box.y + a.y * box.height);
    await btn(p, "Use area").click();
    await centered(p, a.id);
    await submit(p);
    if (!crop) {
      await btn(p, "Another time here").click();
      await centered(p, a.id);
      await submit(p, true);
    }
    await btn(p, "Add another spot").click();
    await expect(p.locator('[data-place="' + a.id + '"]')).toBeVisible();
  }
  await btn(p, "5F").click();
  const id = Object.keys(pilots[0].details.use!.anchors!)[0];
  await p.locator('[data-place="' + id + '"]').click();
  await btn(p, "Feedback / Report an issue").click();
  await p.locator("select[name=topic]").selectOption({ index: 1 });
  await p.locator("textarea").fill("Sample map review");
  await btn(p, "Save feedback locally").click();
  await btn(p, "Back to check-in").click();
  await submit(p);
  await btn(p, "Done").click();
  await p.locator("summary").click();
  const observations = await csv(p, "Observations"),
    places = await csv(p, "Places"),
    feedback = await csv(p, "Feedback");
  expect(observations).toHaveLength(4);
  expect(
    observations.filter(
      (r) =>
        r.report_type === "live" && r.observed_at_utc === r.submitted_at_utc,
    ),
  ).toHaveLength(3);
  expect(
    observations.filter(
      (r) => r.report_type === "typical" && !r.observed_at_utc,
    ),
  ).toHaveLength(1);
  expect(feedback).toHaveLength(1);
  expect(feedback[0].place_id).toBe(id);
  expect(places.filter((r) => r.status === "pending")).toHaveLength(
    suggestions.length,
  );
  expect(places).toHaveLength(
    suggestions.length +
      pilots.reduce(
        (n, s) => n + Object.keys(s.details.use!.anchors!).length,
        0,
      ),
  );
  for (const a of suggestions) {
    const row = places.find((r) => r.place_id === a.id)!;
    expect(+row.x_norm).toBeCloseTo(a.pt[0], 6);
    expect(+row.y_norm).toBeCloseTo(a.pt[1], 6);
  }
  for (const row of [...places, ...observations, ...feedback])
    expect(row.map_revision).toBe(pack.revision);
  expect(await p.evaluate((key) => localStorage.getItem(key), unrelated)).toBe(
    "legacy",
  );
  await p.reload();
  await btn(p, forms[0].label).click();
  await expect(
    p.locator('[data-place="' + suggestions[0].id + '"]'),
  ).toBeVisible();
});

test("changing a spot returns to the same zoom without moving the other map", async ({
  page: p,
}) => {
  await btn(p, "5F").click();
  await btn(p, "Zoom in").click();
  await btn(p, "Zoom in").click();
  const pane = p.locator(".surveyPane");
  await expect(pane).toHaveAttribute("data-zoom", "2");
  await pane.evaluate((t) => t.scrollTo(18, 36));
  const before = await pane.evaluate((t) => [t.scrollLeft, t.scrollTop]);
  await p.locator("[data-place]").first().click();
  await btn(p, "Change spot").click();
  await expect(pane).toHaveAttribute("data-zoom", "2");
  expect(await pane.evaluate((t) => [t.scrollLeft, t.scrollTop])).toEqual(
    before,
  );
  await btn(p, "Full floor").click();
  await expect(pane).toHaveAttribute("data-zoom", "1");
  await btn(p, "Library").click();
  await expect(pane).toHaveAttribute("data-zoom", "2");
  await btn(p, "Fit map").click();
  await expect(pane).toHaveAttribute("data-zoom", "1");
});

test("a confirmed room outside the library opens its full floor but never a form", async ({
  page: p,
}) => {
  const floor = pilots.find((s) => s.details.use?.meetingRooms?.length)!;
  const name = floor.details.use!.meetingRooms![0];
  await btn(p, floor.label).click();
  await expect(p.locator(".campusViewport")).toHaveAttribute(
    "data-crop",
    "true",
  );
  await expect(p.locator("polygon[data-meeting]")).toHaveCount(0);
  await btn(p, "Add a pin").click();
  await btn(p, name).click();
  await expect(p.locator(".campusViewport")).toHaveAttribute(
    "data-crop",
    "false",
  );
  await expect(p.locator(".mapHelp")).toContainText(name);
  await expect(p.locator('[data-room="' + name + '"]')).toBeInViewport();
  await expect(btn(p, "Add a pin")).toHaveAttribute("aria-pressed", "false");
  await expect(p.locator("form")).toHaveCount(0);
  await btn(p, "Fit map").click();
  await expect(p.locator(".surveyPane")).toHaveAttribute("data-zoom", "1");
  await expect(btn(p, name)).toHaveAttribute("aria-pressed", "false");
  await btn(p, "Add a pin").click();
  await p.locator('[data-symbol="meeting"] rect').click();
  await expect(p.locator(".mapHelp")).toContainText(name);
  await expect(btn(p, "Use area")).toHaveCount(0);
  await expect(p.locator("form")).toHaveCount(0);
  await btn(p, "Library").click();
  await expect(p.locator(".campusViewport")).toHaveAttribute(
    "data-crop",
    "true",
  );
  await expect(p.locator(".surveyPin")).toHaveCount(
    Object.keys(floor.details.use!.anchors!).length,
  );
  await fit(p);
  expect(await p.evaluate(() => localStorage.length)).toBe(0);
});
