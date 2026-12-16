import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { createServer } from "node:net";
import { setTimeout as wait } from "node:timers/promises";
import { chromium } from "playwright-core";
import { fixture, article, change } from "./lake-ai-fixture.mjs";
import {
  defaultCategories,
  blankCategory,
  catalogSchema,
  postCategory,
  categoryIsland,
} from "../src/lib/categories.ts";
import { digestPreview } from "../src/lib/readers.ts";
import { desk } from "../src/lib/lake-ai/service.ts";
import { database } from "../src/lib/cms-db.ts";
import { publishedLake } from "../src/lib/world/published.ts";

const child = { ...blankCategory("seo-xxx", "XXX 站历程", "Site diary"), parent: "seo" };
const catalog = [...defaultCategories, child];
assert.ok(catalogSchema.safeParse(catalog).success);
assert.equal(postCategory("SEO 实验", catalog, "zh").categorySlug, "seo");
assert.equal(categoryIsland(child, catalog), "seo");
assert.equal(categoryIsland({ ...child, island: "life" }, catalog), "life");
for (const parent of ["missing", "seo-xxx", "deep"]) {
  assert.equal(
    catalogSchema.safeParse([...catalog, { ...blankCategory("deep", "错误", "Error"), parent }])
      .success,
    false,
  );
}
assert.equal(
  catalogSchema.safeParse([
    { ...child, parent: "life" },
    { ...defaultCategories.at(-1), parent: child.slug },
  ]).success,
  false,
);
console.log("PASS depth, self, cycle, unknown parent, legacy aliases, island override");

const listener = createServer().listen(0, "127.0.0.1");
await once(listener, "listening");
const port = listener.address().port;
await new Promise((resolve) => listener.close(resolve));
const origin = "http://127.0.0.1:" + port;
const { stop, fake } = await fixture();
const username = "local-category-editor",
  password = randomUUID();
let browser, server, page;
const shot = async (name) => {
  if (process.env.WORLD_SHOTS)
    await page.screenshot({
      path: process.env.WORLD_SHOTS + "/category-" + name + ".png",
      fullPage: true,
    });
};
try {
  const { Path, PATH, TEMP, TMP, SystemRoot, HOME, DATABASE_URL } = process.env;
  server = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(port)],
    {
      stdio: "ignore",
      windowsHide: true,
      env: {
        PATH: PATH || Path,
        SystemRoot,
        HOME,
        TEMP,
        TMP,
        DATABASE_URL,
        SITE_ORIGIN: origin,
        ADMIN_USERNAME: username,
        ADMIN_PASSWORD: password,
        NODE_ENV: "production",
        MEDIA_STORAGE: "local",
        NEXT_TELEMETRY_DISABLED: "1",
      },
    },
  );
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) throw Error("isolated Next server exited");
    if ((await fetch(origin + "/icon").catch(() => null))?.ok) break;
    await wait(150);
  }
  browser = await chromium.launch({
    channel: process.env.WORLD_LAB_CHANNEL || (process.platform === "win32" ? "msedge" : undefined),
  });
  const ctx = await browser.newContext({
    baseURL: origin,
    extraHTTPHeaders: { Origin: origin },
    viewport: { width: 1360, height: 940 },
  });
  const api = ctx.request;
  assert.equal(
    (await api.post("/api/admin/login", { data: { username, password } })).status(),
    200,
  );
  page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(6500);
  const click = (name) => page.getByRole("button", { name, exact: true }).click();
  const save = async () => {
    await click("保存分类");
    await page.getByText("分类已保存", { exact: true }).waitFor();
  };
  await page.goto("/admin/categories");
  await click("新建子分类 出海 SEO");
  const fields = page.locator(".category-card[data-active=true]");
  assert.equal(await fields.getByLabel("上级分类", { exact: true }).inputValue(), "seo");
  await fields.getByLabel("中文名称").fill(child.zh);
  await fields.getByLabel("英文名称").fill(child.en);
  await fields.getByLabel(/网址标识/).fill(child.slug);
  await save();
  assert.ok(await page.getByRole("button", { name: "删除 出海 SEO", exact: true }).isDisabled());
  await click("新建分类");
  const slugInput = fields.getByLabel(/网址标识/);
  await slugInput.pressSequentially("seo-more");
  assert.equal(await slugInput.inputValue(), "seo-more");
  assert.equal(await page.locator('.category-card[data-child="true"]').count(), 1);
  await fields.getByLabel("中文名称").fill("新上级");
  await fields.getByLabel("英文名称").fill("More");
  await click("新建子分类 新上级");
  await fields.getByLabel("中文名称").fill("新子类");
  await fields.getByLabel("英文名称").fill("Subtopic");
  await slugInput.fill("another-site");
  await click("上移 新上级");
  await click("编辑 新上级");
  await fields.getByLabel("中文名称").clear();
  assert.equal(await slugInput.isEditable(),false);
  assert.equal(await page.locator('.category-card[data-child="true"]').count(),2);
  await fields.getByLabel("中文名称").fill("改名后");
  await click("撤销更改");
  const cfg = async () => await (await api.get("/api/admin/settings")).json();
  const saved = await cfg();
  assert.equal(saved.settings.categories[1].parent, "seo");
  saved.settings.categories.push({
    ...blankCategory("deep", "第三级", "Third"),
    parent: child.slug,
  });
  assert.equal((await api.patch("/api/admin/settings", { data: saved })).status(), 400);
  const pub = (slug, title, category) =>
    article(slug, title, { category }).then((p) => change(p, "publish", { locale: "zh" }));
  const diary = await pub("project-log", "站点成长第一天", "@seo-xxx");
  const sitemap = async () => await (await api.get("/sitemap.xml")).text();
  assert.match(await sitemap(), /zh\/blog\/category\/seo<\/loc>/);
  assert.match(await sitemap(), /zh\/blog\/category\/seo-xxx<\/loc>/);
  const blog = "/zh/blog/category/";
  const html = async (path) =>
    (await (await api.get(path)).text()).replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, "");
  assert.doesNotMatch(await html(blog + "seo"), /noindex/);
  assert.match(await html("/blog/category/seo-xxx"), /Site diary/);
  assert.match(await digestPreview("zh", "出海 SEO"), /站点成长第一天/);
  const db = await database();
  assert.equal((await publishedLake(db))[0].zone, "seo");
  await pub("direct-post", "大类直发", "@seo");
  await page.goto("/admin/categories");
  await page
    .locator(".category-card")
    .filter({ hasText: "出海 SEO" })
    .getByText(/2 篇，已发布 2 篇/)
    .waitFor();
  await shot("admin");
  await page.goto("/admin/posts/" + diary.id);
  await page.locator("#post-category").waitFor({ state: "attached" });
  assert.match(
    await page.locator("#post-category option:checked").innerText(),
    /出海 SEO \/ XXX 站历程/,
  );
  const filter = async (name) =>
    (await (await api.get("/api/admin/posts?category=" + encodeURIComponent(name))).json()).total;
  assert.equal(await filter("出海 SEO"), 2);
  assert.equal(await filter(child.zh), 1);
  console.log(
    "PASS create, parent removal guard, API validation, parent-only sitemap, bilingual, digest, island, editor and counts",
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(blog + "seo");
  const visible = async (title) => page.getByText(title, { exact: true }).first().waitFor();
  await visible("大类直发");
  await visible("站点成长第一天");
  await page.locator(".archive-children a").click();
  await page.waitForURL("**/category/seo-xxx");
  await visible("站点成长第一天");
  assert.equal(await page.getByText("大类直发", { exact: true }).count(), 0);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await shot("mobile");
  await page.goto("/zh/blog/project-log");
  for (const slug of ["seo", "seo-xxx"])
    await page
      .locator('a[href="' + blog + slug + '"]')
      .first()
      .waitFor();
  await page.goto("/admin/categories");
  await click("编辑 XXX 站历程");
  await fields.getByLabel("上级分类", { exact: true }).selectOption("life");
  await save();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.doesNotMatch(await html(blog + "seo"), /站点成长第一天/);
  assert.match(await html(blog + "life"), /站点成长第一天/);
  assert.match(await html(blog + "seo-xxx"), /站点成长第一天/);
  await click("隐藏 生活随笔");
  await save();
  assert.equal((await api.get(blog + "seo-xxx")).status(), 404);
  assert.doesNotMatch(await sitemap(), /category\/seo-xxx/);
  assert.match(await html("/zh/blog"), /站点成长第一天/);
  assert.ok(!(await desk()).sources.some((s) => s.id === diary.id));
  assert.ok(!(await publishedLake(db)).some((s) => s.slug === diary.slug));
  assert.equal(fake.requests.length, 0);
  assert.deepEqual(errors, []);
  console.log(
    "PASS mobile drill-down, linked breadcrumbs, reparent, inherited hiding, article preserved, no generation",
  );
} catch (error) {
  if (page) await shot("error").catch(() => {});
  console.error(
    error.name,
    error.message.slice(0, 300),
    error.stack?.split("\n").find((line) => line.includes("check-categories.mjs")),
  );
  process.exitCode = 1;
} finally {
  await browser?.close();
  if (server?.exitCode === null) {
    server.kill();
    await once(server, "exit").catch(() => {});
  }
  await stop();
}
