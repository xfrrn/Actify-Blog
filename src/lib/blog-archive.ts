type ArchiveEntry = {
  date: string;
  slug: string;
  category?: string;
  parentCategory?: string;
  draft?: boolean;
};

export const archivePageSize = 12;
export type ArchiveParams = {
  category?: string | string[];
  tag?: string | string[];
  q?: string | string[];
  year?: string | string[];
  page?: string | string[];
};
const first = (value: string | string[] | undefined) =>
  ((Array.isArray(value) ? value[0] : value) ?? "").trim();
export function archiveQuery(params: ArchiveParams) {
  const year = first(params.year);
  const page = first(params.page);
  return {
    category: first(params.category).slice(0, 100),
    tag: first(params.tag).slice(0, 50),
    q: first(params.q).slice(0, 80),
    year: /^\d{4}$/.test(year) ? year : "",
    page: /^[1-9]\d{0,6}$/.test(page) ? Number(page) : 1,
  };
}

export function archiveSlice<T>(entries: T[], page: number) {
  const start = (page - 1) * archivePageSize;
  return {
    pages: Math.max(1, Math.ceil(entries.length / archivePageSize)),
    visible: entries.slice(start, start + archivePageSize),
  };
}

export function filterArchivePosts<T extends ArchiveEntry>(posts: T[], category = "") {
  return posts.filter((post) => !post.draft && (!category || post.category === category || post.parentCategory === category))
    .sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));
}

export function getArchiveCategories(posts: ArchiveEntry[]) {
  const counts = new Map<string, number>();
  for (const post of posts) {
    if (post.draft) continue;
    for (const name of [post.category, post.parentCategory]) {
      if (name) counts.set(name, (counts.get(name) ?? 0) + 1);
    }
  }
  return Array.from(counts, ([name, count]) => ({ name, count }))
    .sort((a, b) => a.name.localeCompare(b.name, "zh-CN"));
}

export function groupArchivePosts<T extends { date: string }>(posts: T[], locale: "en" | "zh" = "en") {
  const groups = new Map<string, T[]>();
  for (const post of posts) {
    const month = post.date.slice(0, 7);
    const entries = groups.get(month) ?? [];
    entries.push(post);
    groups.set(month, entries);
  }
  return Array.from(groups, ([month, posts]) => ({
    id: `month-${month}`,
    label: new Date(`${month}-01T00:00:00Z`).toLocaleDateString(locale === "zh" ? "zh-CN" : "en-US", { year: "numeric", month: "long", timeZone: "UTC" }),
    posts,
  }));
}
