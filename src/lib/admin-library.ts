import { noteSql } from "./admin-notes";
import { postCategory, orderedCategories } from "./categories";
import { database } from "./cms-db";
import { siteConfig } from "./site-config";
import type { ContentSummary, ContentRecord, Kind } from "./cms-types";

export type LibraryPage = {
  items: ContentSummary[];
  total: number;
  categories: string[];
  categoryParents?: Record<string, string>;
};

// Keep the legacy category aliases and hidden categories visible to editors.
// A label in the recycle bin can still match a filter, but cannot add an option.
async function categoryOptions(filter: string) {
  const db = await database();
  const [{ settings }, { rows }] = await Promise.all([
    siteConfig(),
    db.query<{ value: string; active: boolean }>(`
      SELECT DISTINCT unnest(ARRAY[data#>>'{zh,category}',data#>>'{en,category}']) AS value,
             deleted_at IS NULL AS active
      FROM content WHERE kind='posts'`),
  ]);
  const names = new Set<string>();
  const matches = new Set<string>();
  for (const { value, active } of rows) {
    if (!value) continue;
    const {category, parentCategory} = postCategory(value, settings.categories, "zh", true);
    if (active && category) names.add(category);
    if (active && parentCategory) names.add(parentCategory);
    if (filter && (category === filter || parentCategory === filter)) matches.add(value);
  }
  const catalog = orderedCategories(settings.categories);
  const categories: string[] = [];
  const parents = new Map<string, string>();
  for (const c of catalog) {
    if (!names.delete(c.zh)) continue;
    categories.push(c.zh);
    const parent = c.parent && catalog.find((p) => p.slug === c.parent);
    if (parent) parents.set(c.zh, parent.zh);
  }
  return { categories: categories.concat([...names].sort()), categoryParents: Object.fromEntries(parents), matches: [...matches] };
}

const columns = `id, kind, slug, version, updated_at AS "updatedAt", deleted_at AS "deletedAt"`;
const postCards = (type: string | null) => {
  const name =
    type === "note"
      ? "nullif(left(data->display_lang->>'content',50),''),'未命名短记'"
      : "'未命名文章'";
  const edition = type === "article" || type === "note";
  return `published IS NOT NULL AS published, ${edition ? "display_lang AS locale," : ""}
  ${edition ? "coalesce(nullif(data->display_lang->>'title','')," + name + ")" : "coalesce(nullif(data#>>'{zh,title}',''), nullif(data#>>'{en,title}',''),'未命名文章')"} AS name,
  ${edition ? "data->display_lang->>'cover'" : "coalesce(nullif(data#>>'{zh,cover}',''),data#>>'{en,cover}')"} AS image,
  CASE WHEN published ? 'zh' THEN '已发布' WHEN data ? 'zh' THEN '草稿' ELSE '未创建' END AS zh,
  CASE WHEN published ? 'en' THEN '已发布' WHEN data ? 'en' THEN '草稿' ELSE '未创建' END AS en`;
};
const projectCards = `published IS NOT NULL AS published, coalesce(nullif(data->>'name',''),'未命名作品') AS name,
  data->>'image' AS image, (data->>'featured')::boolean AS featured`;

export async function libraryPage(
  kind: Kind,
  params = new URLSearchParams(),
  page = 1,
): Promise<LibraryPage> {
  return listPage(kind, params, page, true);
}

export async function listPage<Cards extends boolean>(
  kind: Kind,
  params: URLSearchParams,
  page: number,
  cards: Cards,
) {
  type Item = Cards extends true ? ContentSummary : ContentRecord;
  const db = await database();
  const status = params.get("status");
  const q = params.get("q") || "";
  const filter = kind === "posts" ? params.get("category") || "" : "";
  const locale = params.get("locale");
  const options =
    kind === "posts"
      ? categoryOptions(filter)
      : { categories: [], categoryParents: {}, matches: [] };
  const matches = filter ? (await options).matches : null;
  const type = kind === "posts" ? params.get("type") : null;
  const scoped = type === "note" || type === "article";
  // Check title, language, publication and category on the SAME translation.
  // Avoid detoasting draft and published JSON for the default, unfiltered page.
  const matchingLanguage = `SELECT lang AS display_lang FROM (VALUES ('zh'),('en')) AS t(lang)
    WHERE data ? lang ${scoped ? "AND " + noteSql("data->lang") + (type === "note" ? "" : " IS FALSE") : ""} AND ($3::text IS NULL OR lang=$3)
    AND ($4::text[] IS NULL OR data->lang->>'category'=ANY($4))
    AND ($5='' OR strpos(lower(data->lang->>'title'),lower($5))>0
      ${type === "note" ? "OR strpos(lower(data->lang->>'content'),lower($5))>0" : ""})
    AND ($2!='published' OR published ? lang)
    AND ($2!='draft' OR data->lang IS DISTINCT FROM published->lang)`;
  const projects = `($2!='published' OR published IS NOT NULL)
    AND ($2!='draft' OR data IS DISTINCT FROM published)
    AND ($5='' OR strpos(lower(data->>'name'),lower($5))>0)`;
  const projection = cards
    ? kind === "posts"
      ? postCards(type)
      : projectCards
    : "locked, data, published";
  // Materialize IDs only. Even the full-record API reads bodies for at most one page.
  const [
    { categories, categoryParents },
    {
      rows: [result],
    },
  ] = await Promise.all([
    options,
    db.query<{ total: number; items: Item[] }>(
      `
      WITH hits AS (
        SELECT id, updated_at ${scoped ? ", display_lang" : ""} FROM content
        ${scoped ? "JOIN LATERAL (" + matchingLanguage + " ORDER BY (lang='zh') DESC LIMIT 1) matched ON true" : ""}
        WHERE kind=$1 AND (deleted_at IS NOT NULL)=($2='trash')
        ${
          scoped
            ? ""
            : `AND CASE WHEN $1='projects' THEN ${projects}
                 WHEN $3::text IS NULL AND $4::text[] IS NULL AND $5='' AND $2 NOT IN ('draft','published') THEN true
                 ELSE EXISTS (${matchingLanguage}) END`
        }
      ), batch AS (SELECT id ${scoped ? ",display_lang" : ""} FROM hits ORDER BY updated_at DESC,id DESC LIMIT 20 OFFSET $6)
      SELECT (SELECT count(*)::int FROM hits) AS total,
             coalesce((SELECT json_agg(item) FROM (
               SELECT ${columns}, ${projection} FROM content JOIN batch USING (id)
               ORDER BY updated_at DESC,id DESC
             ) item),'[]'::json) AS items`,
      [kind, status || "all", locale || null, matches, q, (page - 1) * 20],
    ),
  ]);
  return { ...result, categories, categoryParents };
}
