import { createRoot } from "react-dom/client";
import { useState } from "react";
import {
  Layers,
  Compass,
  ChevronLeft,
  ChevronRight,
  Scan,
  ShieldCheck,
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
  const [index, setIndex] = useState(2);
  const [focus, setFocus] = useState<Focus>("all");
  const [show, setShow] = useState(true);
  const { drawing: d, label, sourceUp, details } = sheets[index];
  const edge = d?.pieces.some((p) => p.kind === "outline");
  const link = d?.pieces.find((p) => p.kind === "terrace" || p.kind === "link");
  const known = focus === "all" || d?.pieces.some((p) => p.direction === focus);
  const state = d ? "草图待核对" : "待接入底图";
  const change = (next: number) => {
    if (!sheets[next]) return;
    setIndex(next);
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
          {test ? "测试图形 · 非校园" : "本地核对"}
        </div>
      </header>
      <div className="heading">
        <h1>
          上海纽约大学 <span>· 楼层核对</span>
        </h1>
        <div className="progress">
          <span>{total} / 11 层有草图</span>
          <div aria-hidden="true">
            {sheets.map((s) => (
              <i key={s.floorId} data-ready={!!s.drawing} />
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
                  房间图层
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
          <div className="board" data-focus={focus}>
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
              ? "北朝上 · 点图放大，拖动查看"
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
          <div className="infoTitle">
            <Scan size={18} />
            底图信息
          </div>
          <dl>
            {[
              ["楼层编号", sheets[index].floorId],
              ["参考图上方", names[sourceUp] + " " + sourceUp],
              ["校正至北朝上", correction[sourceUp]],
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
                <p>
                  {show && details
                    ? "房号按图录入。楼梯、电梯按组示意，分区边界待核对。"
                    : "北朝上 · 紫色为楼体简图。比例按照片估绘。"}
                </p>
                {edge && (
                  <p>
                    <i className="swatch" />
                    白底细框沿用原图的留白边界，用途待核实。
                  </p>
                )}
                {link && (
                  <p>
                    <i className={"swatch " + link.kind} />
                    {link.kind === "terrace"
                      ? "西南侧天台连接西翼与南翼。"
                      : "西北侧通道连接西翼与北翼。"}
                  </p>
                )}
                {continuous(d) && <p>主体连续，方向焦点只提示所在侧。</p>}
              </>
            ) : (
              <p>待对照参考图核对北向、外缘和连接位置。</p>
            )}
          </div>
          <div className="step">
            <button disabled={index === 0} onClick={() => change(index - 1)}>
              <ChevronLeft size={16} />
              下一层
            </button>
            <button
              disabled={index === sheets.length - 1}
              onClick={() => change(index + 1)}
            >
              上一层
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
