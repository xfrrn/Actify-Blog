"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Boxes,
  Heart,
  MessageCircle,
  RotateCw,
  UserRoundPlus,
} from "lucide-react";
import { Pixel } from "@/components/lake/frame";
import type { Day, Metric, Period, Ranked, Report } from "@/lib/insights";

const metrics = {
  reads: { label: "文章阅读", icon: BookOpen, color: "gold", unit: "次" },
  visits: { label: "作品访问", icon: Boxes, color: "lilac", unit: "次" },
  readers: { label: "新增读者", icon: UserRoundPlus, color: "mint", unit: "人" },
  comments: { label: "读者评论", icon: MessageCircle, color: "blue", unit: "条" },
  likes: { label: "收到喜欢", icon: Heart, color: "rose", unit: "次" },
};
const filters = { all: "全部", article: "文章", note: "短记", project: "作品" };
const number = new Intl.NumberFormat("zh-CN");
const fmt = (n: number) => number.format(n);
const short = (date: string) => date.slice(5).replace("-", "/");
const sum = (days: Day[], metric: Exclude<keyof Day, "date">) =>
  days.reduce((n, d) => n + d[metric], 0);
function delta(n: number, prev: number) {
  if (n === prev) return "持平";
  if (!prev) return "+" + fmt(n);
  const percent = Math.abs((n - prev) / prev) * 100;
  return (n > prev ? "↑ " : "↓ ") + (percent < 0.1 ? "<0.1" : +percent.toFixed(1)) + "%";
}
function line(points: number[], max: number) {
  return points
    .map(
      (n, i) =>
        (i ? "L" : "M") +
        ((i * 600) / (points.length - 1)).toFixed(2) +
        " " +
        (160 - (n / max) * 156).toFixed(2),
    )
    .join(" ");
}
function Trend({ metric, now, previous }: { metric: Metric; now: Day[]; previous: Day[] }) {
  const [compare, show] = useState(true);
  const [cursor, move] = useState<number | null>(null);
  const last = now.length - 1;
  const index = Math.min(cursor ?? last, last);
  const active = now[index],
    prior = previous[index];
  const currentPoints = now.map((d) => d[metric]);
  const previousPoints = previous.map((d) => d[metric]);
  const peak = Math.max(...currentPoints, ...(compare ? previousPoints : []));
  const max = Math.max(3, Math.ceil(peak / 3) * 3);
  const { label, unit, color } = metrics[metric];
  const at = (index / last) * 100 + "%";
  const width = now.length === 7 ? 6 : 4;
  return (
    <section className="insight-panel insight-trend" data-color={color} aria-label={label + "趋势"}>
      <header>
        <h2>{label}趋势</h2>
        <label>
          <input type="checkbox" checked={compare} onChange={(e) => show(e.target.checked)} />
          对比上期
        </label>
      </header>
      <div className="insight-key" aria-live="polite">
        <span>
          <i />
          {active.date} <b>{fmt(active[metric])}</b> {unit}
        </span>
        {compare && (
          <span>
            <i />
            {prior.date} <b>{fmt(prior[metric])}</b> {unit}
          </span>
        )}
      </div>
      <div className="insight-plot">
        <div className="insight-axis" aria-hidden>
          {[max, (2 * max) / 3, max / 3, 0].map((n) => (
            <span key={n}>{fmt(n)}</span>
          ))}
        </div>
        <div className="insight-paper">
          <svg viewBox="0 0 600 160" preserveAspectRatio="none" aria-hidden>
            <defs>
              <linearGradient id="insight-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="currentColor" stopOpacity=".32" />
                <stop offset="100%" stopColor="currentColor" stopOpacity=".015" />
              </linearGradient>
            </defs>
            {[4, 56, 108, 160].map((y) => (
              <path className="insight-gridline" key={y} d={"M0 " + y + "H600"} />
            ))}
            {peak > 0 && (
              <>
                <path
                  d={line(currentPoints, max) + " L600 160 L0 160Z"}
                  fill="url(#insight-fill)"
                />
                {compare && <path className="prior" d={line(previousPoints, max)} />}
                <path className="actual" d={line(currentPoints, max)} />
              </>
            )}
          </svg>
          {peak === 0 ? (
            <div className="insight-quiet">所选时段暂无{label}记录</div>
          ) : (
            <>
              <div className="insight-hair" style={{ left: at }}>
                <i style={{ bottom: (97.5 * active[metric]) / max + "%" }} />
              </div>
              <input
                className="insight-scrub"
                type="range"
                min={0}
                max={last}
                value={index}
                aria-label={label + "日期"}
                aria-valuetext={active.date + "，" + active[metric] + unit}
                onChange={(e) => move(+e.target.value)}
                onPointerMove={(e) => {
                  if (e.pointerType !== "mouse") return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  move(
                    Math.max(
                      0,
                      Math.min(last, Math.round(((e.clientX - rect.left) * last) / rect.width)),
                    ),
                  );
                }}
              />
            </>
          )}
          <div className="insight-dates" aria-hidden>
            {Array.from({ length: width + 1 }, (_, i) => (
              <span key={i}>{short(now[Math.round((i * last) / width)].date)}</span>
            ))}
          </div>
        </div>
      </div>
      <div className="insight-summary">
        <span>
          本期 <b>{fmt(sum(now, metric))}</b> {unit}
        </span>
        {compare && (
          <span>
            上期 <b>{fmt(sum(previous, metric))}</b> {unit}
          </span>
        )}
        {Math.max(...currentPoints) > 0 && (
          <span>
            最高 {short(now[currentPoints.indexOf(Math.max(...currentPoints))].date)} ·{" "}
            {fmt(Math.max(...currentPoints))} {unit}
          </span>
        )}
      </div>
    </section>
  );
}

function Rankings({ items }: { items: Ranked[] }) {
  const [kind, select] = useState<keyof typeof filters>("all");
  const rows = items.filter((item) => kind === "all" || item.type === kind).slice(0, 10);
  return (
    <section className="insight-panel insight-ranks">
      <header>
        <h2>热门内容</h2>
        <div role="group" aria-label="按内容类型筛选" className="insight-filter">
          {(Object.keys(filters) as (keyof typeof filters)[]).map((k) => (
            <button key={k} aria-pressed={kind === k} onClick={() => select(k)}>
              {filters[k]}
            </button>
          ))}
        </div>
      </header>
      {rows.length ? (
        <table>
          <caption>按本期阅读或访问次数排序，仅列出当前发布的前 10 项。</caption>
          <thead>
            <tr>
              <th scope="col">标题</th>
              <th scope="col">{kind === "project" ? "访问" : kind === "all" ? "浏览" : "阅读"}</th>
              <th scope="col">评论</th>
              <th scope="col">喜欢</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((item, i) => (
              <tr key={item.url}>
                <th scope="row">
                  <a href={item.url} target="_blank" rel="noopener noreferrer">
                    <b>{String(i + 1).padStart(2, "0")}</b>
                    <small>{filters[item.type]}</small>
                    <span>{item.title}</span>
                    <ArrowUpRight size={14} />
                  </a>
                </th>
                <td>{fmt(item.views)}</td>
                <td>{fmt(item.comments)}</td>
                <td>{fmt(item.likes)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="insight-nothing">
          本期还没有{kind === "all" ? "内容" : filters[kind]}
          上榜。已发布内容有阅读、评论或喜欢后会显示在这里。
        </p>
      )}
    </section>
  );
}

export function Dashboard({ data, periods }: { data: Report; periods: readonly Period[] }) {
  const [metric, select] = useState<Metric>("reads");
  const [busy, start] = useTransition();
  const router = useRouter();
  const { days, audience, top } = data;
  const span = days.length / 2;
  const now = days.slice(span),
    previous = days.slice(0, span);
  return (
    <div className="desk insight" aria-busy={busy}>
      <div className="insight-head">
        <div>
          <h1 className="admin-title">数据分析</h1>
          <p>
            {now[0].date} 至 {now[span - 1].date} · 北京时间
          </p>
        </div>
        <div className="insight-controls">
          <div role="group" aria-label="统计时段" className="insight-filter">
            {periods.map((n) => (
              <button
                key={n}
                aria-pressed={span === n}
                disabled={busy}
                onClick={() =>
                  start(() => router.replace("/admin/insights?days=" + n, { scroll: false }))
                }
              >
                近 {n} 天
              </button>
            ))}
          </div>
          <button
            className="insight-refresh"
            type="button"
            aria-label="刷新数据"
            title="刷新数据"
            disabled={busy}
            onClick={() => start(() => router.refresh())}
          >
            <RotateCw size={16} />
          </button>
        </div>
      </div>
      <div className="insight-metrics" role="group" aria-label="选择趋势指标">
        {(Object.keys(metrics) as Metric[]).map((k) => {
          const { label, icon: Icon, color } = metrics[k];
          const count = sum(now, k),
            prev = sum(previous, k);
          return (
            <button
              key={k}
              className="insight-metric"
              aria-pressed={metric === k}
              data-color={color}
              aria-label={label}
              onClick={() => select(k)}
            >
              <span>
                <Icon size={16} />
                {label}
              </span>
              <strong data-wide={fmt(count).length > 6}>{fmt(count)}</strong>
              <small>
                较上期 <b data-dir={Math.sign(count - prev)}>{delta(count, prev)}</b>
              </small>
              <svg viewBox="0 0 600 160" preserveAspectRatio="none" aria-hidden>
                <path
                  d={line(
                    now.map((d) => d[k]),
                    Math.max(1, ...now.map((d) => d[k])),
                  )}
                />
              </svg>
            </button>
          );
        })}
      </div>
      <div className="insight-pair">
        <Trend key={span} now={now} previous={previous} metric={metric} />
        <section className="insight-panel insight-people">
          <header>
            <h2>读者与互动</h2>
            <Pixel kind={7} />
          </header>
          <dl>
            {(
              [
                ["读者账号", audience.total],
                ["周报订阅", audience.subscribed],
                ["书架收藏", audience.saved],
                ["本期读者回复", sum(now, "replies")],
                ["本期文章跳转作品", sum(now, "jumps")],
              ] as const
            ).map(([label, count]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{fmt(count)}</dd>
              </div>
            ))}
          </dl>
          <Link href="/admin/feedback?comments=review" prefetch={false}>
            待处理评论 <b>{fmt(audience.queue)}</b>
            <ArrowRight size={15} />
          </Link>
        </section>
      </div>
      <Rankings items={top} />
      <details className="insight-help">
        <summary>统计口径与时间范围</summary>
        <p>
          本期包含今天，上期为此前等长时段。阅读含文章和短记，作品访问单独统计。详情打开 4
          秒后页面可见记一次，重复打开会重复计数。点击文章中的关联作品只计为跳转。
        </p>
        <p>
          评论按提交日期统计当前已审核公开的读者留言和回复，排除站长及隐藏会话。喜欢包含「有帮助」等点击。趋势保留已撤回内容产生的历史事件，榜单只显示仍发布的内容。中英文合并统计。
        </p>
        <p>
          账号、订阅、书架收藏和待处理评论均为当前总量。新增读者从启用注册日期记录后按首次验证统计。
          {audience.legacy > 0 &&
            "有 " + fmt(audience.legacy) + " 个历史账号缺少注册日期，只计入总量。"}{" "}
          上期为零时显示增加的数量。
        </p>
      </details>
    </div>
  );
}
