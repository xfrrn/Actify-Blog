import assert from "node:assert/strict";
import { change } from "./lake-ai-fixture.mjs";
import { discussion } from "../src/lib/discussion.ts";

export async function checkReading({
  browser,
  origin,
  username,
  password,
  book,
  project,
  note,
  secret,
  parent,
  db,
}) {
  const ctx = await browser.newContext({
    baseURL: origin,
    viewport: { width: 1340, height: 830 },
    extraHTTPHeaders: { Origin: origin },
    reducedMotion: "reduce",
  });
  await ctx.addCookies([{ url: origin, name: "site-language", value: "zh" }]);
  const p = await ctx.newPage(),
    errors = [],
    external = [],
    calls = [];
  p.setDefaultTimeout(9500);
  p.on("pageerror", (error) => errors.push(error.name));
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) {
      external.push(url.hostname);
      return route.abort();
    }
    if (url.pathname === "/api/discussion") calls.push(route.request().method());
    return route.continue();
  });
  const art = "/zh/blog/" + book.slug,
    work = "/projects/" + project.slug;
  const api = ctx.request;
  const posts = { kind: "posts", slug: book.slug, locale: "zh" };
  const reply = {
    ...posts,
    action: "comment",
    author: "Visitor",
    body: "Wrong thread",
    parent,
    website: "",
  };
  const ask = (data, headers) => api.post("/api/discussion", { data, headers });
  const loc = (s) => p.locator(s);
  const button = (name) => p.getByRole("button", { name, exact: true });
  const goto = async (path) => {
    const r = await p.goto(path, { waitUntil: "domcontentloaded" });
    assert.equal(r.status(), 200, path);
  };
  const fit = async () =>
    assert.ok(
      await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      "No horizontal overflow",
    );
  const moderate = async (key, status) =>
    assert.equal((await api.patch("/api/admin/comments", { data: { key, status } })).status(), 200);
  const waitSend = () =>
    p.waitForResponse(
      (r) =>
        r.url() === origin + "/api/discussion" && r.request().postDataJSON()?.action === "comment",
    );
  const send = async (form) => {
    const [res] = await Promise.all([waitSend(), form.locator("button.talk-send").click()]);
    assert.equal(res.status(), 200);
    await form.getByText("已提交，审核通过后公开。").waitFor();
  };
  assert.equal(
    (await api.post("/api/admin/comments", { data: { parent, body: "forbidden" } })).status(),
    401,
  );
  assert.equal((await ask(reply, { Origin: "https://example.invalid" })).status(), 403);
  assert.equal((await ask({ ...reply, kind: "projects" })).status(), 409);
  assert.equal((await ask({ ...reply, slug: secret.slug })).status(), 404);
  assert.equal((await ask({ ...reply, body: "   " })).status(), 400);
  assert.equal((await ask({ ...reply, website: "spam" })).status(), 400);
  assert.equal(
    (await ask({ ...reply, action: "read", parent: undefined, locale: "en" })).status(),
    404,
  );
  const previews = [
    "/admin/posts/" + book.id + "/preview",
    "/admin/projects/" + project.id + "/preview",
  ];
  for (const path of previews)
    assert.equal((await api.get(path, { maxRedirects: 0 })).status(), 307);
  await goto(art);
  await loc(".read-outline[open]").waitFor();
  const source = await (await api.get(art)).text();
  assert.match(source, /<p[^>]*id="para-1"/);
  assert.match(source, /<a[^>]*href="#para-3"/);
  assert.equal(await loc("article [node]").count(), 0);
  assert.equal(await loc("[data-prose] table td code").textContent(), "light");
  assert.equal(await loc("[data-prose] pre code.language-ts").count(), 1);
  assert.equal(await loc("[data-prose] blockquote #para-3 [data-paragraph]").count(), 1);
  assert.equal(await loc("[data-prose] p").count(), await loc("[data-paragraph]").count());
  await fit();
  assert.equal(await loc(".talk-thread").count(), 8);
  assert.equal(await loc(".talk-replies .talk-entry").count(), 3);
  await button("更多回复").click();
  await p.getByText("different-5").waitFor();
  await button("加载更多评论").click();
  await p.getByText("older-0").waitFor();
  assert.equal(await loc(".talk-thread").count(), 11);
  await button("增大字号").click();
  await p.waitForFunction(() => document.querySelector("[data-prose]").style.fontSize === "18px");
  await button("恢复默认字号").click();
  await p.waitForFunction(() => getComputedStyle(document.querySelector("[data-prose]")).fontSize === "17px");
  await loc(".read-outline a").nth(2).click();
  await loc(".read-outline a").nth(2).and(loc("[aria-current]")).waitFor();
  await loc(".read-count").click();
  assert.ok(p.url().endsWith("#comments"));
  await loc(".talk-strip button").click();
  await loc(".talk-strip button[aria-pressed=true]").waitFor();
  await loc(".talk-thread").first().getByText("回复", { exact: true }).click();
  const sub = loc(".talk-thread .talk-form");
  await sub.locator("textarea").fill("一份回复草稿");
  await button("取消回复").click();
  await loc(".talk-thread").first().getByText("回复", { exact: true }).click();
  await p.waitForFunction(
    () => document.querySelector(".talk-thread textarea")?.value === "一份回复草稿",
  );
  await sub.locator("[name=author]").fill("清禾");
  await send(sub);
  await p.reload();
  await loc(".talk-strip button[aria-pressed=true]").waitFor();
  assert.equal(await loc(".talk-entry").filter({ hasText: "一份回复草稿" }).count(), 0);
  console.log(
    "PASS article, pagination, font, outline, draft, moderation gate, same-slug isolation",
  );
  await p.setViewportSize({ width: 375, height: 740 });
  await goto("/notes");
  await loc(".note-talk").click();
  await loc("#comments").waitFor();
  await fit();
  assert.ok(p.url().endsWith("/zh/blog/" + note.slug + "#comments"));
  const form = loc("#comments > form");
  await form.locator("[name=author]").fill("Actify");
  await form.locator("textarea").fill("读者的短记评论 <em>文本</em>");
  await send(form);
  await goto(work);
  await fit();
  await loc(".read-gallery img").first().click();
  await loc("dialog.read-zoom[open] img").waitFor();
  await button("下一张").click();
  await loc('dialog img[src$="/lake-shore.svg"]').waitFor();
  await p.keyboard.press("Escape");
  await loc("dialog.read-zoom").waitFor({ state: "hidden" });
  await loc(".read-gallery img").last().press("Enter");
  await loc('dialog.read-zoom[open] img[src$="/lake-shore.svg"]').waitFor();
  await p.keyboard.press("ArrowLeft");
  await loc('dialog.read-zoom[open] img[src$="/actify-portfolio.png"]').waitFor();
  await p.keyboard.press("Escape");
  await loc("dialog.read-zoom").waitFor({ state: "hidden" });
  await form.locator("[name=author]").fill("木兰");
  await form.locator("textarea").fill("可以离线阅读吗？");
  await send(form);
  const pending = (
    await db.query("SELECT id,body,by_owner FROM comments WHERE status='pending' ORDER BY id")
  ).rows;
  assert.equal(pending.length, 3);
  assert.ok(pending.every((x) => !x.by_owner));
  assert.equal((await ask(reply)).status(), 429);
  assert.equal(
    (await api.post("/api/admin/login", { data: { username, password } })).status(),
    200,
  );
  await p.setViewportSize({ width: 1400, height: 920 });
  await goto("/admin/feedback?comments=review");
  const row = loc(".sheet > div").filter({ hasText: "可以离线阅读吗？" }).first();
  await row.getByText("审核通过").click();
  await row.waitFor({ state: "hidden" });
  await goto("/admin/feedback?comments=published");
  await row.getByText("站长回复", { exact: true }).click();
  await row.locator("textarea").fill("当然，可以离线查看。");
  await row.getByText("公开回复", { exact: true }).click();
  await p.getByText("当然，可以离线查看。", { exact: true }).waitFor();
  await moderate(pending[0].id, "published");
  await moderate(pending[1].id, "published");
  console.log("PASS mobile notes, gallery, project comment, Studio review and owner reply");
  await goto("/zh/blog/" + note.slug);
  const visitor = loc(".talk-entry").filter({ hasText: "读者的短记评论" });
  await visitor.waitFor();
  assert.equal(await visitor.locator("em,.talk-meta span").count(), 0);
  await goto(work);
  await loc(".talk-replies .talk-meta span").filter({ hasText: "站长" }).first().waitFor();
  assert.equal((await discussion({ ...posts, kind: "projects", locale: "en" })).total, 0);
  assert.equal((await discussion({ ...posts, kind: "projects" })).total, 3);
  await loc(".talk-thread").first().getByText("举报", { exact: true }).first().click();
  await button("确认举报").click();
  await p.getByText("当然，可以离线查看。").waitFor({ state: "hidden" });
  await p.reload();
  assert.equal(await p.getByText("当然，可以离线查看。").count(), 0);
  await moderate(pending[2].id, "published");
  await goto(work);
  await p.getByText("当然，可以离线查看。").waitFor();
  await moderate(parent, "hidden");
  assert.equal((await discussion(posts)).total, 10);
  const children = await (
    await api.get("/api/discussion?slug=" + book.slug + "&locale=zh&parent=" + parent + "&after=1")
  ).json();
  assert.deepEqual(children.replies, []);
  const callsBefore = calls.length;
  for (const path of previews) {
    await goto(path);
    await loc(".draft-reading .read-hero").waitFor();
    assert.equal(await loc(".draft-reading [data-paragraph]").count(), 0);
    assert.equal(await loc(".talk,.read-count").count(), 0);
    await fit();
  }
  await p.waitForTimeout(4100);
  assert.equal(calls.length, callsBefore);
  await goto("/admin/projects/" + project.id);
  const tab = ctx.waitForEvent("page");
  await p.getByText("完整预览", { exact: false }).first().click();
  const opened = await tab;
  await opened.locator(".draft-reading h1").waitFor({ timeout: 10000 });
  await opened.close();
  await p.setViewportSize({ width: 320, height: 720 });
  await p.evaluate(() =>
    localStorage.setItem("actify:lake:v1", JSON.stringify({ light: true, paused: true })),
  );
  await goto(art);
  await loc(".lake.day").waitFor();
  await fit();
  await loc(".read-outline summary").click();
  await loc(".read-outline a").first().click();
  await fit();
  await ctx.clearCookies();
  await goto(work);
  await p.getByRole("heading", { name: "Comments", exact: false }).waitFor();
  assert.equal(await loc(".talk-thread").count(), 0);
  await change(project, "unpublish");
  assert.equal((await api.get(work)).status(), 404);
  assert.equal(
    (
      await api.get("/api/discussion?kind=projects&slug=" + book.slug + "&locale=zh&before=99999")
    ).status(),
    404,
  );
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
  console.log(
    "PASS reports, restoration, nested visibility, private preview isolation, light theme, English, withdrawal",
  );
  await ctx.close();
}
