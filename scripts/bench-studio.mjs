// Invoked only by check-insights-ui.mjs with a disposable local database.
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";

export async function benchStudio(p, db, baseline) {
  await db.query(`INSERT INTO media(id,filename,name,mime,size,width,height,created_at)
    SELECT 'asset-'||i,'asset-'||i||'.png','album/image-'||i,'image/png',64,8,8,now()::text FROM generate_series(1,36) i;
    UPDATE content SET data=jsonb_set(data,'{zh,cover}','"/media/asset-9.png"') WHERE id='book-119'`);
  const media = async (params) => {
    const start = performance.now();
    const result = await p.request.get("/api/admin/media", { params });
    assert.equal(result.status(), 200);
    return {
      ...(await result.json()),
      ms: Math.round(performance.now() - start),
    };
  };
  const first = await media({ folder: "album" });
  assert.equal(first.total, 36);
  assert.equal(first.items.length, 24);
  assert.equal(first.items.find((item) => item.id === "asset-9").uses, 1);
  assert.ok(first.folders.includes("album"));
  const second = await media({ page: "2" });
  assert.equal(second.items.length, 12);
  const unused = await media({ unused: "true" });
  assert.equal(unused.total, 35);
  assert.ok(unused.items.every((x) => !x.uses));
  const empty = await media({ page: "3" });
  assert.equal(empty.total, 36);
  assert.equal(empty.items.length, 0);
  console.log(
    "Media ms (cold, second, unused, empty)",
    first.ms,
    second.ms,
    unused.ms,
    empty.ms,
  );
  await db.query(`DELETE FROM media WHERE id LIKE 'asset-%'`);
  await db.query(`UPDATE content SET data=jsonb_set(data,'{zh,content}',to_jsonb(repeat(data#>>'{zh,content}',8))) WHERE kind='posts';
    UPDATE content SET published=data WHERE kind='posts'`);
  const cdp = await p.context().newCDPSession(p);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  const requests = [];
  p.on("request", (req) => {
    const { pathname } = new URL(req.url());
    if (pathname.startsWith("/api/admin/")) requests.push(pathname);
  });
  await p.route(/\/((api\/)?admin)(\/|\?|$)/, async (route) => {
    await wait(100);
    await route.fallback();
  });
  await p.addInitScript(() => {
    window.samples = [];
    window.swaps = [];
    document.addEventListener(
      "click",
      (event) => {
        const start = (window.start = performance.now());
        if (event.target.closest(".list-switch")) {
          window.swaps = [];
          window.layoutPaint = null;
          const observer = new MutationObserver(() => {
            if (!document.querySelector(".library-cards")) return;
            observer.disconnect();
            requestAnimationFrame(() =>
              requestAnimationFrame(() => {
                window.layoutPaint = Math.round(performance.now() - start);
              }),
            );
          });
          observer.observe(document.querySelector(".library-list"), {
            attributes: true,
            attributeFilter: ["class"],
          });
        }
        const link = event.target.closest(".studio-nav nav a");
        if (
          !link ||
          !["/admin/posts", "/admin/projects"].includes(link.pathname)
        )
          return;
        const path = link.pathname + "/";
        window.arrival = new Promise((resolve) => {
          const observer = new MutationObserver(() => {
            if (!document.querySelector('.shelf-art[href^="' + path + '"]'))
              return;
            observer.disconnect();
            requestAnimationFrame(() =>
              requestAnimationFrame(() =>
                resolve(Math.round(performance.now() - start)),
              ),
            );
          });
          observer.observe(document.body, { childList: true, subtree: true });
        });
      },
      true,
    );
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (frames, options) {
      if (options?.id === "library" && !window.swaps.length)
        window.swaps.push(Math.round(performance.now() - window.start));
      return animate.call(this, frames, options);
    };
    if (document.startViewTransition) {
      const swap = document.startViewTransition.bind(document);
      document.startViewTransition = (...args) => {
        const t = swap(...args);
        t.ready.then(() =>
          window.swaps.push(Math.round(performance.now() - window.start)),
        );
        return t;
      };
    }
    new PerformanceObserver((l) => {
      window.samples.push(
        ...l.getEntries().map((e) => [e.startTime, e.duration]),
      );
    }).observe({ type: "longtask" });
  });
  await p.goto("/admin/projects");
  await p.locator(".library-cards .shelf-art").first().waitFor();
  await wait(500);
  const results = [];
  const stats = () => p.evaluate(() => window.arrival);
  const nav = (kind) =>
    p.locator('.studio-nav nav a[href="/admin/' + kind + '"]').click();
  for (let i = 0; i < 4; i++) {
    requests.length = 0;
    await nav("posts");
    await p.locator(".library-list .shelf-art").first().waitFor();
    const posts = await stats();
    await wait(400);
    await p.getByRole("button", { name: "卡片视图" }).click();
    await p.locator(".library-cards").waitFor();
    await wait(500);
    const swap = await p.evaluate(() => ({
      ready: window.swaps.at(-1),
      layoutPaint: window.layoutPaint,
      longest: Math.round(
        Math.max(
          0,
          ...window.samples
            .filter(([t]) => t >= window.start)
            .map(([, d]) => d),
        ),
      ),
    }));
    await nav("projects");
    await p.getByRole("heading", { name: "作品", exact: true }).waitFor();
    await p.locator(".library-cards .shelf-art").first().waitFor();
    const projects = await stats();
    await wait(350);
    results.push({
      posts,
      projects,
      ...swap,
      api: requests.length,
      session: requests.filter((x) => x.endsWith("/session")).length,
    });
  }
  console.log("Studio ms (first round cold)", JSON.stringify(results));
  if (baseline) return;
  assert.ok(
    results.every((r) => r.api === 0 && r.ready > 0 && r.layoutPaint > 0),
  );
  await nav("posts");
  const search = p.getByLabel("搜索文章");
  await search.fill("翻译插件");
  await p.getByText("给自己做一个翻译插件", { exact: true }).waitFor();
  await p.waitForFunction(
    () => document.querySelectorAll(".shelf-art").length === 1,
  );
  await search.clear();
  await p.waitForFunction(
    () => document.querySelectorAll(".shelf-art").length === 20,
  );
  await p.getByLabel("下一页").click();
  await p.getByText("旅行日记 · 第 21 期", { exact: true }).waitFor();
  await p.evaluate(() => window.dispatchEvent(new Event("actify-feedback")));
  await p.waitForResponse((r) => r.url().endsWith("/api/admin/session"));
  await nav("categories");
  await p.getByRole("heading", { name: "文章分类", exact: true }).waitFor();
  await db.query(
    `UPDATE content SET data=jsonb_set(data,'{zh,title}','"返回后更新的标题"') WHERE id='book-0'`,
  );
  await p.goBack();
  await p.getByText("返回后更新的标题", { exact: true }).waitFor();
  await nav("media");
  await p.getByPlaceholder("按名称或说明查找").waitFor();
  await wait(350);
  requests.length = 0;
  await p.getByPlaceholder("按名称或说明查找").pressSequentially("sunset");
  await p.waitForResponse(
    (r) => r.url().includes("/api/admin/media?") && r.url().includes("sunset"),
  );
  assert.equal(requests.filter((x) => x.endsWith("/media")).length, 1);

  // Same-language predicates, legacy categories, literal wildcards, soft deletes.
  await db.query(`UPDATE content SET data=jsonb_set(data,'{en}',(data->'zh') || '{"title":"Mixed_100%","category":"Life"}') WHERE id='book-0';
    UPDATE content SET deleted_at='2026-12-01' WHERE id='book-1'`);
  async function list(params, kind = "posts") {
    const r = await p.request.get("/api/admin/" + kind, {
      params: { view: "cards", ...params },
    });
    assert.equal(r.status(), 200);
    return r.json();
  }
  const draft = await list({
    status: "draft",
    category: "生活随笔",
    locale: "en",
    q: "miXed_100%",
  });
  assert.deepEqual(
    draft.items.map((x) => x.id),
    ["book-0"],
  );
  assert.equal(draft.items[0].zh, "已发布");
  assert.equal(draft.items[0].en, "草稿");
  assert.equal((await list({ locale: "zh", q: "%" })).total, 0);
  assert.equal((await list({ status: "published", locale: "en" })).total, 0);
  assert.equal(
    (await list({ status: "trash", category: "生活随笔" })).total,
    1,
  );
  const past = await list({ page: 100 });
  assert.equal(past.total, 119);
  assert.deepEqual(past.items, []);
  assert.equal((await list({ status: "draft" }, "projects")).total, 0);
  assert.equal((await list({ q: "nightLOG" }, "projects")).total, 1);
  requests.length = 0;
  await p.goto("/admin");
  await p.locator(".studio-nav nav b").waitFor();
  assert.equal(requests.filter((x) => x.endsWith("/session")).length, 0);
  const review = p.locator("#review");
  assert.equal(await review.locator(".entry").count(), 12);
  await review.evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });
  await p.waitForFunction(
    () => document.querySelectorAll("#review .entry").length >= 24,
  );
  assert.equal(await p.locator("#recent .entry").count(), 10);
  console.log(
    "PASS Studio navigation, animation, search, pagination, badge, back, media, filters",
  );
}
