import { test, expect } from "@playwright/test";
import { mkdirSync, writeFileSync, existsSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { prepare, accessSchema } from "../src/floors/geometry";
import { floors } from "../src/floors/levels";

const path = ".local/floor-tests";
const url = (p: string) => pathToFileURL(p).href;
const build = () =>
  execFileSync(process.execPath, [".local/build-floors.mjs", "--fixture"]);
const filename = (id: string) => path + "/input/" + id + ".json";
// Abstract, asymmetric test pieces only. This directory is separate from the
// human review input, the standalone deliverable and the survey library.
const mock = (i: number) => ({
  floorId: floors[i].floorId,
  drawnUp: floors[i].sourceUp,
  revision: "test-1",
  width: 240 + i * 50,
  height: 550 - i * 26,
  pieces: [
    {
      id: "triangle",
      direction: "N",
      outline: [
        [0.1, 0.1],
        [0.5, 0.1],
        [0.2, 0.4],
      ],
    },
    {
      id: "cutout",
      direction: "S",
      outline: [
        [0.4, 0.6],
        [0.9, 0.6],
        [0.9, 0.9],
        [0.4, 0.9],
      ],
      voids: [
        [
          [0.5, 0.7],
          [0.6, 0.7],
          [0.5, 0.8],
        ],
      ],
    },
    {
      id: "neutral",
      direction: null,
      outline: [
        [0.7, 0.15],
        [0.8, 0.25],
        [0.7, 0.45],
      ],
    },
  ],
});
const write = (i: number) =>
  writeFileSync(filename(floors[i].floorId), JSON.stringify(mock(i)));
test.beforeAll(() => {
  mkdirSync(path + "/input", { recursive: true });
  floors.forEach((_, i) => write(i));
  build();
});
for (const width of [1366, 390, 320]) {
  test("standalone floor review, width " + width, async ({ browser }) => {
    const page = await browser.newPage({
      viewport: {
        width,
        height: width > 800 ? 840 : width === 320 ? 680 : 844,
      },
      isMobile: width < 800,
      hasTouch: width < 800,
      offline: true,
      reducedMotion: "reduce",
    });
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("request", (r) => {
      if (!r.url().startsWith("file:")) errors.push("Unexpected network");
    });
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    const activate = async (name: string) =>
      width < 800 ? button(name).tap() : button(name).click();
    await page.goto(url("release/Campus-Floors.html"));
    await expect(page.locator("nav button")).toHaveCount(11);
    await expect(page.locator("form,input,textarea,img,iframe")).toHaveCount(0);
    for (const f of floors) {
      await activate(f.label);
      await expect(page.locator("nav [aria-pressed=true]")).toHaveText(f.label);
      await expect(page.locator("aside")).toContainText(f.floorId);
      await expect(page.locator("aside")).toContainText(
        f.label === "1F"
          ? "逆时针 90°"
          : ["6F", "B2"].includes(f.label)
            ? "旋转 180°"
            : "无需旋转",
      );
      await expect(page.locator(".board")).toHaveAttribute("data-focus", "all");
      if (!existsSync(".local/floor-geometry/" + f.floorId + ".json")) {
        await expect(page.locator("[data-plan]")).toHaveCount(0);
        await expect(page.locator(".empty")).toContainText(f.label);
      } else {
        const plan = page.locator("[data-plan]");
        const d = prepare(
          f,
          JSON.parse(
            readFileSync(
              ".local/floor-geometry/" + f.floorId + ".json",
              "utf8",
            ),
          ),
        );
        await expect(plan).toHaveAttribute("data-plan", f.floorId);
        await expect(plan).toHaveAttribute(
          "viewBox",
          "0 0 " + d.width + " " + d.height,
        );
        const dims = await plan.evaluate((el) => {
          const svg = el as SVGSVGElement;
          const matrix = svg.getScreenCTM()!;
          const box = svg.getBBox();
          return [
            matrix.a,
            matrix.d,
            box.x,
            box.y,
            box.x + box.width,
            box.y + box.height,
          ];
        });
        expect(dims[0]).toBeGreaterThan(0);
        expect(dims[0]).toBeCloseTo(dims[1], 5);
        expect(Math.min(dims[2], dims[3])).toBeGreaterThanOrEqual(-0.001);
        expect(dims[4]).toBeLessThanOrEqual(d.width + 0.001);
        expect(dims[5]).toBeLessThanOrEqual(d.height + 0.001);
        const svg = readFileSync(
          (existsSync(".local/room-details/" + f.floorId + ".json")
            ? "release/Room-SVG/"
            : "release/Floor-SVG/") +
            d.revision +
            "/" +
            d.floorId +
            ".svg",
          "utf8",
        );
        expect(svg).toContain('viewBox="0 0 ' + d.width + " " + d.height + '"');
        expect(svg).not.toMatch(/<image|<script|href=|data:image/i);
        for (const path of await plan
          .locator(":scope > path:not([data-kind=body])")
          .evaluateAll((ps) => ps.map((p) => p.getAttribute("d"))))
          expect(svg).toContain('d="' + path + '"');
        for (const [dir, zh] of [
          ["N", "北"],
          ["E", "东"],
          ["S", "南"],
          ["W", "西"],
        ]) {
          await activate(zh + "向");
          await expect(plan.locator("[data-piece]")).toHaveCount(
            d.pieces.length,
          );
          await expect(plan.locator("[data-tone=focus]")).toHaveCount(
            d.pieces.filter((p) => p.direction === dir).length,
          );
          await expect(plan.locator("linearGradient")).toHaveCount(
            d.pieces.every((p) => !p.direction) ? 1 : 0,
          );
        }
        await activate("全层");
        if (width < 800 && (await plan.locator("[data-room]").count())) {
          const target = plan.locator("[data-room]").first();
          const box = (await target.boundingBox())!;
          const panel = page.locator(".plan");
          await page.touchscreen.tap(
            box.x + box.width / 2,
            box.y + box.height / 2,
          );
          await expect(panel).toHaveAttribute("data-zoom", "3");
          await expect(target).toBeInViewport();
          await activate("放大");
          await expect(panel).toHaveAttribute("data-zoom", "4");
          await expect(target).toBeInViewport();
          await activate("适合窗口");
          await expect(panel).toHaveAttribute("data-zoom", "1");
          await activate("房间图层");
          await expect(plan.locator("[data-room]")).toHaveCount(0);
          await activate("房间图层");
        }
      }
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true);
      if (f.label === (width === 390 ? "6F" : "1F"))
        await page.screenshot({
          path: path + "/" + width + ".png",
          fullPage: true,
        });
    }
    await button("9F").press("Home");
    await expect(button("B2")).toBeFocused();
    await button("B2").press("ArrowRight");
    await expect(button("B1")).toBeFocused();
    await button("B1").press("End");
    await expect(button("9F")).toBeFocused();
    for (const dir of ["北", "东", "南", "西"]) {
      await activate(dir + "向");
      await expect(page.getByRole("status")).toContainText(dir + "侧");
    }
    await activate("全层");
    await expect(page.getByRole("status")).toContainText("北朝上");
    await page.goto(url(path + "/fixture.html"));
    await expect(page.locator(".private")).toContainText("测试图形");
    for (const [i, f] of floors.entries()) {
      await activate(f.label);
      const plan = page.locator("[data-plan]");
      const { width: w, height: h } = mock(i);
      const [x, y] = f.label === "1F" ? [h, w] : [w, h];
      await expect(plan).toHaveAttribute("viewBox", "0 0 " + x + " " + y);
      const metrics = await plan.evaluate((el) => {
        const svg = el as SVGSVGElement;
        const m = svg.getScreenCTM()!,
          r = svg.getBoundingClientRect();
        const p = (
          svg.querySelector("[data-piece]") as SVGPathElement
        ).getPointAtLength(0);
        return [m.a, m.d, r.width, r.height, p.x, p.y];
      });
      expect(metrics[0]).toBeCloseTo(metrics[1], 5);
      expect(metrics[0]).toBeCloseTo(
        Math.min(metrics[2] / x, metrics[3] / y),
        5,
      );
      expect(metrics[4] / x).toBeCloseTo(
        ["6F", "B2"].includes(f.label) ? 0.9 : 0.1,
        5,
      );
      expect(metrics[5] / y).toBeCloseTo(
        ["1F", "6F", "B2"].includes(f.label) ? 0.9 : 0.1,
        5,
      );
      await activate("北向");
      await expect(plan.locator("[data-piece]")).toHaveCount(3);
      await expect(plan.locator("[data-tone=focus]")).toHaveAttribute(
        "data-piece",
        "triangle",
      );
      await expect(plan.locator("[data-tone=dim]")).toHaveCount(2);
      await activate("东向");
      await expect(plan.locator("[data-tone=focus]")).toHaveCount(0);
      await expect(page.getByRole("status")).toContainText("待核实");
    }
    expect(errors).toEqual([]);
    await page.close();
  });
}
test("replace one drawing without editing a component or the deliverable", async ({
  page,
}) => {
  const file = filename("nyush-6f");
  const original = readFileSync("release/Campus-Floors.html");
  try {
    writeFileSync(
      file,
      JSON.stringify({
        ...mock(7),
        height: 110,
        width: 770,
        revision: "test-2",
        drawnUp: "N",
      }),
    );
    build();
    await page.goto(url(path + "/fixture.html"));
    await page.getByRole("button", { name: "6F", exact: true }).click();
    await expect(page.locator("aside")).toContainText("test-2");
    await expect(page.locator("[data-plan]")).toHaveAttribute(
      "viewBox",
      "0 0 770 110",
    );
    await page.getByRole("button", { name: "5F", exact: true }).click();
    await expect(page.locator("aside")).toContainText("test-1");
    expect(original.equals(readFileSync("release/Campus-Floors.html"))).toBe(
      true,
    );
  } finally {
    write(7);
    build();
  }
});

test("offline overlays match every local sheet, preserve labels and support zoom and panning", async ({
  browser,
}) => {
  const page = await browser.newPage({
    viewport: { width: 1366, height: 900 },
    offline: true,
    reducedMotion: "reduce",
  });
  await page.goto(url("release/Campus-Floors.html"));
  const pane = page.locator(".plan");
  for (const f of floors) {
    const filename = ".local/room-details/" + f.floorId + ".json";
    if (!existsSync(filename)) continue;
    const data = JSON.parse(readFileSync(filename, "utf8"));
    await page.getByRole("button", { name: f.label, exact: true }).click();
    await expect(pane).toHaveAttribute("data-zoom", "1");
    const use = existsSync(".local/floor-use.json")
      ? accessSchema.parse(
          JSON.parse(readFileSync(".local/floor-use.json", "utf8")),
        ).floors[f.floorId]
      : undefined;
    const shown = page.locator("[data-room]");
    const approved = [...(use?.meetingRooms ?? []), ...(use?.restricted ?? [])];
    if (use?.meetingRooms?.length) {
      await expect(page.locator(".meetingList button")).toHaveText(
        use.meetingRooms,
      );
      await expect(page.locator('[data-symbol="meeting"]')).toHaveCount(
        use.meetingRooms.length,
      );
      await expect(page.locator(".meetingList button")).toHaveCount(
        use.meetingRooms?.length ?? 0,
      );
      await expect(page.locator("polygon[data-meeting]")).toHaveCount(
        use.meetingRooms?.length ?? 0,
      );
    }
    for (const kind of ["lift", "stairs", "wc"]) {
      const count = data.items.filter(
        (item: { kind: string }) => item.kind === kind,
      ).length;
      const symbols = page.locator('[data-symbol="' + kind + '"]');
      await expect(symbols).toHaveCount(count);
      if (count) {
        const badge = symbols.first().locator("rect");
        await expect(badge).toBeVisible();
        expect((await badge.boundingBox())!.width).toBeGreaterThan(12);
      }
    }
    expect(await shown.allTextContents()).toEqual(
      data.items.flatMap((p: { label?: string }) =>
        p.label && (!use?.reviewOnly || approved.includes(p.label))
          ? [p.label]
          : [],
      ),
    );
    const svg = readFileSync(
      "release/Room-SVG/" + data.revision + "/" + f.floorId + ".svg",
      "utf8",
    );
    expect(svg.match(/data-room=/g)?.length ?? 0).toBe(await shown.count());
    await expect(page.locator("[data-space]")).toHaveCount(data.items.length);
    const toggle = page.getByRole("button", { name: "房间图层" });
    await toggle.click();
    await expect(page.locator("[data-rooms]")).toHaveCount(0);
    await toggle.click();
    await expect(page.locator("[data-rooms]")).toHaveCount(1);
    await pane.click();
    await expect(pane).toHaveAttribute("data-zoom", "3");
    await pane.press("+");
    await expect(pane).toHaveAttribute("data-zoom", "4");
    const before = await pane.evaluate((el) => el.scrollLeft);
    const box = (await pane.boundingBox())!;
    await page.mouse.move(box.x + 120, box.y + 100);
    await page.mouse.down();
    await page.mouse.move(box.x + 50, box.y + 100, { steps: 4 });
    await page.mouse.up();
    expect(await pane.evaluate((el) => el.scrollLeft)).toBeGreaterThan(before);
  }
  await page.close();
});

// Synthetic fixture. Deliberately duplicate the printed label, never the polygon.
test("local lookup distinguishes repeated numbers and clears selection on floor change", async ({
  page,
}) => {
  const file = path + "/finder.html";
  const fixture = readFileSync(path + "/fixture.html", "utf8");
  const room = (x: number) => ({
    kind: "room",
    label: "N0000",
    outline: [
      [x, 0.14],
      [x + 0.02, 0.14],
      [x + 0.02, 0.16],
      [x, 0.16],
    ],
  });
  const details = {
    floorId: floors[4].floorId,
    revision: "test-1",
    items: [room(0.15), room(0.27)],
  };
  const raw = fixture.replace(
    /(<script type="application\/json" id="sheets">)(.*?)(<\/script>)/,
    (_, start, json, end) => {
      const payload = JSON.parse(json);
      payload.sheets[4].details = details;
      return start + JSON.stringify(payload) + end;
    },
  );
  writeFileSync(file, raw);
  await page.goto(url(file) + "#" + floors[4].floorId);
  await page.getByRole("button", { name: "查房号" }).click();
  const input = page.getByRole("searchbox");
  await expect(input).toBeFocused();
  await input.fill("none");
  await expect(page.getByRole("dialog")).toContainText("无匹配");
  await input.fill("n0000");
  const matches = page.locator(".finder-list button");
  await expect(matches).toHaveCount(2);
  await matches.last().click();
  await expect(page.locator("[data-selected]")).toHaveAttribute(
    "data-selected",
    "1",
  );
  await expect(page.locator("[data-selected]")).toBeInViewport();
  await expect(page.locator(".readout")).toContainText("N0000");
  await page.getByRole("button", { name: "适合窗口" }).click();
  await expect(page.locator("[data-selected]")).toHaveCount(0);
  await page.getByRole("button", { name: "查房号" }).click();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "上一层" }).click();
  await expect(page.locator(".plan")).toHaveAttribute("data-zoom", "1");
  await expect(page.getByRole("button", { name: "查房号" })).toHaveCount(0);
});

test("outline delivery has no embedded room or note payload and uses the same view boxes", async ({
  page,
}) => {
  await page.goto(url("release/Campus-Outlines.html"));
  const input = JSON.parse(
    (await page.locator("#sheets").textContent())!,
  ).sheets;
  expect(input).toHaveLength(11);
  for (const sheet of input) {
    expect(Object.keys(sheet).sort()).toEqual([
      "drawing",
      "floorId",
      "label",
      "sourceUp",
    ]);
    await page.getByRole("button", { name: sheet.label, exact: true }).click();
    if (sheet.drawing) {
      const { width, height } = sheet.drawing;
      await expect(page.locator("[data-plan]")).toHaveAttribute(
        "viewBox",
        "0 0 " + width + " " + height,
      );
    }
    await expect(page.locator("[data-rooms],.layers")).toHaveCount(0);
  }
});

for (const width of [1366, 320]) {
  test(
    "coordinates exclude letterbox, survive zoom and support keys at " + width,
    async ({ browser }) => {
      const page = await browser.newPage({
        viewport: { width, height: width > 600 ? 800 : 680 },
        offline: true,
        isMobile: width < 600,
        hasTouch: width < 600,
      });
      await page.goto(url(path + "/fixture.html") + "#nyush-3f");
      const el = page.locator(".plan");
      const button = (name: string) =>
        page.getByRole("button", { name, exact: true });
      await button("读坐标").click();
      const target = async () =>
        page.locator("[data-plan]").evaluate((e) => {
          const svg = e as SVGSVGElement;
          const { width: w, height: h } = svg.viewBox.baseVal;
          const p = new DOMPoint(0.42 * w, 0.47 * h).matrixTransform(
            svg.getScreenCTM()!,
          );
          return { x: p.x, y: p.y };
        });
      for (const scale of [1, 1.5, 2, 3]) {
        if (scale > 1) await button("放大").click();
        await expect(el).toHaveAttribute("data-zoom", String(scale));
        const { x, y } = await target();
        if (width < 600) await page.touchscreen.tap(x, y);
        else await page.mouse.click(x, y);
        const read = await page.locator(".readout span").innerText();
        const coords = read.match(/\d+\.\d+/g)?.map(Number) ?? [];
        expect(coords[0]).toBeCloseTo(0.42, 2);
        expect(coords[1]).toBeCloseTo(0.47, 2);
      }
      const before = await page.locator(".readout span").innerText();
      await el.press("ArrowRight");
      await expect(page.locator(".readout span")).not.toHaveText(before);
      await el.press("0");
      await expect(page.locator(".readout")).toHaveCount(0);
      if (width > 600) {
        await button("读坐标").click();
        await el.click({ position: { x: 3, y: 180 } });
        await expect(page.locator(".cross")).toHaveCount(0);
      }
      await page.close();
    },
  );
}

test("two-finger zoom and one-finger drag stay inside the local map", async ({
  browser,
}) => {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    offline: true,
  });
  await page.goto(url(path + "/fixture.html") + "#nyush-3f");
  const el = page.locator(".plan");
  const b = (await el.boundingBox())!;
  const x = Math.round(b.x + b.width / 2),
    y = Math.round(b.y + b.height / 2);
  const session = await page.context().newCDPSession(page);
  const gesture = (
    type: "touchStart" | "touchMove" | "touchEnd",
    values: number[],
  ) =>
    session.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: values.map((offset, id) => ({ x: x + offset, y, id })),
    });
  await gesture("touchStart", [-28, 28]);
  await gesture("touchMove", [-48, 48]);
  await gesture("touchMove", [-70, 70]);
  await gesture("touchEnd", []);
  await expect
    .poll(async () => Number(await el.getAttribute("data-zoom")))
    .toBeGreaterThan(2);
  const left = await el.evaluate((e) => e.scrollLeft);
  await gesture("touchStart", [55]);
  await gesture("touchMove", [18]);
  await gesture("touchMove", [-18]);
  await gesture("touchEnd", []);
  await expect
    .poll(() => el.evaluate((e) => e.scrollLeft))
    .toBeGreaterThan(left + 40);
  expect(await page.evaluate(() => window.visualViewport!.scale)).toBeCloseTo(
    1,
  );
  await page.getByRole("button", { name: "适合窗口" }).tap();
  await expect(el).toHaveAttribute("data-zoom", "1");
  await page.close();
});

test("pinch via wheel or WebKit gesture works before focus on every floor", async ({
  page,
}) => {
  await page.goto(url(path + "/fixture.html"));
  const el = page.locator(".plan");
  for (const f of floors) {
    await page.getByRole("button", { name: f.label, exact: true }).click();
    const pinch = async (deltaY: number) =>
      el.evaluate((target, dy) => {
        const rect = target.getBoundingClientRect();
        return !target.dispatchEvent(
          new WheelEvent("wheel", {
            bubbles: true,
            cancelable: true,
            ctrlKey: true,
            deltaY: dy,
            clientX: rect.x + rect.width / 2,
            clientY: rect.y + rect.height / 2,
          }),
        );
      }, deltaY);
    expect(await pinch(-75)).toBe(true);
    await expect
      .poll(async () => Number(await el.getAttribute("data-zoom")))
      .toBeGreaterThan(2);
    expect(await pinch(100)).toBe(true);
    await expect(el).toHaveAttribute("data-zoom", "1");
    const gesture = async (scale: number) =>
      el.evaluate((target, k) => {
        for (const [name, value] of [
          ["gesturestart", 1],
          ["gesturechange", k],
          ["gestureend", k],
        ] as const) {
          target.dispatchEvent(
            Object.assign(
              new Event(name, { bubbles: true, cancelable: true }),
              { scale: value },
            ),
          );
        }
      }, scale);
    await gesture(2);
    await expect(el).toHaveAttribute("data-zoom", "2");
    await gesture(0.5);
    await expect(el).toHaveAttribute("data-zoom", "1");
  }
});
