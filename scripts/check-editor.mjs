import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { chromium } from "playwright-core";
import { testDatabase } from "./postgres-test.mjs";
import { getContent, createContent } from "../src/lib/cms-store.ts";
import { createServer } from "node:net";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
const db = await testDatabase();
const mediaRoot = await mkdtemp(join(tmpdir(), "actify-editor-"));
process.env.DATA_DIR = mediaRoot;
process.env.MEDIA_STORAGE = "local";
process.env.ADMIN_USERNAME = "editor-check";
process.env.ADMIN_PASSWORD = "isolated-editor-check-pass";
let b, srv;
try {
  const socket = createServer();
  socket.listen(0, "127.0.0.1");
  await once(socket, "listening");
  const port = socket.address().port;
  socket.close();
  const origin = "http://127.0.0.1:" + port;
  srv = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "-p",
      String(port),
      "-H",
      "127.0.0.1",
    ],
    {
      env: { ...process.env, TZ: "UTC", SITE_ORIGIN: origin },
      windowsHide: true,
      stdio: "ignore",
    },
  );
  for (let i = 0; i < 40; i++) {
    try {
      if ((await fetch(origin)).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  b = await chromium.launch({
    channel: process.env.EDITOR_BROWSER || "msedge",
  });
  const errors = [];

  for (const width of [1440, 390]) {
    const p = await createContent("posts");
    const ctx = await b.newContext({
      timezoneId: width === 1440 ? "Asia/Shanghai" : "UTC",
      viewport: { width, height: 890 },
      reducedMotion: "reduce",
    });
    await ctx.addCookies([{ url: origin, name: "site-language", value: "zh" }]);
    const page = await ctx.newPage();
    page.on("pageerror", (e) => errors.push(e.message.slice(0, 80)));
    page.setDefaultTimeout(8000);
    const login = await ctx.request.post(origin + "/api/admin/login", {
      data: {
        username: process.env.ADMIN_USERNAME,
        password: process.env.ADMIN_PASSWORD,
      },
      headers: { Origin: origin },
    });
    assert.equal(login.status(), 200);
    const path = origin + "/admin/posts/" + p.id;
    await page.goto(path);
    assert.equal(await page.getByText("AI 写作助手").count(), 0);
    const button = (name) => page.getByRole("button", { name, exact: true });
    const click = (name) => button(name).click();
    const cm = page.getByLabel("Markdown 正文", { exact: true });
    const press = (k) => page.keyboard.press(k);
    const type = (t) => page.keyboard.insertText(t);
    const body = async () => cm.innerText();
    const size = async () =>
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth),
        width,
      );
    const shot = async (name) => {
      if (process.env.EDITOR_SHOTS)
        await page.screenshot({
          path: join(process.env.EDITOR_SHOTS, name + width + ".png"),
        });
    };
    await cm.waitFor();
    await size();
    await click("发布");
    await page
      .getByLabel("文章摘要", { exact: true })
      .fill(
        "从一个打断阅读的小问题出发，记录在 Obsidian 里做 PDF 划词翻译的过程。",
      );
    await page.getByLabel("分类", { exact: true }).selectOption("@indie");
    await page.getByLabel(/标签（逗号分隔）/).fill("Obsidian, PDF, 开发日志");
    await page
      .locator(".draft-side input.font-mono")
      .fill("pdf-translation-" + width);
    await size();
    if (width < 1180) await click("关闭文章设置");
    await page
      .getByLabel("文章标题", { exact: true })
      .fill("给 Obsidian 做个 PDF 划词翻译工具");
    await cm.click();
    await type("选段");
    await press("Control+a");
    await press("Control+b");
    assert.equal(await body(), "**选段**");
    await click("撤销");
    assert.equal(await body(), "选段");
    await click("重做");
    assert.equal(await body(), "**选段**");
    await press("Control+a");
    await press("Control+k");
    assert.ok((await body()).includes("https://"));
    assert.equal(await page.locator("dialog[open]").count(), 0);
    await press("Control+a");
    await press("Backspace");
    await press("/");
    await page
      .locator(".cm-tooltip-autocomplete")
      .getByText("表格", { exact: true })
      .click();
    assert.ok((await body()).includes("| 示例 |"));
    await press("Control+a");
    await type(
      "## 一个小问题\n\n读英文论文时，我经常只想确认一个术语，却要来回切换窗口，找回刚才读到的段落。\n\n我想试试把翻译放回阅读的位置，**选中一段话，就地查看结果**。\n\n## 第一版只做三件事\n\n- 获取 PDF 中选中的文字\n- 按上下文理解专业术语\n- 在选区旁显示译文\n\n> 工具用完之后，应该能马上回到那句话。\n\n### 接下来想试试\n\n把术语和出处一起存进笔记，方便下次检索。",
    );
    await press("Control+Home");
    const saved = page.waitForResponse(
      (r) =>
        r.url().endsWith("/posts/" + p.id) && r.request().method() === "PATCH",
    );
    await press("Control+s");
    assert.equal((await saved).status(), 200);
    const current = await getContent("posts", p.id);
    assert.ok(current.data.zh.content.includes("专业术语"));
    assert.equal(current.data.zh.category, "@indie");
    assert.equal(current.published, null);
    await page.reload();
    await cm.waitFor();
    await size();
    const savedTime = new Date(current.updatedAt).toLocaleTimeString("zh-CN", {
      timeZone: "Asia/Shanghai",
      hour: "2-digit",
      minute: "2-digit",
    });
    assert.equal(
      (await page.locator(".draft-save").textContent()).trim(),
      "已保存 " + savedTime,
    );
    await shot("Draft");
    const title = page.getByLabel("文章标题", { exact: true });
    assert.ok(
      await title.evaluate((el) => el.scrollHeight <= el.clientHeight + 1),
    );
    await title.press("Enter");
    await page.waitForFunction(() =>
      document.activeElement?.classList.contains("cm-content"),
    );
    await cm.click();
    await press("Control+f");
    await page.locator('.cm-search input[name="search"]').fill("术语");
    await page.locator('.cm-search input[name="replace"]').fill("词语");
    await page.locator('.cm-search button[name="replaceAll"]').click();
    assert.ok((await body()).includes("专业词语"));
    await press("Escape");
    await cm.focus();
    await press("Control+z");
    assert.ok((await body()).includes("专业术语"));
    await click("专注写作");
    await size();
    await click("退出专注");
    if (width > 800) {
      await click("分栏");
      await page.locator(".draft-render strong").waitFor();
      await size();
      await shot("Split");
      await page.getByLabel("文章大纲").selectOption("1");
      await press("Control+End");
      await type(
        "\n\n" + "用于检查长文滚动和大纲跳转。\n\n".repeat(120) + "## 文末",
      );
      await page.waitForFunction(() =>
        document.querySelector(".draft-outline").textContent.includes("文末"),
      );
      await page.getByLabel("文章大纲").selectOption("0");
      await page.waitForFunction(
        () => document.querySelector(".cm-scroller").scrollTop < 40,
      );
      await page.getByLabel("文章大纲").selectOption("3");
      await page.waitForFunction(
        () => document.querySelector(".draft-render").scrollTop > 400,
      );
      await press("Control+z");
      await click("写作");
    }
    await click("预览");
    await page.locator(".draft-render strong").waitFor();
    await size();
    await click("写作");
    await page.locator(".draft-lang").nth(1).click();
    await click("开始写英文版本");
    await cm.click();
    await type("English draft");
    await page.locator(".draft-lang").first().click();
    await page
      .locator('.draft-lang[aria-pressed="true"]')
      .filter({ hasText: "中文" })
      .waitFor();
    assert.ok(
      (await body()).includes("专业术语") &&
        !(await body()).includes("English draft"),
    );
    await cm.focus();
    await press("Control+End");
    await cm.evaluate((el) => {
      const data = new DataTransfer();
      data.setData("text/plain", "普通文字粘贴");
      el.dispatchEvent(
        new ClipboardEvent("paste", {
          bubbles: true,
          cancelable: true,
          clipboardData: data,
        }),
      );
    });
    await type("\n\n保存测试");
    const uploads = [];
    await page.route("**/api/admin/media", async (route) => {
      const req = route.request();
      uploads.push(req.headers()["content-type"]);
      if (uploads.length === 2) {
        await route.fulfill({
          status: width === 1440 ? 413 : 401,
          contentType: "text/html",
          body: "Unrecognized response",
        });
      } else await route.continue();
    });
    // On desktop exercise a screenshot-sized PNG and an items-only clipboard.
    // On mobile the same files are also exposed via .files and must not be duplicated.
    await cm.evaluate(async (el, desktop) => {
      const canvas = document.createElement("canvas");
      canvas.width = desktop ? 1440 : 390;
      canvas.height = desktop ? 900 : 80;
      const ctx = canvas.getContext("2d");
      const pixels = ctx.createImageData(canvas.width, canvas.height);
      for (let i = 0; i < pixels.data.length; i += 65536)
        crypto.getRandomValues(pixels.data.subarray(i, i + 65536));
      ctx.putImageData(pixels, 0, 0);
      const blob = await new Promise((r) => canvas.toBlob(r));
      if (desktop && blob.size < 1024 * 1024)
        throw new Error("Missing large image");
      const dt = new DataTransfer();
      dt.items.add("text fallback", "text/plain");
      dt.items.add(new File([blob], "截图.png", { type: "image/png" }));
      canvas.width = canvas.height = 10;
      const small = await new Promise((r) => canvas.toBlob(r));
      dt.items.add(
        new File([small], "next.png", { type: desktop ? "" : "image/png" }),
      );
      if (desktop) Object.defineProperty(dt, "files", { value: [] });
      el.dispatchEvent(
        new ClipboardEvent("paste", {
          bubbles: true,
          cancelable: true,
          clipboardData: dt,
        }),
      );
    }, width === 1440);
    await page
      .getByText(width === 1440 ? /图片未插入.*413/ : /图片未插入.*401/)
      .waitFor();
    if (width === 390) {
      const loginLink = page.getByRole("link", { name: "在新标签页登录" });
      assert.equal(await loginLink.getAttribute("target"), "_blank");
      assert.equal(await loginLink.getAttribute("href"), "/admin/login");
    }
    assert.equal(await button("重试保存").count(), 0);
    await size();
    await shot("upload-retry-");
    const waitUntilSaved = () =>
      page.waitForFunction(() =>
        document.querySelector(".draft-save").textContent.includes("已保存"),
      );
    await waitUntilSaved();
    const partial = (await getContent("posts", p.id)).data.zh.content;
    assert.equal(partial.match(/!\[图片说明\]/g)?.length, 1);
    assert.ok(
      partial.includes("普通文字粘贴") &&
        partial.includes("保存测试") &&
        !partial.includes("text fallback"),
    );
    await click("重试上传");
    await page.waitForFunction(
      () =>
        document.activeElement?.classList.contains("cm-content") &&
        document.querySelector(".cm-content").innerText.split("![图片说明]")
          .length === 3,
    );
    assert.equal(uploads.length, 3);
    assert.ok(uploads.every((type) => type.startsWith("multipart/form-data;")));
    assert.equal(await page.getByText(/图片未插入/).count(), 0);
    await press("Control+End");
    await type("\n\n完成");
    await page.waitForFunction(() =>
      document.querySelector(".draft-save").textContent.includes("已保存"),
    );
    const final = await getContent("posts", p.id);

    assert.ok(
      final.data.zh.content.includes("![图片说明](") &&
        final.data.zh.content.endsWith("完成"),
    );
    assert.equal(final.data.en.content, "English draft");
    const links = [
      ...final.data.zh.content.matchAll(/!\[图片说明\]\((\/media\/[^)]+)\)/g),
    ].map((m) => m[1]);
    assert.equal(new Set(links).size, 2);
    assert.ok(partial.includes(links[0]));
    for (const url of links)
      assert.equal((await ctx.request.get(origin + url)).status(), 200);
    await click("预览");
    await page.waitForFunction(() => {
      const images = [...document.querySelectorAll(".draft-render img")];
      return (
        images.length === 2 &&
        images.every((img) => img.complete && img.naturalWidth)
      );
    });
    await click("写作");
    page.once("dialog", (d) => d.accept());
    await click("发布");
    await button("发布更新").waitFor();
    assert.equal(
      (await getContent("posts", p.id)).published.zh.content,
      final.data.zh.content,
    );
    // Walk the same creation and return path as an author, without the posts API shortcut.
    await page.goto(origin + "/admin");
    await page
      .getByRole("navigation", { name: "后台导航" })
      .getByRole("link", { name: "短记", exact: true })
      .waitFor();
    await button("写文章").waitFor();
    await button("添加作品").waitFor();
    await size();
    await shot("create-");
    if (width === 390) {
      await page.locator("nav a[href='/admin/notes']").click();
      await page.waitForURL("**/admin/notes");
    }
    await click("写短记");
    await page.waitForURL("**/admin/notes/*");
    const noteId = page.url().split("/").pop();
    const draft = await getContent("posts", noteId);
    assert.equal(draft.version, 1);
    assert.ok(draft.data.zh.note && draft.data.zh.hideFromBlog);
    await cm.waitFor();
    await size();
    const firstLine = "今天去了湖边 " + width;
    await cm.click();
    await type(
      "**" + firstLine + "**\n\n手记 [示例](https://example.test/path)",
    );
    await shot("note-");
    page.once("dialog", (d) => d.accept());
    await click("发布短记");
    await button("发布更新").waitFor();
    const note = (await getContent("posts", noteId)).published.zh;
    assert.equal(note.title, firstLine);
    assert.equal(note.description, firstLine + " 手记 示例");
    assert.ok(note.note && note.hideFromBlog);
    await page.getByRole("link", { name: "短记列表" }).click();
    await page.waitForURL("**/admin/notes");
    await page.getByText(firstLine, { exact: true }).waitFor();
    await size();
    await shot("notes-list-");
    const findNotes = async (type, q) =>
      (
        await (
          await ctx.request.get(
            origin +
              "/api/admin/posts?view=cards&type=" +
              type +
              "&q=" +
              encodeURIComponent(q),
          )
        ).json()
      ).items;
    assert.ok((await findNotes("note", "手记")).some((x) => x.id === noteId));
    assert.ok(
      !(await findNotes("article", firstLine)).some((x) => x.id === noteId),
    );
    assert.ok(
      (await findNotes("article", "Obsidian")).some((x) => x.id === p.id),
    );
    await page.goto(origin + "/notes");
    await page.getByText(firstLine, { exact: true }).first().waitFor();
    await page.goto(origin + "/admin");
    await click("添加作品");
    await page.waitForURL("**/admin/projects/*");
    await page.getByText("新作品", { exact: true }).first().waitFor();
    await ctx.close();
    console.log(
      "Writing, search, preview, image paste, autosave and publishing passed",
      width,
    );
  }
  assert.deepEqual(errors, []);
} finally {
  await b?.close();
  if (srv && srv.exitCode === null) {
    let end = once(srv, "exit");
    srv.kill();
    await end;
  }
  await db.cleanup();
  await rm(mediaRoot, { recursive: true, force: true });
}
