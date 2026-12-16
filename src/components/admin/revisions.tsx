"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { adminApi, message } from "./api";
import type { useEditor } from "./use-editor";
import type { Translation } from "@/lib/cms-types";
type History = {
  job: null | { due: string; error: string };
  items: {
    id: number;
    reason: string;
    title: string;
    version: number;
    created_at: string;
  }[];
};
const reasons: Record<string, string> = {
  schedule: "预约",
  publish: "发布",
  checkpoint: "手动保存",
  before_restore: "恢复前",
  review: "已复核",
  import: "导入",
  mcp: "Agent 写入",
  before_mcp: "Agent 修改前",
};
const stamp = (date: string) =>
  new Date(date).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai" });
export function Revisions({
  editor,
  beforeSchedule,
  locale,
}: {
  beforeSchedule: () => void;
  editor: ReturnType<typeof useEditor<"posts">>;
  locale: "zh" | "en";
}) {
  const [history, set] = useState<History>(),
    [selected, choose] = useState<{ id: number; value: Translation }>(),
    [date, when] = useState(""),
    [error, say] = useState("");
  const { id, version } = editor.server,
    api = "history/" + id + "?locale=" + locale;
  useEffect(() => {
    let active = true;
    adminApi<History>(api)
      .then((h) => {
        if (active) {
          set(h);
          say("");
        }
      })
      .catch((e) => {
        if (active) say(message(e));
      });
    return () => {
      active = false;
    };
  }, [api, version]);
  const job = history?.job;
  return (
    <details className="mb-4 rounded-xl border p-4" open={!!job || undefined}>
      <summary className="cursor-pointer">
        发布计划与版本历史　
        <small>
          {job
            ? job.error || "北京时间 " + stamp(job.due)
            : (history?.items.length ?? 0) + " 个版本"}
        </small>
      </summary>
      <div className="my-4 flex flex-wrap items-center gap-2">
        <label>
          北京时间{" "}
          <input
            type="datetime-local"
            className="admin-input"
            value={date}
            onChange={(e) => when(e.target.value)}
          />
        </label>
        <Button
          disabled={!date}
          onClick={() => {
            const d = new Date(date + "+08:00");
            if (!Number.isFinite(d.valueOf())) return say("日期无效");
            beforeSchedule();
            void editor.action("schedule", locale, { due: d.toISOString() });
          }}
        >
          {job ? "重新预约" : "预约发布"}
        </Button>
        {job && (
          <Button
            variant="outline"
            onClick={() => editor.action("cancel", locale)}
          >
            取消预约
          </Button>
        )}
        <Button
          variant="outline"
          onClick={() => editor.action("checkpoint", locale)}
        >
          保存检查点
        </Button>
        {editor.draft.data.zh?.content && editor.draft.data.en?.content && (
          <Button
            variant="outline"
            onClick={() => editor.action("review", locale)}
          >
            双语已复核
          </Button>
        )}
      </div>
      <p className="admin-muted">
        预约后修改本语言或地址将暂停发布。恢复历史仅修改当前语言的草稿。
      </p>
      {error && <p role="alert">{error}</p>}
      <div className="max-h-48 overflow-auto">
        {history?.items.map((v) => (
          <button
            key={v.id}
            className="entry w-full text-left"
            onClick={async () => {
              try {
                choose({
                  id: v.id,
                  value: (
                    await adminApi<{ snapshot: Translation }>(
                      api + "&revision=" + v.id,
                    )
                  ).snapshot,
                });
              } catch (e) {
                say(message(e));
              }
            }}
          >
            {stamp(v.created_at)} · {reasons[v.reason]} · v{v.version} {v.title}{" "}
            <small>对比</small>
          </button>
        ))}
      </div>
      {selected && (
        <>
          <div className="grid sm:grid-cols-2 gap-3 my-4">
            {[selected.value, editor.draft.data[locale]!].map((p, i) => (
              <div key={i}>
                <b>{i ? "当前稿" : "历史稿"}</b>
                <pre className="whitespace-pre-wrap break-all overflow-auto h-64 text-xs p-3 bg-muted">
                  {[
                    p.title,
                    p.description,
                    p.content,
                    JSON.stringify({ ...p, content: undefined }, null, 2),
                  ].join("\n\n")}
                </pre>
              </div>
            ))}
          </div>
          <Button
            variant="outline"
            onClick={async () => {
              if (
                confirm("恢复为新草稿？当前稿将保留为检查点。") &&
                (await editor.action("revert", locale, {
                  revision: selected.id,
                }))
              )
                choose(undefined);
            }}
          >
            恢复到草稿
          </Button>
        </>
      )}
    </details>
  );
}
