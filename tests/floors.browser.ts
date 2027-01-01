import { test, expect } from "@playwright/test";
import { mkdirSync, writeFileSync, existsSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { prepare } from "../src/floors/geometry";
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
          : f.label === "6F"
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
      expect(metrics[4] / x).toBeCloseTo(f.label === "6F" ? 0.9 : 0.1, 5);
      expect(metrics[5] / y).toBeCloseTo(
        ["1F", "6F"].includes(f.label) ? 0.9 : 0.1,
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
    const shown = page.locator("[data-room]");
    expect(await shown.allTextContents()).toEqual(
      data.items.flatMap((p: { label?: string }) => (p.label ? [p.label] : [])),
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
