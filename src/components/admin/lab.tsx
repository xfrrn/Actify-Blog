"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { adminApi, jsonBody, message } from "./api";
import { useRouter } from "next/navigation";
const labels = {
  title: "实验名称",
  hypothesis: "问题和假设",
  target: "影响页面或作品",
  start: "开始日期",
  end: "结束日期",
  baseline: "基线与来源",
  change: "改动记录",
  control: "对照组",
  result: "观察结果",
  review: "复盘",
};
type Experiment = {
  id: number;
  version: number;
  details: Record<string, string>;
};
export function Experiments({ items }: { items: Experiment[] }) {
  const [list, set] = useState(items),
    [error, say] = useState(""),
    [busy, lock] = useState(false);
  return (
    <>
      <p role="alert">{error}</p>
      {[
        ...list,
        { id: 0, version: 0, details: {} as Record<string, string> },
      ].map((item) => (
        <details key={item.id} className="my-3">
          <summary className="cursor-pointer">
            {item.details.title || "＋ 新实验"}
          </summary>
          <form
            className="grid gap-3 sm:grid-cols-2 py-4"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = e.currentTarget;
              lock(true);
              try {
                const result = await adminApi<Experiment>(
                  "experiments",
                  jsonBody({
                    details: Object.fromEntries(new FormData(f)),
                    key: item.id,
                    version: item.version,
                  }),
                );
                set([result, ...list.filter((v) => v.id !== result.id)]);
                if (!item.id) f.reset();
                say("已保存");
              } catch (e) {
                say(message(e));
              } finally {
                lock(false);
              }
            }}
          >
            {Object.entries(labels).map(([k, n]) => (
              <label key={k}>
                {n}
                <textarea
                  className="admin-input"
                  name={k}
                  required={k === "title"}
                  defaultValue={item.details[k]}
                />
              </label>
            ))}
            <Button disabled={busy}>保存实验</Button>
          </form>
        </details>
      ))}
    </>
  );
}
export function Moderate({ id }: { id: number }) {
  const router = useRouter(),
    [error, say] = useState("");
  return (
    <div className="flex gap-2">
      {["published", "hidden"].map((status, i) => (
        <Button
          key={i}
          variant="outline"
          size="sm"
          onClick={async () => {
            try {
              await adminApi("comments", jsonBody({ key: id, status }));
              window.dispatchEvent(new Event("actify-feedback"));
              router.refresh();
            } catch (e) {
              say(message(e));
            }
          }}
        >
          {i ? "隐藏" : "公开"}
        </Button>
      ))}
      {error}
    </div>
  );
}
