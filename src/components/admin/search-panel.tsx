"use client";
import { useState } from "react";
import { adminApi, message } from "./api";
import type { Metrics } from "@/lib/search-metrics";
import { Button } from "@/components/ui/button";
export function SearchPanel() {
  const [data, show] = useState<Metrics>(),
    [busy, set] = useState(false),
    [error, say] = useState("");
  const urls = new Set(
    data
      ? [...data.recent.rows, ...data.previous.rows].map((v) => v.value)
      : [],
  );
  return (
    <section className="sheet space-y-3">
      <h2>Google 搜索 · SEO-Worker</h2>
      <p>
        按搜索数据日期，对比截至昨天的两段 28 天。每期取站内点击前 50
        个网址中的文章。未返回的数据标为未知。
      </p>
      <Button
        variant="outline"
        disabled={busy}
        onClick={async () => {
          set(true);
          say("");
          show(undefined);
          try {
            const result = await adminApi<Metrics | null>("search-metrics");
            if (result) show(result);
            else say("未连接，需配置项目级只读权限。");
          } catch (e) {
            say(message(e));
          } finally {
            set(false);
          }
        }}
      >
        {busy ? "读取中…" : "读取搜索表现"}
      </Button>
      <p role="status">{error}</p>
      {data && (
        <>
          {[data.recent, data.previous].map((d) => (
            <p key={d.start}>
              {d.start} 至 {d.end} · 已检查 {d.checked} 天 · 受限 {d.limited} 天
              · 沿用旧值 {d.retained} 天
            </p>
          ))}
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr>
                  <th>文章</th>
                  <th>近期曝光 / 点击</th>
                  <th>前期曝光 / 点击</th>
                </tr>
              </thead>
              <tbody>
                {Array.from(urls).map((url) => (
                  <tr key={url}>
                    <td className="py-2">{new URL(url).pathname}</td>
                    {[data.recent, data.previous].map((d) => {
                      const r = d.rows.find((v) => v.value === url);
                      return (
                        <td key={d.start} className="text-center">
                          {r
                            ? r.impressions +
                              " / " +
                              r.clicks +
                              (r.incomplete ? "（未定稿）" : "")
                            : "未知"}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!urls.size && <p>暂无可展示的文章数据。</p>}
        </>
      )}
    </section>
  );
}
