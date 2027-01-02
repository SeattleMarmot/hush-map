import { createRoot } from "react-dom/client";
import { useState } from "react";
import {
  Layers,
  Compass,
  ChevronLeft,
  ChevronRight,
  Scan,
  ShieldCheck,
  Eye,
  EyeOff,
} from "lucide-react";
import { directions, correction } from "./levels";
import { MapPanel } from "./MapPanel";
import { Legend } from "./Rooms";
import { continuous, type Focus } from "./Plan";
import type { Sheet } from "./geometry";
const { test, sheets }: { test: boolean; sheets: Sheet[] } = JSON.parse(
  document.getElementById("sheets")!.textContent!,
);
const names = { N: "北", E: "东", S: "南", W: "西" };
const privateLayer = sheets.some((s) => s.details);
const total = sheets.filter((s) => s.drawing).length;
function Guide({ focus }: { focus: Focus }) {
  return (
    <svg className="rose" viewBox="-110 -110 220 220" aria-hidden="true">
      <circle r="94" />
      <circle r="66" strokeDasharray="2 4" />
      <circle r="38" />
      {Array.from({ length: 72 }, (_, i) => (
        <path
          key={i}
          d={`M0 -94 V-${i % 9 === 0 ? 82 : i % 3 === 0 ? 86 : 90}`}
          transform={`rotate(${i * 5})`}
        />
      ))}
      {directions.map((dir, i) => (
        <path
          key={dir}
          className={focus === dir ? "lit" : "ray"}
          d="M0 -12 L-9 -29 L0 -68 L9 -29Z"
          transform={`rotate(${i * 90})`}
        />
      ))}
      <path className="north" d="M0 -76 L13 -19 L0 -27 L-13 -19Z" />
      <circle className="hub" r="5" />
    </svg>
  );
}
function Atlas() {
  const [index, setIndex] = useState(() => {
    const start = sheets.findIndex(
      (s) => s.floorId === window.location.hash.slice(1),
    );
    return start < 0 ? 2 : start;
  });
  const [focus, setFocus] = useState<Focus>("all");
  const [locate, setLocate] = useState<{ index: number }>();
  const [show, setShow] = useState(true);
  const { drawing: d, label, sourceUp, details, note } = sheets[index];
  const edge = d?.pieces.some((p) => p.kind === "outline");
  const link = d?.pieces.find((p) => p.kind === "terrace" || p.kind === "link");
  const known = focus === "all" || d?.pieces.some((p) => p.direction === focus);
  const state = d ? "草图待核对" : "待接入底图";
  const change = (next: number) => {
    if (!sheets[next]) return;
    setLocate(undefined);
    setIndex(next);
    // A fragment only contains the stable floor ID. No data goes to storage.
    try {
      window.history.replaceState(null, "", "#" + sheets[next].floorId);
    } catch {
      /* Some file viewers block history changes. The map still works. */
    }
    setFocus("all");
  };
  return (
    <main>
      <header>
        <div className="brand">
          <span>
            <Layers size={21} />
          </span>{" "}
          Hush <em>/</em> <strong>校园底图</strong>
        </div>
        <div className="private">
          <ShieldCheck size={16} />
          {test ? "测试图形 · 非校园" : privateLayer ? "本地核对" : "纯轮廓"}
        </div>
      </header>
      <div className="heading">
        <h1>
          上海纽约大学 <span>· 楼层核对</span>
        </h1>
        <div className="progress">
          <span>{total} / 11 层已载入</span>
          <div aria-hidden="true">
            {sheets.map((s) => (
              <i
                key={s.floorId}
                data-ready={!!s.drawing}
                data-now={s.floorId === sheets[index].floorId}
              />
            ))}
          </div>
        </div>
      </div>
      <nav
        aria-label="选择楼层"
        onKeyDown={(e) => {
          const target = (
            {
              ArrowRight: index + 1,
              ArrowLeft: index - 1,
              Home: 0,
              End: sheets.length - 1,
            } as Record<string, number>
          )[e.key];
          if (target === undefined || !sheets[target]) return;
          e.preventDefault();
          change(target);
          e.currentTarget.querySelectorAll("button")[target].focus();
        }}
      >
        {sheets.map((s, i) => (
          <button
            key={s.floorId}
            aria-pressed={i === index}
            onClick={() => change(i)}
          >
            {s.label}
          </button>
        ))}
      </nav>
      <div className="layout">
        <section className="stage">
          <div className="toolbar">
            <div className="floor">
              <b>{label}</b>
              {details ? (
                <button
                  className="layers"
                  aria-pressed={show}
                  onClick={() => setShow(!show)}
                >
                  {show ? <Eye size={16} /> : <EyeOff size={16} />} 房间图层
                </button>
              ) : (
                <small>{state}</small>
              )}
            </div>
            <div className="focus" role="group" aria-label="方向焦点">
              <button
                aria-pressed={focus === "all"}
                onClick={() => setFocus("all")}
              >
                全层
              </button>
              {directions.map((dir) => (
                <button
                  key={dir}
                  aria-label={names[dir] + "向"}
                  aria-pressed={focus === dir}
                  onClick={() => setFocus(focus === dir ? "all" : dir)}
                >
                  {dir}
                </button>
              ))}
            </div>
          </div>
          <div
            className="board"
            data-gesture-surface=""
            data-focus={focus}
            data-loaded={!!d}
          >
            <span className="tick tl" />
            <span className="tick tr" />
            <span className="tick bl" />
            <span className="tick br" />
            {directions.map((dir) => (
              <button
                key={dir}
                className={"cardinal " + dir}
                aria-label={"聚焦" + names[dir] + "侧"}
                aria-pressed={focus === dir}
                onClick={() => setFocus(focus === dir ? "all" : dir)}
              >
                {dir}
              </button>
            ))}
            {d ? (
              <MapPanel
                key={d.floorId}
                level={label}
                locate={locate}
                drawing={d}
                focus={focus}
                details={show ? details : undefined}
              />
            ) : (
              <div className="empty">
                <Guide focus={focus} />
                <h2>等待 {label} 参考图</h2>
                <p>当前仅显示方向标尺</p>
              </div>
            )}
          </div>
          <div className="caption" role="status">
            <Compass size={16} />
            {focus === "all"
              ? d
                ? "北朝上 · 双指捏合或滚轮缩放，拖动平移"
                : "北朝上 · 方向标尺"
              : names[focus] +
                "侧 · " +
                (d && continuous(d)
                  ? "渐变仅提示方位，不划分楼翼"
                  : known
                    ? "已突出对应轮廓"
                    : "方位已选，轮廓待核实")}
          </div>
        </section>
        <aside>
          {details && show && <Legend data={details} />}
          {!!details?.use?.meetingRooms?.length && show && (
            <div className="meetingList">
              <h2>会议室 · {details.use.meetingRooms.length} 间</h2>
              <p>点击房号定位。会议室用途已确认，学生使用权限待核实。</p>
              <div>
                {details.use.meetingRooms.map((label) => {
                  const i = details.items.findIndex((x) => x.label === label);
                  return (
                    <button
                      key={label}
                      onClick={() => {
                        setFocus("all");
                        setLocate({ index: i });
                      }}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          <div className="infoTitle">
            <Scan size={18} />
            底图信息
          </div>
          <dl>
            {[
              ["楼层编号", sheets[index].floorId],
              ["参考图上方", names[sourceUp] + " " + sourceUp],
              ["原图转正方式", correction[sourceUp]],
              ["绘图画布", d ? d.width + " × " + d.height : "待核实"],
              ["图形版本", d?.revision ?? "未录入"],
            ].map(([key, value]) => (
              <div key={key}>
                <dt>{key}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <div className="check">
            <h2>{label} 核对事项</h2>
            {d ? (
              <>
                {note && <p>{note}</p>}
                {show && details ? (
                  <p>
                    {details.use?.reviewOnly
                      ? "本层仅供查看。M 标出已确认的会议室，放大可查看房号。"
                      : "底色不代表公共开放。房号可放大查看，问号需核实。"}
                    {!details.items.some((i) => i.kind === "wc") &&
                      "本层卫生间位置尚待核实。"}
                  </p>
                ) : (
                  <p>紫色为楼体简图，比例按照片估绘。</p>
                )}
                {edge && (
                  <p>
                    <i className="swatch" />
                    虚线为原图留白边界。
                  </p>
                )}
                {link && (
                  <p>
                    <i
                      className={
                        "swatch " +
                        (details?.use?.reviewOnly && show ? "link" : link.kind)
                      }
                    />
                    {link.kind === "terrace"
                      ? "天台轮廓，通行情况待核实。"
                      : "连接段示意，通行情况待核实。"}
                  </p>
                )}
                {continuous(d) && <p>主体连续，方向焦点只提示所在侧。</p>}
              </>
            ) : (
              <p>待对照参考图核对北向、外缘和连接位置。</p>
            )}
          </div>
          <div className="step">
            <button
              aria-label="下一层"
              disabled={index === 0}
              onClick={() => change(index - 1)}
            >
              <ChevronLeft size={16} />
              {sheets[index - 1]?.label ?? "已到底层"}
            </button>
            <button
              aria-label="上一层"
              disabled={index === sheets.length - 1}
              onClick={() => change(index + 1)}
            >
              {sheets[index + 1]?.label ?? "已到顶层"}
              <ChevronRight size={16} />
            </button>
          </div>
        </aside>
      </div>
      <footer>
        仅供学习区域示意核对 · 与问卷数据分离 · 请勿用于导航、疏散或建筑安全判断
      </footer>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<Atlas />);
