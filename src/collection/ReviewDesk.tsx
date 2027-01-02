import { useState, useRef, useEffect } from "react";
import { createRoot } from "react-dom/client";
import type { Queue } from "../../scripts/collection/review";
import { libraryData } from "./data";
import { mapUrl } from "../services/assets";

const pack = window.hushOffline?.localMap;
const lib = libraryData(window.hushOffline?.campus, pack);
const labels = {
  open: "待复核",
  keep: "保留",
  separate: "建议独立成区",
  invalid: "标记无效",
  merge: "建议并入",
};
type Area = Queue["areas"][number];
const name = (p: Area) =>
  p.floor +
  " · " +
  p.wing +
  " · " +
  (p.verification_status === "pending"
    ? "候选区 " + p.place_id.replace("pending-", "").toUpperCase()
    : p.place_name);
const status = (p: Area) => p.actions.at(-1)?.action ?? "open";
const areaId = (p: Area) =>
  p.map_revision + "/" + p.floor_id + "/" + p.place_id;
function Locator({ p }: { p: Area }) {
  const sheet = pack?.sheets.find((s) => s.floorId === p.floor_id);
  if (sheet && pack?.revision === p.map_revision) {
    return (
      <svg
        viewBox="0 0 1000 1000"
        style={{ width: "100%", maxHeight: 270 }}
        aria-label={p.floor + " 区域位置"}
        role="img"
      >
        {sheet.drawing.pieces.map((part) => (
          <path
            key={part.id}
            fill="#ebe8fb"
            stroke="#8275b3"
            fillRule="evenodd"
            strokeWidth="3"
            d={part.rings
              .map(
                (r) =>
                  "M" +
                  r.map(([x, y]) => [1000 * x, 1000 * y].join(",")).join("L") +
                  "Z",
              )
              .join(" ")}
          />
        ))}
        <circle
          cx={p.x_norm * 1000}
          cy={p.y_norm * 1000}
          r={21}
          fill="#5837da"
          stroke="white"
          strokeWidth={5}
        />
      </svg>
    );
  }
  const area = lib.areas.find(
    (a) =>
      a.spot.placeId === p.place_id &&
      a.spot.mapRevision === p.map_revision &&
      a.spot.floorId === p.floor_id,
  );
  const floor = lib.campus.floors.find((f) => f.floorId === p.floor_id);
  if (floor && !area && p.map_revision === lib.campus.mapRevision)
    return (
      <div className="locator">
        <img alt={p.floor + " 示意图"} src={mapUrl(floor.mapAssetPath)} />
        <i
          style={{
            left: p.x_norm * 100 + "%",
            top: p.y_norm * 100 + "%",
            width: "4%",
            height: "4%",
            transform: "translate(-50%,-50%)",
          }}
        />
      </div>
    );
  if (!floor || !area) return <p>旧图版本，当前图不适用</p>;
  const { left, right, top, bottom } = area.zone;
  return (
    <div className="locator">
      <img alt={p.floor + " 示意图"} src={mapUrl(floor.mapAssetPath)} />
      <i
        style={{
          left: left * 100 + "%",
          top: top * 100 + "%",
          width: (right - left) * 100 + "%",
          height: (bottom - top) * 100 + "%",
        }}
      />
    </div>
  );
}

function ReviewDesk() {
  const code = useRef("");
  const [data, set] = useState<Queue>();
  const active = !!data;
  useEffect(() => {
    if (!active) return;
    const timer = window.setTimeout(
      () => {
        exit();
      },
      30 * 60 * 1000,
    );
    return () => window.clearTimeout(timer);
  }, [active]);
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const [tab, filter] = useState("全部区域");
  const [selected, select] = useState("");
  function exit() {
    code.current = "";
    set(undefined);
    select("");
    fail("");
    filter("全部区域");
  }
  async function refresh(change?: unknown) {
    if (busy) return;
    wait(true);
    fail("");
    const request = async (path: string, body?: unknown) => {
      const res = await fetch("/team/" + path, {
        method: body ? "POST" : "GET",
        headers: {
          Authorization: "Bearer " + code.current,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
        redirect: "error",
        cache: "no-store",
        credentials: "omit",
        signal: AbortSignal.timeout(8000),
      });
      if (res.status === 401) {
        exit();
        throw Error("临时码错误或已到期。请重新获取。");
      }
      if (!res.ok) throw Error("请求未确认，请刷新核对。");
      return res;
    };
    try {
      if (change) await request("decision", change);
      set(await (await request("queue")).json());
    } catch (e) {
      fail(e instanceof Error ? e.message : "无法连接，请刷新核对。");
    } finally {
      wait(false);
    }
  }
  if (!data)
    return (
      <main className="login">
        <small>HUSH · 本机演示</small>
        <h1>团队审核</h1>
        <p>
          在本机项目目录运行{" "}
          <code>{pack ? "npm run review:campus" : "npm run review"}</code>{" "}
          获取临时码。请勿分享。
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            code.current = String(
              new FormData(e.currentTarget).get("pass"),
            ).trim();
            void refresh();
          }}
        >
          <input
            name="pass"
            aria-label="临时码"
            type="password"
            autoComplete="off"
            required
            placeholder="临时码"
          />
          <button className="primary" disabled={busy}>
            进入审核
          </button>
        </form>
        {error && <p role="alert">{error}</p>}
      </main>
    );
  const pending = data.areas.filter(
    (p) =>
      p.verification_status === "pending" &&
      status(p) === "open" &&
      (p.count > 0 ||
        data.tickets.some(
          (t) =>
            t.placeId === p.place_id &&
            t.revision === p.map_revision &&
            !t.resolved,
        )),
  );
  const issues = data.areas.filter((p) => p.issues.length);
  const tabs = [
    ["全部区域", data.areas.length],
    ["候选区", pending.length],
    ["异常提示", issues.length],
    ["反馈", data.tickets.filter((t) => !t.resolved).length],
  ] as const;
  const areas =
    tab === "候选区" ? pending : tab === "异常提示" ? issues : data.areas;
  const p = areas.find((a) => areaId(a) === selected) ?? areas[0];
  const tickets =
    tab === "反馈"
      ? data.tickets
      : data.tickets.filter(
          (t) => p && t.placeId === p.place_id && t.revision === p.map_revision,
        );
  const inbox = tickets.map((t) => {
    const area = data.areas.find(
      (a) => t.placeId === a.place_id && t.revision === a.map_revision,
    );
    return (
      <article key={t.id}>
        <small>
          {area ? name(area) : "一般反馈"} · {t.topic} ·{" "}
          {t.resolved ? "已处理" : "待处理"}
        </small>
        <p className="note">{t.message}</p>
        {area && tab === "反馈" && (
          <button
            onClick={() => {
              select(areaId(area));
              filter("全部区域");
            }}
          >
            查看区域
          </button>
        )}{" "}
        <button
          disabled={busy}
          onClick={() => refresh({ feedbackId: t.id, resolved: !t.resolved })}
        >
          {t.resolved ? "重新打开" : "标为已处理"}
        </button>
      </article>
    );
  });
  return (
    <main>
      <header>
        <div>
          <small>HUSH · 本机演示</small>
          <h1>逐区审核</h1>
        </div>
        <div>
          <button disabled={busy} onClick={() => refresh()}>
            刷新
          </button>{" "}
          <button disabled={busy} onClick={exit}>
            退出
          </button>
        </div>
      </header>
      <p>
        {pack
          ? "保留已知区域后，当前有效记录才可参与示例推荐。新增记录须再次确认。候选区须并入已保留的地点，重新复核或标记无效将撤回推荐。"
          : "示意地图与虚构反馈 · 审核不改写原始记录。"}
      </p>
      <nav>
        {tabs.map(([title, n]) => (
          <button
            aria-pressed={tab === title}
            key={title}
            onClick={() => {
              select("");
              filter(title);
            }}
          >
            {title} · {n}
          </button>
        ))}
      </nav>
      {error && <p role="alert">{error}</p>}
      {tab === "反馈" ? (
        <section>
          <h2>反馈与问题</h2>
          {inbox.length ? inbox : <p>暂无反馈</p>}
        </section>
      ) : !p ? (
        <section>当前没有需要检查的区域。</section>
      ) : (
        <div className="columns">
          <aside>
            {areas.map((a) => (
              <button
                aria-pressed={areaId(a) === areaId(p)}
                key={areaId(a)}
                onClick={() => select(areaId(a))}
              >
                {name(a)}
                <small>
                  {a.count} 条 · {labels[status(a)]}
                  {a.issues.length ? " · 有提示" : ""}
                </small>
              </button>
            ))}
          </aside>
          <section>
            <h2>{name(p)}</h2>
            <p>
              {p.map_revision} · {p.count} 条原始记录 · {labels[status(p)]}
            </p>
            <Locator p={p} />
            {pack && <p>尚未通过审核的有效记录 {p.pendingReview} 条</p>}
            {p.totals.map((t) => (
              <p key={t}>{t}</p>
            ))}
            {p.issues.length > 0 && (
              <div className="check">
                <b>需要核对</b>
                {p.issues.map((s) => (
                  <p key={s}>{s}</p>
                ))}
                <p>提示仅供复核，分歧可能反映环境变化。</p>
              </div>
            )}
            <form
              key={areaId(p) + ":" + p.actions.length}
              onSubmit={(e) => {
                e.preventDefault();
                const value = String(
                  new FormData(e.currentTarget).get("choice"),
                );
                const [action, target] = value.split("/");
                void refresh({
                  id: p.place_id,
                  revision: p.map_revision,
                  floor: p.floor_id,
                  action,
                  target: target ?? null,
                });
              }}
            >
              <select
                name="choice"
                aria-label="审核意见"
                required
                defaultValue=""
              >
                <option disabled value="">
                  选择审核意见
                </option>
                <option value="keep">保留</option>
                <option value="separate">建议独立成区</option>
                {p.verification_status === "pending" &&
                  data.areas
                    .filter(
                      (a) =>
                        a.map_revision === p.map_revision &&
                        a.floor_id === p.floor_id &&
                        a.verification_status === "reference" &&
                        (!p.wing || a.wing === p.wing),
                    )
                    .map((a) => (
                      <option key={a.place_id} value={"merge/" + a.place_id}>
                        建议并入 {a.place_name}
                      </option>
                    ))}
                <option value="invalid">标记无效</option>
                <option value="open">重新复核</option>
              </select>
              <button disabled={busy} className="primary">
                记录意见
              </button>
            </form>
            {p.actions.length > 0 && (
              <details>
                <summary>审核历史 · {p.actions.length}</summary>
                {p.actions.map((a, i) => (
                  <p key={i}>
                    {new Date(a.at).toLocaleString("zh-CN")} ·{" "}
                    {labels[a.action]} {a.target}
                  </p>
                ))}
              </details>
            )}
            {inbox}
          </section>
        </div>
      )}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<ReviewDesk />);
