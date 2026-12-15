"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, RefreshCw, Waves } from "lucide-react";
import { Button } from "@/components/ui/button";
import { seals, shores, states, type Queue, type Review, type BottleDesk } from "@/lib/drift/contract";
import { adminApi, jsonBody, message } from "./api";
import { BottlePolicy } from "./bottle-rules";
import { Scenery } from "./scenery";
import { usePaneMotion } from "@/components/layout/motion";
import "./bottle-review.css";
const labels = { live: "已放行", reported: "举报待审", hidden: "已隐藏", pending: "历史待审" } as const;
type Tab = keyof typeof labels;
const endpoint = "lake/bottles";
export function BottleReview({ initial, desk }: { initial: Queue; desk: BottleDesk }) {
  const [data, set] = useState(initial);
  const [config, update] = useState(desk);
  const [tab, choose] = useState<Tab>("live");
  const [page, go] = useState(1);
  const [busy, wait] = useState(false);
  const [error, warn] = useState("");
  const [notice, say] = useState("");
  const letters = usePaneMotion<HTMLElement>(data, ":scope > article, :scope > .bottle-empty");
  async function refresh(key = tab, n = page, edit?: { item: Review; status: "live" | "hidden" }) {
    if (busy) return;
    wait(true);
    warn("");
    say("");
    try {
      if (edit) {
        const {
          item: { id, version },
          status,
        } = edit;
        await adminApi(endpoint, jsonBody({ id, version, status }, "POST"));
        say(status === "live" ? "已放行。" : "已隐藏。");
      }
      const query = (p: number) => adminApi<Queue>(endpoint + "?status=" + key + "&page=" + p);
      const [next, current] = await Promise.all([query(n), adminApi<BottleDesk>("lake/bottle-rules")]);
      let latest = next;
      if (n > 1 && !latest.items.length) latest = await query(--n);
      update((previous) =>
        previous.version > current.version ? { ...previous, stats: current.stats } : current,
      );
      set(latest);
      go(n);
      choose(key);
    } catch (e) {
      warn(message(e) + " 请刷新后核对最新状态。");
    } finally {
      wait(false);
    }
  }
  return (
    <div className="admin-page bottle-desk">
      <header className="studio-head">
        <h1 className="admin-title">漂流瓶管理</h1>
        <Link className="text-sm underline" href="/admin/settings/email">
          邮箱登录设置
        </Link>
        <Link href="/admin/lake" className="inline-flex items-center gap-1">
          <ArrowLeft size={15} />
          星落湖
        </Link>
        <Button variant="outline" disabled={busy} onClick={() => void refresh()}>
          <RefreshCw size={15} />
          刷新
        </Button>
      </header>
      <section className="studio-welcome bottle-banner">
        <Scenery lit />
        <div>
          <small>星落湖　/　水上邮路</small>
          <h2>关键词机审已开启</h2>
          <p>新信通过即放漂，回信直接送达。被举报的信会暂停展示。</p>
        </div>
      </section>
      <nav aria-label="机审概况" className="bottle-metrics">
        <button disabled={busy} onClick={() => void refresh("live", 1)}>
          今日机审通过<strong>{config.stats.passed}</strong>
        </button>
        <a href="#bottle-hits">
          今日拦截<strong>{config.stats.blocked}</strong>
        </a>
        <button disabled={busy} onClick={() => void refresh("reported", 1)}>
          待处理举报<strong>{config.stats.reported}</strong>
        </button>
        <a href="#bottle-terms">
          生效关键词<strong>{config.terms.length}</strong>
        </a>
      </nav>
      <div className="bottle-workspace">
        <section className="sheet" ref={letters}>
          <h2 className="flex items-center gap-2">
            <Waves size={19} />
            旅人来信
          </h2>
          <p className="text-sm text-muted-foreground mt-2 mb-4">
            原信最多漂给 5 位旅人。隐藏原信时暂停展示其回信，重新放行前请核对正文。
          </p>
          <div className="flex flex-wrap gap-2 mb-3">
            {(Object.keys(labels) as Tab[])
              .filter((k) => k !== "pending" || config.stats.pending || tab === k)
              .map((k) => (
                <Button
                  key={k}
                  variant={tab === k ? "default" : "outline"}
                  disabled={busy}
                  aria-pressed={tab === k}
                  onClick={() => void refresh(k, 1)}
                >
                  {labels[k]}
                  {k === tab
                    ? " · " + data.count
                    : k === "reported" && config.stats.reported > 0
                      ? " · " + config.stats.reported
                      : k === "pending"
                        ? " · " + config.stats.pending
                        : ""}
                </Button>
              ))}
          </div>
          {notice && <p role="status">{notice}</p>}
          {error && (
            <p role="alert" className="my-3">
              {error}
            </p>
          )}
          {!data.items.length && (
            <p className="bottle-empty text-muted-foreground my-8 text-sm">这里暂时没有信件。</p>
          )}
          {data.items.map((m) => (
            <article key={m.id} className="border-t py-5 grid gap-3 min-w-0">
              <div className="flex flex-wrap gap-x-3 gap-y-1 items-center text-sm">
                <strong>
                  {m.original ? "给投瓶人的回信" : "漂流瓶原信"} · {seals[m.seal][0]}
                </strong>
                <span>{shores[m.shore][0]}</span>
                <span>{states[m.status][0]}</span>
                {m.ruleVersion && <small className="text-[var(--ink)]">机审 v{m.ruleVersion}</small>}
                {!!m.reports && <span>收到 {m.reports} 次举报</span>}
                <small className="text-muted-foreground">
                  {m.locale === "zh" ? "中文界面" : "英文界面"} ·{" "}
                  {new Date(m.at).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai" })}
                </small>
              </div>
              {m.original && (
                <blockquote
                  className="border-l-2 pl-4 text-sm whitespace-pre-wrap break-all text-muted-foreground"
                  dir="auto"
                >
                  原信 · {m.original}
                </blockquote>
              )}
              <p className="whitespace-pre-wrap break-all" dir="auto">
                {m.body}
              </p>
              <div className="flex flex-wrap gap-2">
                {m.status !== "live" && (
                  <Button
                    disabled={busy}
                    onClick={() => void refresh(tab, page, { item: m, status: "live" })}
                  >
                    {m.original ? "放行回信" : "放行原信"}
                  </Button>
                )}
                {m.status !== "hidden" && (
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() => void refresh(tab, page, { item: m, status: "hidden" })}
                  >
                    隐藏
                  </Button>
                )}
              </div>
            </article>
          ))}
          {(page > 1 || data.more) && (
            <div className="flex gap-4 items-center">
              <Button
                variant="outline"
                disabled={busy || page === 1}
                onClick={() => void refresh(tab, page - 1)}
              >
                上一页
              </Button>
              <span>第 {page} 页</span>
              <Button
                variant="outline"
                disabled={busy || !data.more}
                onClick={() => void refresh(tab, page + 1)}
              >
                下一页
              </Button>
            </div>
          )}
        </section>
        <BottlePolicy
          desk={config}
          loading={busy}
          saved={(row) => update((prev) => ({ ...prev, ...row }))}
        />
      </div>
    </div>
  );
}
