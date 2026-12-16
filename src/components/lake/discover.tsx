"use client";
import { readerAction, useReader } from "./reader-session";
import Link from "next/link";
import { useState, useRef, useEffect } from "react";
import { Bookmark } from "lucide-react";
import { clearPositions, recentPositions } from "@/components/blog/reading-history";
import { useLanguage } from "@/components/layout/language-provider";

type Item = {
  type: "blog" | "projects";
  slug: string;
  title: string;
  keywords?: string;
  language?: string;
  titles?: Record<string, string | null>;
  snippet?: string;
  category?: string;
  date?: string;
};
const key = "actify:bookmarks:v1";
function read() {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) || "[]");
    return new Set<string>(Array.isArray(value) ? value.filter((x) => typeof x === "string") : []);
  } catch {
    return new Set<string>();
  }
}
export function ReaderActions({ slug }: { slug: string }) {
  const { locale } = useLanguage(),
    cn = locale === "zh";
  const { current, pending, failed, sync: retry } = useReader();
  const [saved, setSaved] = useState(false),
    [error, setError] = useState(false);
  const [busy, lock] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const profile = current?.profile;
    const sync = () => setSaved(profile ? profile.saved.includes(slug) : read().has(slug));
    const id = requestAnimationFrame(sync);
    addEventListener("storage", sync);
    return () => {
      cancelAnimationFrame(id);
      removeEventListener("storage", sync);
    };
  }, [slug, current]);
  useEffect(() => {
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const native = CSS.supports("animation-timeline: scroll(root block)");
    let frame = 0;
    function scroll() {
      if (frame || (native && !reduced.matches)) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const max = document.documentElement.scrollHeight - innerHeight;
        const progress = max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0;
        if (ref.current) ref.current.style.transform = "scaleX(" + progress + ")";
      });
    }
    function configure() {
      removeEventListener("scroll", scroll);
      removeEventListener("resize", scroll);
      cancelAnimationFrame(frame);
      frame = 0;
      if (native && !reduced.matches) ref.current?.style.removeProperty("transform");
      else {
        addEventListener("scroll", scroll, { passive: true });
        addEventListener("resize", scroll);
        scroll();
      }
    }
    reduced.addEventListener("change", configure);
    configure();
    return () => {
      cancelAnimationFrame(frame);
      reduced.removeEventListener("change", configure);
      removeEventListener("scroll", scroll);
      removeEventListener("resize", scroll);
    };
  }, [slug]);
  async function toggle() {
    lock(true);
    try {
      if (current?.profile) {
        await readerAction({ action: "bookmark", slug, enabled: !saved });
        setSaved(!saved);
        setError(false);
        return;
      }
      const list = read();
      if (list.has(slug)) list.delete(slug);
      else list.add(slug);
      localStorage.setItem(key, JSON.stringify([...list]));
      setSaved(list.has(slug));
      setError(false);
    } catch {
      setError(true);
    } finally {
      lock(false);
    }
  }
  return (
    <>
      <div className="lake-progress" ref={ref} />
      <button
        className="lake-button ml-auto mb-6"
        aria-pressed={saved}
        disabled={busy || pending}
        onClick={failed ? retry : toggle}
      >
        <Bookmark className="ico" fill={saved ? "currentColor" : "none"} />
        {failed
          ? cn
            ? "重试加载收藏"
            : "Retry bookmarks"
          : error
            ? cn
              ? "收藏暂不可用"
              : "Bookmarks unavailable"
            : saved
              ? cn
                ? "已收藏"
                : "Saved"
              : cn
                ? "收藏"
                : "Save"}
      </button>
    </>
  );
}
export function Discover({ saved, close }: { saved: boolean; close: () => void }) {
  const { locale, t } = useLanguage(),
    cn = locale === "zh";
  const { current, pending, failed: accountFailed, sync } = useReader();
  const profile = saved ? current?.profile : null;
  const [kind, filter] = useState(""),
    [date, after] = useState(""),
    [topic, tag] = useState("");
  const [q, setQ] = useState(""),
    [items, setItems] = useState<Item[] | null>(null),
    [failed, setFailed] = useState(false);
  const [recent, setRecent] = useState<Item[]>([]);
  const [history, setHistory] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const input = useRef<HTMLInputElement>(null),
    list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // The native modal already focused the field on open. An in-place panel
    // switch keeps the same open dialog and needs an explicit focus change.
    if (input.current && document.activeElement !== input.current) input.current.focus();
  }, []);
  const needle = q.trim().toLowerCase();
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(
      () =>
        fetch(saved ? "/api/discover?shelf=1" : "/api/discover?q=" + encodeURIComponent(needle), {
          signal: controller.signal,
          cache: "no-store",
        })
          .then(async (res) => {
            if (!res.ok) throw new Error();
            const all: Item[] = await res.json();
            const bookmarks = saved && (profile ? new Set(profile.saved) : read());
            if (controller.signal.aborted) return;
            if (saved) {
              const posts = new Map(all.filter((i) => i.type === "blog").map((i) => [i.slug, i]));
              setRecent(
                recentPositions().flatMap((key) => {
                  const [, slug, language] = key.split(":");
                  const item = posts.get(slug);
                  const title = item?.titles?.[language];
                  return item && title ? [{ ...item, language, title }] : [];
                }),
              );
            }
            setFailed(false);
            setItems(
              bookmarks ? all.filter((i) => i.type === "blog" && bookmarks.has(i.slug)) : all,
            );
          })
          .catch(() => {
            if (!controller.signal.aborted) setFailed(true);
          }),
      needle ? 80 : 100,
    );
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [saved, needle, profile]);
  if (saved && accountFailed)
    return (
      <button type="button" onClick={sync}>
        {cn ? "书架暂不可用，点击重试" : "Bookmarks unavailable. Retry"}
      </button>
    );
  if (saved && pending) return <p role="status">{cn ? "正在读取书架…" : "Loading bookmarks…"}</p>;
  const viewingHistory = saved && history && recent.length > 0;
  const matches = viewingHistory
    ? recent
    : items?.filter(
        (i) =>
          (!kind || i.type === kind) &&
          (!date || (i.date || "") >= date) &&
          (!topic || i.category === topic) &&
          (!needle ||
            (i.title + " " + (i.keywords || "") + " " + (i.snippet || ""))
              .toLowerCase()
              .includes(needle)),
      );
  return (
    <>
      {saved && (
        <Link href={cn ? "/zh/reader" : "/reader"} className="lake-more" onClick={close}>
          {cn ? "读者账户与订阅" : "Account and subscriptions"} ↗
        </Link>
      )}
      {saved && recent.length > 0 && (
        <div className="my-4 text-sm">
          <div role="group" aria-label={cn ? "书架内容" : "Bookshelf"} className="flex gap-5">
            {[false, true].map((view) => (
              <button
                key={String(view)}
                type="button"
                aria-pressed={view === history}
                className="border-b-2 border-transparent py-2 aria-pressed:border-current aria-pressed:text-[var(--peach)]"
                onClick={() => {
                  setHistory(view);
                  setConfirmClear(false);
                }}
              >
                {view ? (cn ? "最近阅读" : "Recently read") : cn ? "我的收藏" : "Bookmarks"}
              </button>
            ))}
          </div>
          {viewingHistory && (
            <div className="mt-3 flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
              <span>
                {cn ? "继续上次阅读 · 进度仅存于本机" : "Resume reading · This browser only"}
              </span>
              <button
                type="button"
                className="underline underline-offset-4"
                onClick={() => {
                  if (!confirmClear) return setConfirmClear(true);
                  clearPositions();
                  setHistory(false);
                  setRecent([]);
                  setConfirmClear(false);
                }}
              >
                {confirmClear
                  ? cn
                    ? "确认清空进度"
                    : "Confirm clearing"
                  : cn
                    ? "清空记录"
                    : "Clear history"}
              </button>
            </div>
          )}
        </div>
      )}
      {!saved && (
        <input
          ref={input}
          type="search"
          maxLength={100}
          aria-label={cn ? "搜索" : "Search"}
          placeholder={cn ? "搜索文章和作品…" : "Search posts and projects…"}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              list.current?.querySelector("a")?.click();
            }
          }}
        />
      )}
      {!saved && (
        <div className="flex flex-wrap gap-2 my-2">
          <select aria-label="Type" value={kind} onChange={(e) => filter(e.target.value)}>
            <option value="">{cn ? "全部" : "All"}</option>
            <option value="blog">{t.blog}</option>
            <option value="projects">{t.projects}</option>
          </select>
          <select aria-label="Topic" value={topic} onChange={(e) => tag(e.target.value)}>
            <option value="">{cn ? "主题" : "Topic"}</option>
            {Array.from(new Set(items?.map((v) => v.category)))
              .filter(Boolean)
              .map((c) => (
                <option key={c}>{c}</option>
              ))}
          </select>
          <input
            type="date"
            aria-label="Since"
            value={date}
            onChange={(e) => after(e.target.value)}
          />
        </div>
      )}
      <div ref={list} className="max-h-[54dvh] overflow-auto">
        {failed ? (
          cn ? (
            "加载失败，请重试。"
          ) : (
            "Could not load. Please retry."
          )
        ) : !matches ? (
          "…"
        ) : matches.length ? (
          matches.map((i) => (
            <Link
              key={i.type + i.slug + i.language}
              prefetch={false}
              href={`${i.language === "zh" ? "/zh" : ""}/${i.type}/${i.slug}${viewingHistory ? "#resume" : ""}`}
              className="hit"
              onClick={(event) => {
                if (
                  viewingHistory &&
                  event.currentTarget.pathname === location.pathname &&
                  !event.metaKey &&
                  !event.ctrlKey &&
                  !event.shiftKey
                ) {
                  event.preventDefault();
                  try {
                    const y = Number(localStorage.getItem("reading:" + i.slug + ":" + i.language));
                    if (y > 150) requestAnimationFrame(() => scrollTo(0, y));
                  } catch {}
                }
                close();
              }}
            >
              <small>{viewingHistory ? i.language?.toUpperCase() : t[i.type]}</small>
              <span>
                {i.title}
                {i.snippet && (
                  <small className="block break-all">
                    {i.snippet
                      .split(
                        new RegExp("(" + needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")", "ig"),
                      )
                      .map((part, j) => (j % 2 ? <mark key={j}>{part}</mark> : part))}
                  </small>
                )}
              </span>
            </Link>
          ))
        ) : (
          <p className="mt-4">
            {saved
              ? profile
                ? cn
                  ? "在阅读页点击收藏，文章会同步到你的书架。"
                  : "Save articles while reading to sync them to your account."
                : cn
                  ? "在阅读页点击收藏，将文章保存在此浏览器。"
                  : "Save articles while reading to find them here in this browser."
              : cn
                ? "没有匹配的内容"
                : "No matches"}
          </p>
        )}
      </div>
    </>
  );
}
