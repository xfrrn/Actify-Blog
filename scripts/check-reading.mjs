// Only ephemeral PostgreSQL and loopback HTTP. All entries and comments below are fictional.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { createServer } from "node:net";
import { setTimeout as wait } from "node:timers/promises";
import { chromium } from "playwright-core";
import { article, change, fixture } from "./lake-ai-fixture.mjs";
import { emptyProject } from "../src/lib/cms-types.ts";
import { createContent } from "../src/lib/cms-store.ts";
import { database } from "../src/lib/cms-db.ts";
import { discussion, ownerReply, respond } from "../src/lib/discussion.ts";
import { testInbox } from "./reader-inbox.mjs";
import { checkReaderEntry } from "./reader-entry-ui.mjs";

const preview = process.argv[2] === "--preview";
const socket = createServer();
socket.listen(preview ? Number(process.argv[3] || 3248) : 0, "127.0.0.1");
await once(socket, "listening");
const port = socket.address().port,
  origin = "http://127.0.0.1:" + port;
await new Promise((resolve) => socket.close(resolve));
const { stop, fake } = await fixture();
const username = preview ? process.env.ADMIN_USERNAME : "reader-check",
  password = preview ? process.env.ADMIN_PASSWORD : randomUUID();
const publish = (c) => change(c, "publish", c.kind === "posts" ? { locale: "zh" } : {});
let server, browser, inbox;
try {
  if (!preview || process.argv.includes("--inbox")) inbox = await testInbox(preview ? port + 1 : 0);
  const slug = "night-shift";
  const project = await publish(
    await change(await createContent("projects"), "save", {
      slug,
      data: {
        ...emptyProject(),
        name: "夜航笔记",
        dates: "2026.12",
        status: "Building",
        technologies: ["TypeScript", "IndexedDB", "PWA"],
        description: {
          zh: "一个可以在离线状态下收集阅读摘录的小工具。\n\n写下喜欢的句子，再把它们贴回当天的阅读笔记。",
          en: "A pocket notebook for offline reading.",
        },
        log: "### 0.2 · 离线阅读\n\n支持没有网络时写下摘录。",
        gallery: ["/projects/actify-portfolio.png", "/lake-shore.svg"],
        demo: "/notes",
        github: "https://example.test/sample-source",
      },
    }),
  );
  const book = await publish(
    await article(slug, "我把博客做成了一座会生长的小岛", {
      date: "2026-12-10",
      category: "@indie",
      tags: ["独立开发", "像素画", "Web"],
      project: slug,
      description: "一篇文章点亮一盏灯。这里记下我从第一张草图，到让读者亲自走进湖畔的过程。",
      content: [
        "周五晚上，我又打开了那张画了很久的湖边小屋。窗子亮着，水面有一点风。我突然很想知道，沿着屏幕里的小路一直走，会走到哪里。",
        "## 从一扇亮着的窗开始",
        "最早的版本只有一座小屋和一棵松树。每写完一篇文章，我就在地图上添一样东西。写旧书的那天，岸边多了一张长椅。记下夜航的那天，码头有了第一盏灯。",
        "> 如果读者隔了一个月又回来，他会先发现什么变化？",
        "### 给每一篇文章留一个位置",
        "一开始我按发布时间排布，新的屋子总在最远处。后来改为按主题分岛，同一个问题的几次尝试，终于能放在一起看了。",
        "## 让读者自己发现",
        "我试着删掉了一排箭头，只留下远处闪烁的灯。走到岸边，你会看见木板上有一张字迹模糊的船票。翻过来，背面正好是一篇旧文的开头。",
        "图片、表格和代码也有自己的位置。下面这段是我在纸上写下的第一条规则。",
        "```ts\nconst light = story.published && story.reviewed;\n```",
        "| 标记 | 位置 |\n| --- | --- |\n| `light` | 灯塔 |",
        "## 下次再来，湖面会有什么",
        "我想把每一次改动都记下来。等湖对面的树长高了，再回来这里看第一张草图。",
      ].join("\n\n"),
    }),
  );
  const note = await publish(
    await article("evening", "今晚在湖边停了五分钟", {
      category: "@life",
      date: "2026-12-14",
      note: true,
      description: "收工前，给小屋留了一盏灯。",
      content: "把敲了一半的代码推到明天，出去买了杯热茶。回来发现，游戏里的船还在岸边等我。",
      tags: ["生活"],
    }),
  );
  await publish(await article("quiet-hour", "午后的片刻", {
    note: true, category: "短记", description: "放下手里的事，听了一会儿窗外的雨。",
    content: "放下手里的事，听了一会儿窗外的雨。", tags: [],
  }));
  await publish(await article("small-light", "山下亮起了第一盏灯。", {
    note: true, category: "", description: "山下亮起了第一盏灯。",
    content: "山下亮起了**第一盏灯**。", tags: [],
  }));
  const secret = await article("sealed", "尚未发布的内页");
  const db = await database();
  // Fixed UTC time exercises the next calendar day in Shanghai.
  await db.query(`UPDATE content SET first_published='{"zh":"2026-12-15T16:07:00Z"}'
                  WHERE kind='posts' AND slug='quiet-hour'`);
  const root = async (entry, name, text, parent = null) =>
    (
      await db.query(
        "INSERT INTO comments(content_id,locale,author,body,status,parent) VALUES($1,'zh',$2,$3,'published',$4) RETURNING id",
        [entry.id, name, text, parent],
      )
    ).rows[0].id;
  await root(note, "松果", "等你更新下一次散步。");
  await root(project, "阿澄", "离线的时候可以导出 Markdown 吗？");
  if (!preview) for (let i = 0; i < 9; i++) await root(book, "reader", "older-" + i);
  await root(book, "听风", "我想把读过的文章收在小屋的书架上。");
  const parent = await root(
    book,
    "小满",
    "第一盏灯会一直亮着吗？我喜欢每次回来都有一点不同的感觉。",
  );
  await ownerReply(parent, "会的！下次来码头找找看，旁边还多了一块木牌。");
  if (!preview) for (let i = 0; i < 6; i++) await root(book, "reader", "different-" + i, parent);
  const target = { slug, locale: "zh", kind: "posts" };
  assert.equal((await discussion(target)).threads[0].replies[0].owner, true);
  await assert.rejects(
    respond({
      ...target,
      kind: "projects",
      action: "comment",
      parent,
      author: "A",
      body: "crossed",
    }),
  );
  const { PATH, Path, SystemRoot, TEMP, TMP, HOME, DATABASE_URL } = process.env;
  server = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(port)],
    {
      cwd: process.env.WORLD_TEST_BUILD || process.cwd(),
      windowsHide: true,
      stdio: "ignore",
      env: {
        ...inbox?.env,
        PATH: PATH || Path,
        SystemRoot,
        TEMP,
        TMP,
        HOME,
        DATABASE_URL,
        SITE_ORIGIN: origin,
        ADMIN_USERNAME: username,
        ADMIN_PASSWORD: password,
        MEDIA_STORAGE: "local",
        NODE_ENV: "production",
        NEXT_TELEMETRY_DISABLED: "1",
      },
    },
  );
  for (let i = 0; i < 120; i++) {
    if (server.exitCode !== null) throw Error("Local app failed");
    if ((await fetch(origin + "/icon").catch(() => null))?.ok) break;
    await wait(150);
  }
  if (preview) {
    console.log(
      "Ready · fictional content",
      origin + "/zh/reader",
      ...(inbox ? ["http://127.0.0.1:" + (port + 1)] : []),
      origin + "/zh/blog/" + slug,
      origin + "/zh/blog/evening",
      origin + "/projects/" + slug,
      origin + "/admin/posts/" + book.id + "/preview",
      origin + "/admin/projects/" + project.id + "/preview",
    );
    await Promise.race([once(process, "SIGINT"), once(process, "SIGTERM"), once(server, "exit")]);
  } else {
    const { checkReading } = await import("./reading-ui.mjs");
    browser = await chromium.launch({
      channel:
        process.env.WORLD_LAB_CHANNEL || (process.platform === "win32" ? "msedge" : undefined),
    });
    if (process.argv.includes("--owner")) {
      const { checkOwner } = await import("./check-owner.mjs");
      await checkOwner({ browser, origin, inbox, db, username, password });
    } else {
      await checkReaderEntry({ browser, origin, inbox, db });
      await checkReading({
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
      });
    }
    assert.equal(fake.requests.length, 0);
  }
} finally {
  await browser?.close();
  if (server && server.exitCode === null) {
    const done = once(server, "exit");
    server.kill();
    await done;
  }
  await inbox?.stop();
  await stop();
}
