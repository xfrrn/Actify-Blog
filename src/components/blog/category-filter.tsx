import Link from "next/link";
import { categoryPath, type Category } from "@/lib/categories";
import { messages, type Locale } from "@/lib/i18n";

export function CategoryFilter({
  catalog,
  locale,
  categories,
  selected,
  total,
  tag,
  q,
  year,
}: {
  catalog: Category[];
  locale: Locale;
  categories: { name: string; count: number }[];
  selected: string;
  total: number;
  tag: string;
  q: string;
  year: string;
}) {
  const t = messages[locale];
  const counts = new Map(categories.map((c) => [c.name, c.count]));
  const active = catalog.find((c) => c[locale] === selected);
  const root = active?.parent || active?.slug;
  const children = root ? catalog.filter((c) => c.parent === root) : [];
  const options = [
    { name: "", icon: "", slug: "", count: total },
    ...catalog
      .filter((c) => !c.parent)
      .map((c) => ({
        name: c[locale],
        icon: c.icon,
        slug: c.slug,
        count: counts.get(c[locale]) || 0,
      })),
    ...categories
      .filter((x) => !catalog.some((c) => c[locale] === x.name))
      .map((x) => ({ ...x, slug: "", icon: "" })),
  ];
  function link({ name, icon, slug, count }: (typeof options)[number]) {
    const params = new URLSearchParams();
    if (!slug && name) params.set("category", name);
    if (tag) params.set("tag", tag);
    if (q) params.set("q", q);
    if (year) params.set("year", year);
    return (
      <Link
        key={name}
        prefetch={false}
        href={categoryPath(slug, locale) + (params.size ? "?" + params : "")}
        aria-current={selected === name ? "page" : undefined}
        data-branch={active?.parent === slug || undefined}
      >
        {icon && <span aria-hidden>{icon}</span>}
        {name || t.allPosts}
        <small>{count}</small>
      </Link>
    );
  }
  return (
    <nav aria-label={t.categories} className="archive-categories">
      {options.map(link)}
      {children.length > 0 && (
        <div
          className="archive-children"
          role="group"
          aria-label={locale === "zh" ? "二级分类" : "Subcategories"}
        >
          <span>{locale === "zh" ? "细分" : "Explore"}</span>
          {children.map((c) =>
            link({
              name: c[locale],
              icon: c.icon,
              slug: c.slug,
              count: counts.get(c[locale]) ?? 0,
            }),
          )}
        </div>
      )}
    </nav>
  );
}
