"use client";
/* eslint-disable @next/next/no-img-element */
import { Pixel } from "@/components/lake/frame";
import { swapLibrary, usePaneMotion } from "@/components/layout/motion";
import { LayoutGrid, List } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import {
  Plus,
  ArrowUpRight,
  Search,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { LibraryPage } from "@/lib/admin-library";
import type { Kind, ContentRecord, ContentSummary } from "@/lib/cms-types";
import { adminApi, jsonBody, message } from "./api";

export function Pagination({
  page,
  total,
  pageSize = 20,
  onChange,
}: {
  page: number;
  total: number;
  pageSize?: number;
  onChange: (page: number) => void;
}) {
  return (
    <div className="mt-6 flex items-center justify-between text-xs text-muted-foreground">
      <span>
        共 {total} 条 · 第 {page} / {Math.max(1, Math.ceil(total / pageSize))}{" "}
        页
      </span>
      <div className="flex gap-2">
        <Button
          variant="outline"
          size="sm"
          aria-label="上一页"
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
        >
          <ChevronLeft className="size-4" />
        </Button>
        <Button
          variant="outline"
          size="sm"
          aria-label="下一页"
          disabled={page * pageSize >= total}
          onClick={() => onChange(page + 1)}
        >
          <ChevronRight className="size-4" />
        </Button>
      </div>
    </div>
  );
}
// History navigation can restore a previously rendered RSC snapshot.
const displayed = new WeakSet<LibraryPage>();
const date = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

export function ContentList({
  kind,
  notes = false,
  initial,
}: {
  kind: Kind;
  notes?: boolean;
  initial: LibraryPage;
}) {
  const router = useRouter();
  const [cards, layout] = useState(kind === "projects");
  const [result, setResult] = useState(initial);
  const [q, setQ] = useState("");
  const collection = usePaneMotion<HTMLDivElement>(result);
  const [status, setStatus] = useState("all");
  const [category, setCategory] = useState("");
  const [locale, setLocale] = useState("");
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const request = useRef<AbortController | null>(null);
  const cancelLoad = useCallback(() => {
    request.current?.abort();
  }, []);
  const previousSearch = useRef(q);
  const query = new URLSearchParams({
    view: "cards",
    ...(kind === "posts" ? { type: notes ? "note" : "article" } : {}),
    q,
    status,
    category,
    locale,
    page: String(page),
  }).toString();
  const load = useCallback(async () => {
    cancelLoad();
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    try {
      const value = await adminApi<LibraryPage>(`${kind}?${query}`, {
        signal: controller.signal,
      });
      if (!controller.signal.aborted) {
        setResult(value);
        setError("");
      }
    } catch (error) {
      if (!controller.signal.aborted) setError(message(error));
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [kind, query, cancelLoad]);
  useEffect(() => {
    if (!displayed.has(initial)) {
      displayed.add(initial);
      return cancelLoad;
    }
    const typing = !!q && previousSearch.current !== q;
    previousSearch.current = q;
    const timer = setTimeout(() => void load(), typing ? 180 : 0);
    return () => {
      cancelLoad();
      clearTimeout(timer);
    };
  }, [load, cancelLoad, q, initial]);
  async function create() {
    setBusy(true);
    try {
      const entry = await adminApi<ContentRecord>(
        notes ? "posts?type=note" : kind,
        { method: "POST" },
      );
      router.push(`/admin/${notes ? "notes" : kind}/${entry.id}`);
    } catch (error) {
      setError(message(error));
      setBusy(false);
    }
  }
  const change = useCallback(
    async (entry: ContentSummary, action: "trash" | "restore") => {
      if (
        action === "trash" &&
        !confirm("移入回收站后将从网站撤下，之后可以恢复为草稿。确定继续吗？")
      )
        return;
      setBusy(true);
      try {
        await adminApi(
          `${kind}/${entry.id}`,
          jsonBody({ version: entry.version, action }),
        );
        await load();
      } catch (error) {
        setError(message(error));
      } finally {
        setBusy(false);
      }
    },
    [kind, load],
  );
  const title = notes ? "短记" : kind === "posts" ? "文章" : "作品";
  return (
    <div className="admin-page">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="admin-title">{title}</h1>
          <p className="admin-muted mt-2">
            {notes
              ? "写几句话记录近况。发布后显示在前台「短记」。"
              : kind === "posts"
                ? "写教程、长文或复盘。发布后显示在前台「文章」。"
                : "介绍做过的项目、工具或产品。发布后显示在前台「作品」。"}
            {kind === "posts" && (
              <Link
                className="ml-2 underline underline-offset-4"
                href={notes ? "/admin/posts" : "/admin/notes"}
              >
                {notes ? "管理文章 →" : "想发短记？去短记 →"}
              </Link>
            )}
          </p>
          {kind === "posts" && !notes && (
            <Link
              href="/admin/categories"
              className="text-xs text-[var(--ink)] underline underline-offset-4"
            >
              管理文章分类
            </Link>
          )}
        </div>
        <Button onClick={create} disabled={busy} className="shrink-0 gap-1.5">
          <Plus className="size-4" />
          {notes ? "写短记" : kind === "posts" ? "写文章" : "添加作品"}
        </Button>
      </div>
      <fieldset
        disabled={busy}
        className="mt-9 flex flex-wrap items-center gap-3 border-y py-4"
      >
        <legend className="sr-only">筛选内容</legend>
        <div className="relative min-w-[180px] flex-1">
          <Search className="absolute left-3 top-3 size-4 text-muted-foreground" />
          <input
            aria-label={`搜索${title}`}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder={
              notes ? "搜索短记标题或正文…" : "搜索" + title + "标题…"
            }
            className="admin-input pl-9"
          />
        </div>
        <select
          aria-label="发布状态"
          className="admin-input w-auto"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
        >
          <option value="all">全部状态</option>
          <option value="draft">草稿</option>
          <option value="published">已发布</option>
          <option value="trash">回收站</option>
        </select>
        {kind === "posts" && (
          <>
            <select
              aria-label="分类"
              className="admin-input w-auto max-w-[180px]"
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
              }}
            >
              <option value="">全部分类</option>
              {result.categories.map((name) => (
                <option key={name} value={name}>
                  {result.categoryParents && Object.hasOwn(result.categoryParents, name) ? result.categoryParents[name] + " / " : ""}{name}
                </option>
              ))}
            </select>
            <select
              aria-label="语言"
              className="admin-input w-auto"
              value={locale}
              onChange={(e) => {
                setLocale(e.target.value);
                setPage(1);
              }}
            >
              <option value="">全部语言</option>
              <option value="zh">中文</option>
              <option value="en">English</option>
            </select>
          </>
        )}
        <div className="list-switch">
          <button
            title="列表视图"
            aria-label="列表视图"
            aria-pressed={!cards}
            onClick={() =>
              cards && swapLibrary(collection.current, () => layout(false))
            }
          >
            <List size={17} />
          </button>
          <button
            title="卡片视图"
            aria-label="卡片视图"
            aria-pressed={cards}
            onClick={() =>
              !cards && swapLibrary(collection.current, () => layout(true))
            }
          >
            <LayoutGrid size={17} />
          </button>
        </div>
      </fieldset>
      {error && (
        <p role="alert" className="mt-5 text-sm text-destructive">
          {error}{" "}
          <button className="underline" onClick={load}>
            重试
          </button>{" "}
          <a
            className="underline"
            href="/admin/login"
            target="_blank"
            rel="noreferrer"
          >
            重新登录
          </a>
        </p>
      )}
      <div
        ref={collection}
        aria-busy={loading}
        className={cards ? "library-cards" : "library-list"}
      >
        <LibraryRows
          notes={notes}
          items={result.items}
          busy={busy}
          change={change}
        />
      </div>
      {!result.items.length && !error && (
        <div className="py-20 text-center">
          <Pixel kind={kind === "posts" ? 7 : 0} />
          <p className="text-sm">
            {loading
              ? "正在读取…"
              : status === "trash"
                ? "回收站是空的。"
                : notes && !q && status === "all" && !locale && !category
                  ? "还没有短记。"
                  : "没有找到内容。"}
          </p>
          <p className="mt-2 text-xs text-muted-foreground">
            {!loading &&
              (notes && !q && status === "all" && !locale && !category
                ? "点「写短记」，输入正文即可发布。首页的近况卡片在「首页定制」中编辑。"
                : "试试其他筛选条件，或新建" + title + "。")}
          </p>
        </div>
      )}
      <Pagination page={page} total={result.total} onChange={setPage} />
    </div>
  );
}

const LibraryRows = memo(function LibraryRows({
  items,
  notes,
  busy,
  change,
}: {
  items: ContentSummary[];
  notes: boolean;
  busy: boolean;
  change: (entry: ContentSummary, action: "trash" | "restore") => void;
}) {
  return items.map((entry, index) => {
    const { kind, name, image: art } = entry;
    const href =
      "/admin/" +
      (notes ? "notes" : kind) +
      "/" +
      entry.id +
      (entry.kind === "posts" && entry.locale === "en" ? "?locale=en" : "");
    const updated = Date.parse(entry.updatedAt);
    return (
      <div
        key={entry.id}
        className="group flex flex-col items-start gap-4 py-6 sm:flex-row sm:flex-wrap sm:items-center"
      >
        <Link href={href} aria-label={"打开" + name} className="shelf-art">
          {art ? (
            <img src={art} alt="" loading="lazy" decoding="async" />
          ) : (
            <Pixel kind={[1, 6, 0, 7][index % 4]} />
          )}
        </Link>
        <div className="min-w-0 w-full flex-1 sm:w-auto sm:basis-[220px]">
          <Link
            href={href}
            className="text-base font-medium tracking-tight break-words hover:underline underline-offset-4"
          >
            {name}
          </Link>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            {entry.kind === "posts" ? (
              (["zh", "en"] as const).map((lang) => (
                <span key={lang}>
                  {lang === "zh" ? "中文" : "EN"} · {entry[lang]}
                </span>
              ))
            ) : (
              <>
                <span>{entry.published ? "已公开" : "草稿"}</span>
                {entry.featured && <span>首页精选</span>}
              </>
            )}
            <time dateTime={entry.updatedAt}>
              {Number.isFinite(updated) ? date.format(updated) : "日期未知"}
            </time>
          </div>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <Link href={href} className="hover:underline">
            编辑
          </Link>
          {entry.published && (
            <a
              href={
                kind === "posts"
                  ? `${entry.locale === "zh" ? "/zh" : ""}/blog/${entry.slug}`
                  : `/projects/${entry.slug}`
              }
              target="_blank"
              rel="noreferrer"
              aria-label={`查看${name}`}
            >
              <ArrowUpRight className="size-4" />
            </a>
          )}
          <button
            disabled={busy}
            className="text-muted-foreground hover:text-foreground disabled:opacity-50"
            onClick={() => change(entry, entry.deletedAt ? "restore" : "trash")}
          >
            {entry.deletedAt ? "恢复为草稿" : "移入回收站"}
          </button>
        </div>
      </div>
    );
  });
});
