import { readFileSync } from "node:fs";
import { serve, teamRequest } from "./server";
import { simulate } from "./simulation";
import { writeFiles } from "./export";

process.umask(0o077);
const unified = process.argv.includes("--unified");
if (unified) process.argv.splice(process.argv.indexOf("--unified"), 1);
const dir = unified ? ".local/unified-demo" : ".local/collection-demo";
const [, , command, arg, id] = process.argv;
if (command === "serve") {
  const server = serve(
    Number(process.env.COLLECTION_PORT ?? (unified ? 4196 : 4195)),
    dir,
    readFileSync(new URL("collection.html", import.meta.url), "utf8"),
    readFileSync(new URL("review.html", import.meta.url), "utf8"),
    unified
      ? JSON.parse(readFileSync(new URL("pack.json", import.meta.url), "utf8"))
      : undefined,
  );
  for (const signal of ["SIGTERM", "SIGINT"])
    process.once(signal, () => server.close());
} else if (command === "simulate") {
  const { before, after } = simulate();
  writeFiles(".local/synthetic/before", before);
  writeFiles(".local/synthetic/after", after);
} else if (command === "review") {
  const { url, pass } = await (await teamRequest(dir, "pass")).json();
  console.log(
    "团队审核 · 仅限本机，勿分享。打开 " +
      url +
      " 后输入下方临时码（30 分钟内有效，重新生成会让旧码失效）",
  );
  console.log(pass);
} else if (command === "export") {
  if (arg === undefined)
    writeFiles(dir + "/exports", await (await teamRequest(dir)).json());
  else if (["exclude", "remove"].includes(arg) && id) {
    await teamRequest(dir, arg, id);
    console.log("Review recorded. Refresh the exports with npm run team.");
  } else throw Error("Expected npm run team [-- exclude|remove RECEIPT]");
} else throw Error("Unknown collection command");
