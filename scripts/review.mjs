/* global document, window, requestAnimationFrame, innerWidth, innerHeight */
// Build the review plates from the real, local Hush UI. Markers are injected
// into a disposable browser context only. Only a disposable loopback host is used.
import { chromium } from "@playwright/test";
import { mkdirSync, mkdtempSync, rmdirSync } from "node:fs";
import { spawn } from "node:child_process";
import process from "node:process";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";

const root = pathToFileURL(resolve("release/Hush.html")).href;
const dir = "docs/review";
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });

async function screen(route, width = 1440, height = 900) {
  const p = await browser.newPage({
    viewport: { width, height },
    reducedMotion: "reduce",
    offline: true,
  });
  await p.clock.setFixedTime(new Date("2026-12-31T08:00:00Z"));
  await p.goto(root + "#" + route);
  await p.locator("header").waitFor({ state: "visible" });
  await p.evaluate(() => document.fonts.ready);
  return p;
}

async function plate(p, name, items, clip) {
  await p.mouse.move(0, 0);
  await p.evaluate(() => document.fonts.ready);
  await p.evaluate(
    () =>
      new Promise((done) =>
        requestAnimationFrame(() => requestAnimationFrame(done)),
      ),
  );
  // Resolve anchors from live layout. A changed or off-screen target must be reviewed.
  await p.evaluate((marks) => {
    for (const [label, selector, edge = "lt", pad = 4] of marks) {
      const elements = [...document.querySelectorAll(selector)];
      if (!elements.length) throw Error("Missing target " + selector);
      const rects = elements.map((el) => el.getBoundingClientRect());
      const x = Math.min(...rects.map((r) => r.left)) - pad;
      const y = Math.min(...rects.map((r) => r.top)) - pad;
      const w = Math.max(...rects.map((r) => r.right)) - x + pad;
      const h = Math.max(...rects.map((r) => r.bottom)) - y + pad;
      const size = innerWidth < 650 ? 29 : 37;
      const offset =
        size === 37 && !["A6", "D3", "D4"].includes(label) ? 11 : 0;
      const cx =
        x +
        w * { l: 0, c: 0.5, r: 1 }[edge[0]] +
        offset * { l: -1, c: 0, r: 1 }[edge[0]];
      const cy = y + h * { t: 0, m: 0.5, b: 1 }[edge[1]];
      if (
        cx < size / 2 ||
        cy < size / 2 ||
        cx > innerWidth - size / 2 ||
        cy > innerHeight - size / 2
      )
        throw Error("Marker outside viewport " + label);
      const box = document.createElement("div");
      box.style.cssText =
        "position:fixed;pointer-events:none;z-index:1000;outline:2px solid #aa3517;outline-offset:0;border-radius:12px;box-shadow:0 0 0 4px #fff9;left:" +
        x +
        "px;top:" +
        y +
        "px;width:" +
        w +
        "px;height:" +
        h +
        "px";
      const badge = document.createElement("div");
      badge.textContent = label;
      badge.style.cssText =
        "position:fixed;pointer-events:none;display:grid;place-items:center;background:#a63010;color:white;border:2px solid white;border-radius:50%;box-shadow:0 1px 3px #5122113d;z-index:1001;font:700 " +
        (size === 29 ? 13 : 16) +
        "px system-ui;transform:translate(-50%,-50%);left:" +
        cx +
        "px;top:" +
        cy +
        "px;width:" +
        size +
        "px;height:" +
        size +
        "px";
      document.body.append(box, badge);
    }
  }, items);
  await p.screenshot({
    path: dir + "/" + name + ".png",
    clip,
    animations: "disabled",
  });
  await p.close();
}

async function fill(p, survey) {
  await p.locator("input[name=noise]").nth(4).check();
  for (const name of ["Busy", "Limited", ...(survey ? ["Moderate"] : [])])
    await p.getByRole("radio", { name, exact: true }).check();
  if (survey)
    for (const name of ["Reading", "Studying", "Foot traffic"])
      await p.getByRole("checkbox", { name, exact: true }).check();
}

// Arrange three full panels without scrolling. Their content, input state
// and confirmation come directly from the running demo.
async function compareForms() {
  const p = await screen("map/n6-f", 1480, 1230);
  await fill(p, false);
  await p.evaluate(() => {
    window.quick = document.querySelector("aside").cloneNode(true);
  });
  await p.goto(root + "#survey/n6-f");
  await p.locator(".reportForm .instruction").waitFor();
  assert.equal(await p.locator(".details,.marker .meter").count(), 0);
  await fill(p, true);
  await p.evaluate(() => {
    window.survey = document.querySelector("aside").cloneNode(true);
  });
  await p.getByRole("button", { name: "Submit survey" }).click();
  await p.locator(".success").waitFor();
  assert.deepEqual(await p.locator(".hist b").allTextContents(), [
    "2",
    "1",
    "0",
    "0",
    "0",
  ]);
  const height = await p.evaluate(() => {
    const panels = [
      window.quick,
      window.survey,
      document.querySelector("aside").cloneNode(true),
    ];
    const sheet = document.createElement("section");
    sheet.style.cssText =
      "display:flex;align-items:flex-start;gap:38px;padding:34px;background:#f5f5fa";
    document.body.replaceChildren(sheet);
    panels.forEach((box, i) => {
      box.id = "panel" + i;
      box.style.cssText =
        "flex:1;width:auto;padding:26px 30px 24px;overflow:visible";
      box.removeAttribute("inert");
      // Keep radio groups in separate form owners.
      sheet.append(box);
    });
    return Math.ceil(sheet.getBoundingClientRect().height);
  });
  assert(height < 1230);
  await plate(
    p,
    "d-reports",
    [
      ["D1", "#panel0 .details", "lm"],
      ["D2", "#panel0 fieldset", "lm"],
      ["D3", "#panel1 .periods", "rm"],
      [
        "D4",
        "#panel1 fieldset:nth-of-type(4),#panel1 fieldset:nth-of-type(5),#panel1 fieldset:nth-of-type(6)",
        "rm",
      ],
      ["D5", "#panel2 .details", "rm"],
      ["D6", "#panel2 .compare,#panel2 h4,#panel2 .hist", "rm"],
    ],
    { x: 0, y: 0, width: 1480, height },
  );
}
async function sources() {
  const p = await screen("find/0", 1200, 900);
  await p.locator(".scoreNote").click();
  await p.locator("#match-periodicals").waitFor();
  // Keep original ranks. This is a comparison of four separate list extracts.
  const height = await p.evaluate(() => {
    const ids = ["n6-f", "sky-lounge", "the-alcove", "periodicals"];
    const parent = document.createElement("div");
    parent.style.cssText =
      "display:grid;grid-template-columns:1fr 1fr;gap:32px;padding:36px;background:#f5f5fa";
    for (const id of ids) {
      const card = document.getElementById("match-" + id).cloneNode(true);
      card.style.cssText =
        "background:white;padding:25px 32px 29px;min-height:178px;align-content:center";
      const slot = document.createElement("div");
      slot.append(card);
      parent.append(slot);
    }
    document.body.replaceChildren(parent);
    return Math.ceil(parent.getBoundingClientRect().height);
  });
  assert.deepEqual(
    await p
      .locator(".evidence")
      .evaluateAll((nodes) => nodes.map((n) => n.dataset.source)),
    ["Recent reports", "Limited data", "Historical pattern", "Unknown"],
  );
  await plate(
    p,
    "f-sources",
    ["n6-f", "sky-lounge", "the-alcove", "periodicals"].map((id, i) => [
      "F" + (i + 1),
      "#match-" + id + " .evidence",
      "lb",
      6,
    ]),
    { x: 0, y: 0, width: 1200, height },
  );
}
// Compare the same result from one local session before and after survey D.
async function updateExample() {
  const p = await screen("find/0", 1240, 940);
  await p.locator("#match-n6-f").waitFor();
  assert.equal(await p.locator("#match-n6-f .rank").innerText(), "1");
  assert.match(await p.locator("#match-n6-f .matchScore").innerText(), /^98%/);
  await p.evaluate(() => {
    window.initialCard = document.querySelector("#match-n6-f").cloneNode(true);
  });
  await p.goto(root + "#survey/n6-f");
  await fill(p, true);
  await p.getByRole("button", { name: "Submit survey" }).click();
  await p.locator(".success").waitFor();
  await p.goto(root + "#find/0");
  await p.locator(".scoreNote").click();
  await p.locator("#match-n6-f").waitFor();
  assert.match(await p.locator("#match-n6-f .matchScore").innerText(), /^79%/);
  assert.equal(
    await p.locator("#match-n6-f .evidence").getAttribute("data-source"),
    "Limited data",
  );
  assert.equal(
    await p.locator(".matchRow").first().getAttribute("id"),
    "match-book-corner",
  );
  const height = await p.evaluate(() => {
    const then = window.initialCard;
    const now = document.querySelector("#match-n6-f").cloneNode(true);
    const cards = document.createElement("div");
    cards.style.cssText =
      "display:grid;grid-template-columns:1fr 1fr;gap:48px;padding:42px;background:#f5f5fa";
    for (const [i, card] of [then, now].entries()) {
      card.id = "observation-" + i;
      card.style.cssText =
        "background:white;padding:25px 32px 29px;min-height:178px;align-content:center";
      const slot = document.createElement("div");
      slot.append(card);
      cards.append(slot);
    }
    document.body.replaceChildren(cards);
    return Math.ceil(cards.getBoundingClientRect().height);
  });
  await plate(
    p,
    "i-update",
    [
      ["I1", "#observation-0", "lt"],
      ["I2", "#observation-1", "rt"],
    ],
    { x: 0, y: 0, width: 1240, height },
  );
}
// Use an empty temporary directory. Strip both QR images and all URLs
// before capture so the illustration cannot be used to join a room.
async function hostPage() {
  const dir = mkdtempSync(resolve(tmpdir(), "hush-review-"));
  const host = spawn(process.execPath, ["release/Hush-room.mjs"], {
    env: { ...process.env, HUSH_DATA_DIR: dir, HUSH_PORT: "0" },
  });
  try {
    const url = await new Promise((done, reject) => {
      let log = "";
      host.stdout.on("data", (chunk) => {
        log += chunk;
        const match = log.match(/Hush host (http:\/\/127\.0\.0\.1:\d+\/)/);
        if (match) done(match[1]);
      });
      host.on("error", reject);
      host.on("exit", () => reject(Error("Loopback preview failed")));
    });
    const p = await browser.newPage({ viewport: { width: 860, height: 740 } });
    await p.goto(url);
    assert.equal(await p.locator("section svg").count(), 2);
    await p.evaluate(() => {
      for (const node of document.querySelectorAll("section svg")) {
        const mask = document.createElement("div");
        mask.style.cssText =
          "width:228px;height:228px;margin:12px auto;border-radius:12px;display:grid;place-items:center;color:#675c89;background:repeating-linear-gradient(135deg,#f4f2fb 0 10px,#efecf8 10px 20px)";
        mask.textContent = "二维码已隐藏";
        node.replaceWith(mask);
      }
      for (const link of document.querySelectorAll("a")) {
        link.removeAttribute("href");
        if (!link.classList.contains("open"))
          link.textContent = "试填链接已隐藏";
      }
    });
    assert.equal(await p.locator("svg, a[href]").count(), 0);
    assert.doesNotMatch(
      await p.locator("body").innerText(),
      /http|127[.]0[.]0[.]1|\/r\//,
    );
    await plate(p, "h-room", [
      ["H1", "section:first-child", "lt"],
      ["H2", "section:last-child", "rt"],
      ["H3", ".open", "rm"],
      ["H4", "main p:last-child", "lm", 8],
    ]);
  } finally {
    host.kill();
    rmdirSync(dir);
  }
}
try {
  const a = await screen("find/0");
  await a.locator(".featured").waitFor();
  await plate(a, "a-find", [
    ["A1", ".intents", "lm"],
    ["A2", ".results", "lm", 0],
    ["A3", ".featured", "lm"],
    ["A4", ".scoreNote", "rm", 0],
    ["A5", ".quickLink", "lm"],
    ["A6", "header .demo", "rb"],
  ]);
  const b = await screen("map/5F");
  await b.locator(".marker").first().waitFor();
  await plate(b, "b-map", [
    ["B1", ".views", "lt"],
    ["B2", ".rail", "lm"],
    ["B3", ".heading", "rt"],
    ["B4", ".periods", "rm"],
    ["B5", "#row-n5-c", "rm"],
    ["B6", "#suggest", "rm"],
  ]);
  const c = await screen("survey");
  await c.locator(".marker").first().waitFor();
  assert.equal(
    await c.locator(".marker .meter,.row .meta,.details").count(),
    0,
  );
  await plate(c, "c-survey", [
    ["C1", "nav a[aria-current]", "cb", -3],
    ["C2", ".librarySheet .marker", "rb", 9],
    ["C3", "aside .row", "rm"],
    ["C4", ".legend", "lm"],
  ]);
  await compareForms();
  const e = await screen("find/0/n6-f", 1440, 925);
  await e.locator(".marker[aria-pressed=true]").waitFor();
  await plate(e, "e-index", [
    ["E1", ".question .explain", "lm"],
    ["E2", ".marker[aria-pressed=true]", "lb", 7],
    ["E3", ".detailTitle .matchScore", "lt"],
    ["E4", ".matchDetail .evidence,.reasons", "lt"],
    ["E5", ".factor", "lm"],
    ["E6", ".matchDetail summary", "rm"],
  ]);
  await sources();
  const g = await screen("find/0", 430, 891);
  await plate(g, "g-mobile", [
    ["G1", ".intents", "ct", 0],
    ["G2", ".matchRow:first-child", "rm", 1],
  ]);
  const h = await screen("find/0/n6-f", 430, 891);
  await plate(h, "g-locate", [
    ["G3", ".locate", "lt", 2],
    ["G4", ".detailActions .primary", "rt", 2],
  ]);
  await hostPage();
  await updateExample();
} finally {
  await browser.close();
}
