import { z } from "zod";
const count = z.number().finite().nonnegative();
const responseSchema = z.object({
  rows: z.array(
    z.object({
      value: z.string(),
      clicks: count,
      impressions: count,
      incomplete: z.boolean().optional(),
    }),
  ),
  total: count,
  checked_days: count,
  limited_days: count,
  retained_days: count,
});
export async function searchMetrics(
  env: NodeJS.ProcessEnv = process.env,
  request = fetch,
  now = new Date(),
) {
  const {
    SEO_WORKER_ORIGIN: host,
    SEO_WORKER_PROJECT: project,
    SEO_WORKER_READ_TOKEN: token,
  } = env;
  if (!host || !project || !token) return null;
  const origin = new URL(host);
  if (
    origin.protocol !== "https:" ||
    origin.username ||
    origin.password ||
    !/^[\w-]+$/.test(project)
  )
    throw Error("Invalid worker configuration");
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Los_Angeles",
  }).format(now);
  const date = (days: number) =>
    new Date(Date.parse(today) - days * 86400000).toISOString().slice(0, 10);
  async function window(days: number) {
    const start = date(days + 27),
      end = date(days),
      url = new URL(
        "/api/integrations/v1/project-data/projects/" +
          project +
          "/search-console/details",
        origin,
      );
    url.search = new URLSearchParams({
      dimension: "page",
      granularity: "day",
      start_date: start,
      end_date: end,
      sort: "clicks",
      q: "https://actify.cc/",
    }).toString();
    const result = await request(url, {
      headers: { Authorization: "Bearer " + token },
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    if (!result.ok) throw Error("SEO Worker unavailable");
    const data = await result.json(),
      body = responseSchema.parse(data?.data ?? data);
    return {
      start,
      end,
      checked: body.checked_days,
      limited: body.limited_days,
      retained: body.retained_days,
      total: body.total,
      rows: body.rows.filter((r) =>
        /^https:\/\/actify\.cc\/(?:zh\/)?blog\/[a-z0-9-]+$/.test(r.value),
      ),
    };
  }
  const [recent, previous] = await Promise.all([window(1), window(29)]);
  return { recent, previous };
}
export type Metrics = NonNullable<Awaited<ReturnType<typeof searchMetrics>>>;
