"use client";
import Link from "next/link";
import { useState, useRef, useEffect } from "react";
import { Bookmark } from "lucide-react";
import { useLanguage } from "@/components/layout/language-provider";

type Item = {
  type: "blog" | "projects";
  slug: string;
  title: string;
  keywords: string;
};
const key = "actify:bookmarks:v1";
function read() {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) || "[]");
    return new Set<string>(
      Array.isArray(value) ? value.filter((x) => typeof x === "string") : [],
    );
  } catch {
    return new Set<string>();
  }
}
export function ReaderActions({ slug }: { slug: string }) {
  const { locale } = useLanguage(),
    cn = locale === "zh";
  const [saved, setSaved] = useState(false),
    [error, setError] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    function sync() {
      setSaved(read().has(slug));
    }
    function scroll() {
      if (ref.current)
        ref.current.style.width =
          Math.min(
            100,
            (window.scrollY * 100) /
              Math.max(document.documentElement.scrollHeight - innerHeight, 1),
          ) + "%";
    }
    const id = requestAnimationFrame(() => {
      sync();
      scroll();
    });
    addEventListener("scroll", scroll, { passive: true });
    addEventListener("resize", scroll);
    addEventListener("storage", sync);
    return () => {
      cancelAnimationFrame(id);
      removeEventListener("scroll", scroll);
      removeEventListener("resize", scroll);
      removeEventListener("storage", sync);
    };
  }, [slug]);
  function toggle() {
    const list = read();
    if (list.has(slug)) list.delete(slug);
    else list.add(slug);
    try {
      localStorage.setItem(key, JSON.stringify([...list]));
      setSaved(list.has(slug));
      setError(false);
    } catch {
      setError(true);
    }
  }
  return (
    <>
      <div className="lake-progress" ref={ref} />
      <button
        className="lake-button ml-auto mb-6"
        aria-pressed={saved}
        onClick={toggle}
      >
        <Bookmark className="ico" fill={saved ? "currentColor" : "none"} />
        {error
          ? cn
            ? "浏览器存储不可用"
            : "Storage unavailable"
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
export function Discover({
  saved,
  close,
}: {
  saved: boolean;
  close: () => void;
}) {
  const { locale, t } = useLanguage(),
    cn = locale === "zh";
  const [q, setQ] = useState(""),
    [items, setItems] = useState<Item[] | null>(null),
    [failed, setFailed] = useState(false);
  const input = useRef<HTMLInputElement>(null),
    list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    input.current?.focus();
    const controller = new AbortController();
    fetch("/api/discover", { signal: controller.signal, cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error();
        const all: Item[] = await res.json(),
          bookmarks = read();
        setItems(
          saved
            ? all.filter((i) => i.type === "blog" && bookmarks.has(i.slug))
            : all,
        );
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [saved]);
  const needle = q.trim().toLowerCase();
  const matches = items?.filter((i) =>
    (i.title + " " + i.keywords).toLowerCase().includes(needle),
  );
  return (
    <>
      {!saved && (
        <input
          ref={input}
          type="search"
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
              key={i.type + i.slug}
              href={`/${i.type}/${i.slug}`}
              className="hit"
              onClick={close}
            >
              <small>{t[i.type]}</small>
              {i.title}
            </Link>
          ))
        ) : (
          <p className="mt-4">
            {saved
              ? cn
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
