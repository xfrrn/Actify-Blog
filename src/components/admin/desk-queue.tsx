"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";

const batch = 12;
const date = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

export function DeskQueue({
  rows,
}: {
  rows: {
    id: string;
    kind: string;
    title: string;
    time: string;
    locale?: string;
    error?: string;
  }[];
}) {
  const [limit, setLimit] = useState(batch);
  const more = useRef<HTMLButtonElement>(null);
  const hasMore = rows.length > limit;
  useEffect(() => {
    const button = more.current;
    if (!button || !window.IntersectionObserver) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setLimit((n) => n + batch);
      },
      { root: button.closest(".sheet"), rootMargin: "120px" },
    );
    observer.observe(button);
    return () => observer.disconnect();
  }, [hasMore]);

  return (
    <>
      {rows.slice(0, limit).map(({ id, kind, title, time, locale, error }) => {
        const stamp = Date.parse(time);
        const label = Number.isFinite(stamp) ? date.format(stamp) : "日期未知";
        return (
          <Link
            className="entry"
            href={`/admin/${kind}/${id}`}
            key={id + (locale || "")}
          >
            <span className="truncate block">{title}</span>
            <small>{error || (locale ? locale + " · " + label : label)}</small>
            <ChevronRight size={14} />
          </Link>
        );
      })}
      {hasMore && (
        <button
          className="admin-muted"
          ref={more}
          onClick={() => setLimit((n) => n + batch)}
        >
          显示更多（{limit} / {rows.length}）
        </button>
      )}
    </>
  );
}
