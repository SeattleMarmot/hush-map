import { Clock3, Map, Compass, ClipboardList, RotateCcw } from "lucide-react";
import { timeIn } from "./summary/Noise";
import { mapUrl } from "../services/assets";
import type { ReportRepository } from "../services/reportRepository";

export function Demo({ shared = false }: { shared?: boolean }) {
  return (
    <span className="demo">
      <i />
      {shared ? "Shared demo" : "Demo · Sample data"}
    </span>
  );
}
export function Header({
  repo,
  clock,
  current,
  modal = false,
  failed,
}: {
  repo: ReportRepository;
  clock: number;
  current: "map" | "survey" | "find";
  modal?: boolean;
  failed: () => void;
}) {
  const tabs = [
    ["find", Compass, "Find a space"],
    ["map", Map, "Explore map"],
    ["survey", ClipboardList, "Campus survey"],
  ] as const;
  return (
    <header inert={modal}>
      <div className="wrap top">
        <a className="brand" href="#find">
          <img src={mapUrl("/mark.svg")} alt="" />
          Hush
        </a>
        <nav aria-label="Main">
          {tabs.map(([link, Icon, text]) => (
            <a
              href={"#" + link}
              key={link}
              aria-current={link === current ? "page" : undefined}
            >
              <Icon size={17} />
              {text}
            </a>
          ))}
        </nav>
        <span className="clock">
          <Clock3 size={15} />
          {timeIn(clock, repo.listCampus().timezone)} · Shanghai
        </span>
        <Demo shared={repo.shared} />
        {!repo.shared && (
          <button
            className="reset"
            title="Reset demo"
            aria-label="Reset demo"
            onClick={async () => {
              if (
                confirm(
                  "Replace local demo reports and pending suggestions with the original examples?",
                )
              ) {
                try {
                  await repo.reset();
                  location.reload();
                } catch {
                  failed();
                }
              }
            }}
          >
            <RotateCcw size={17} />
          </button>
        )}
      </div>
    </header>
  );
}
