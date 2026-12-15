import Link from "next/link";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import type { Locale } from "@/lib/i18n";

export function ArchiveSearch({
  path,
  locale,
  years,
  query,
  year,
  category,
  tag,
}: {
  path: string;
  locale: Locale;
  years: string[];
  query: string;
  year: string;
  category: string;
  tag: string;
}) {
  const cn = locale === "zh";
  const title = cn ? "搜索标题、摘要或标签" : "Search titles, summaries or tags";
  return (
    <form
      key={JSON.stringify([path, query, year, category, tag])}
      role="search"
      aria-label={cn ? "筛选文章" : "Filter posts"}
      action={path}
      method="get"
      className="flex items-stretch gap-2 mb-5 text-sm"
    >
      {category && <input type="hidden" name="category" value={category} />}
      {tag && <input type="hidden" name="tag" value={tag} />}
      <input
        className="min-w-0 flex-1 rounded-lg border px-3 py-2 bg-background text-base sm:text-sm focus-visible:outline-[var(--peach)]"
        type="search"
        name="q"
        defaultValue={query}
        maxLength={80}
        placeholder={title}
        aria-label={title}
      />
      <select
        name="year"
        className="max-w-[32%] rounded-lg border bg-background px-1 sm:px-3"
        aria-label={cn ? "发布年份" : "Year published"}
        defaultValue={year}
      >
        <option value="">{cn ? "全部年份" : "All years"}</option>
        {years.map((y) => (
          <option key={y} value={y}>
            {y}
          </option>
        ))}
      </select>
      <button
        type="submit"
        className="grid size-11 shrink-0 place-items-center rounded-lg border text-[var(--peach)] hover:border-current"
        aria-label={cn ? "搜索文章" : "Search posts"}
      >
        <Search size={18} />
      </button>
    </form>
  );
}

export function ArchivePager({
  locale,
  path,
  page,
  pages,
  filters = {},
}: {
  locale: Locale;
  path: string;
  page: number;
  pages: number;
  filters?: Record<string, string>;
}) {
  if (pages < 2) return null;
  const cn = locale === "zh";
  const href = (n: number) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value);
    if (n > 1) params.set("page", String(n));
    return path + (params.size ? "?" + params : "");
  };
  const styling = "inline-flex items-center gap-1 py-3 hover:text-[var(--peach)]";
  return (
    <nav
      aria-label={cn ? "列表翻页" : "Pagination"}
      className="mt-10 grid grid-cols-[1fr_auto_1fr] items-center gap-3 border-t py-4 text-sm"
    >
      <div>
        {page > 1 && (
          <Link prefetch={false} className={styling} href={href(page - 1)} rel="prev">
            <ChevronLeft size={16} />
            {cn ? "上一页" : "Previous"}
          </Link>
        )}
      </div>
      <span className="text-muted-foreground tabular-nums">
        {page} / {pages}
      </span>
      <div className="text-right">
        {page < pages && (
          <Link prefetch={false} className={styling} href={href(page + 1)} rel="next">
            {cn ? "下一页" : "Next"}
            <ChevronRight size={16} />
          </Link>
        )}
      </div>
    </nav>
  );
}
