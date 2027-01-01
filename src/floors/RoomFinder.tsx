import { useEffect, useRef, useState } from "react";
import { Search, X, ChevronRight } from "lucide-react";
import type { Details } from "./geometry";

export function RoomFinder({
  data,
  level,
  choose,
  close,
}: {
  data: Details;
  level: string;
  choose: (index: number) => void;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    el.querySelector("input")?.focus({ preventScroll: true });
    return () => el.close();
  }, []);
  const labels = data.items
    .flatMap(({ label }, index) => (label ? [{ label, index }] : []))
    .sort((a, b) => a.label.localeCompare(b.label, "en", { numeric: true }));
  const key = query.toUpperCase().replace(/\s/g, "");
  const hits = labels
    .filter(({ label }) => label.includes(key))
    .sort((a, b) => Number(b.label === key) - Number(a.label === key));
  const counts = new Map<string, number>();
  for (const { label } of hits) counts.set(label, (counts.get(label) ?? 0) + 1);
  const shown = new Map<string, number>();
  return (
    <dialog
      ref={dialog}
      className="finder"
      aria-labelledby="finder-title"
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div>
        <div className="finder-title">
          <h2 id="finder-title">{level} 查房号</h2>
          <button aria-label="关闭查找" onClick={close}>
            <X size={19} />
          </button>
        </div>
        <label>
          <Search size={18} />
          <input
            type="search"
            placeholder="输入本层房号或部分数字"
            aria-label="本层房号"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.nativeEvent.isComposing &&
                hits.length === 1
              )
                choose(hits[0].index);
            }}
          />
        </label>
        <p aria-live="polite">
          {hits.length
            ? "找到 " + hits.length + " 个图块"
            : "本层无匹配编号，请检查楼层或缩短关键词。"}
        </p>
        <div className="finder-list">
          {hits.map(({ label, index }) => {
            const n = (shown.get(label) ?? 0) + 1;
            shown.set(label, n);
            return (
              <button key={index} onClick={() => choose(index)}>
                {label}
                {counts.get(label)! > 1 && (
                  <small>
                    图块 {n} / {counts.get(label)}
                  </small>
                )}
                <ChevronRight size={16} />
              </button>
            );
          })}
        </div>
      </div>
    </dialog>
  );
}
