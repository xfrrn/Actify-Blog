// Local, deterministic Chat Completions stand-in. Never used by the deployed web server.
import { createServer } from "node:http";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import { testDatabase } from "./postgres-test.mjs";
import { createContent, updateContent } from "../src/lib/cms-store.ts";
import { emptyTranslation } from "../src/lib/cms-types.ts";
import { initial } from "../src/lib/lake-ai/contract.ts";
import { editStories } from "../src/lib/lake-ai/service.ts";

export const settings = {
  ...initial,
  enabled: true,
  model: "lake-fixture",
  provider: "compatible",
  monthly: 5,
  input: 1,
  output: 3,
};
export function sample(previous = null) {
  return {
    detail: "旧书",
    mark: "bell",
    destination: "indie",
    material: "wood",
    tool: "lens",
    previous,
    zh: {
      title: previous ? "缺席的第七个名字" : "看不懂的借书证",
      npc: "抄书人阿棠",
      request: previous
        ? "上次找回的旧书借阅簿里，有人每周都把第七行擦掉。能用松枝再做一片显字镜吗？"
        : "书库进了水。字还在，我却读不懂这张旧书的借书证。帮我捎根松枝到工坊，做一副能译出旧字的镜框，好吗？",
      item: "松脂译文镜",
      ending: previous
        ? "第七行写着阿棠自己的名字。原来幼年时，她替还不识字的孩子借走了同一本书。"
        : "碑上刻着借书人的姓氏。阿棠终于能把那箱失散的书送到码头，六户人家都来领了。",
      thread: previous ? "那本书里压着一枚没有日期的船票。" : "借书簿第七行，有个刚被擦掉的名字。",
    },
    en: {
      title: previous ? "The missing seventh name" : "A library card in a lost language",
      npc: "Tang the scribe",
      request: previous
        ? "Every week someone erases the seventh entry in the ledger. Could you make another lens out of pine?"
        : "The library flooded. I can still see the letters, but I cannot read this old card. Could you take pine to the workshop and make a lens?",
      item: "Pine reading glass",
      ending: previous
        ? "The seventh name was Tang. As a child, she borrowed the same book for six other children."
        : "The stone reveals the family names. Six families come to the pier and Tang gives them back their lost books.",
      thread: previous
        ? "Someone pressed an undated ferry ticket inside the book."
        : "Someone has rubbed out the seventh name.",
    },
  };
}
export async function fixture() {
  const base = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL;
  if (!base || new URL(base).hostname !== "127.0.0.1") throw Error("Use a loopback test database");
  const db = await testDatabase();
  const key = randomBytes(20).toString("hex");
  const fake = { requests: [], respond: ({ prior }) => sample(prior[0]?.ref) };
  const server = createServer(async (req, res) => {
    if (req.url !== "/v1/chat/completions" || req.headers.authorization !== "Bearer " + key) {
      res.writeHead(401).end();
      return;
    }
    let data = "";
    for await (const chunk of req) data += chunk;
    const body = JSON.parse(data),
      input = JSON.parse(body.messages[1].content);
    fake.requests.push({ body, input });
    const answer = await fake.respond(input);
    if (answer === null) return res.writeHead(503).end();
    res.writeHead(200, { "content-type": "application/json" }).end(
      JSON.stringify({
        choices: [{ message: { content: fake.raw ?? JSON.stringify(answer) } }],
        usage: fake.omitUsage ? undefined : { prompt_tokens: 1050, completion_tokens: 510 },
      }),
    );
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  process.env.SITE_ORIGIN = "http://127.0.0.1:3231";
  delete process.env.LAKE_AI_LOCAL_MODEL;
  process.env.LAKE_AI_MASTER_KEY = randomBytes(32).toString("base64");
  process.env.LAKE_AI_BASE_URL = "http://127.0.0.1:" + server.address().port + "/v1";
  return {
    key,
    fake,
    setup: (opts = {}) =>
      editStories({ action: "configure", settings: { ...settings, ...opts }, version: 0, secret: key }),
    async stop() {
      server.closeAllConnections();
      server.close();
      await db.cleanup();
    },
  };
}
export const change = (c, action, data = {}) =>
  updateContent(c.kind, c.id, { action, version: c.version, ...data });
export async function article(slug, title = "我给旧书做了一副翻译眼镜", extra = {}) {
  const zh = {
    ...emptyTranslation(),
    title,
    date: "2026-12-15",
    category: "@study",
    description: "修复旧书的字迹",
    content: "## 阅读实验\n\n我用松脂打磨镜片，试着把难懂的字翻译出来。<!--hidden-draft-->",
    ...extra,
  };
  return change(await createContent("posts"), "save", { slug, data: { zh } });
}
