// Disposable local authoring lab. Only the model file is reused across sessions.
// No production catalog, cloud endpoint or remote provider credentials are needed.
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { realpath, stat } from "node:fs/promises";
import { createServer } from "node:net";
import { basename } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { testDatabase } from "./postgres-test.mjs";
import { initial } from "../src/lib/lake-ai/contract.ts";
import { desk, editStories } from "../src/lib/lake-ai/service.ts";
import { createContent, updateContent } from "../src/lib/cms-store.ts";
import { emptyTranslation } from "../src/lib/cms-types.ts";

const env = process.env;
const host = "127.0.0.1";
const port = Number(process.argv[2] || 3232);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error("Use an unprivileged port");
if (!env.TEST_DATABASE_URL || new URL(env.TEST_DATABASE_URL).hostname !== host)
  throw Error("Set a dedicated loopback TEST_DATABASE_URL with CREATEDB");
if (!env.ADMIN_USERNAME || !env.ADMIN_PASSWORD || env.ADMIN_PASSWORD.length < 12)
  throw Error("Provide local-only preview login settings");
if (!env.LAKE_LLAMA_SERVER || !env.LAKE_MODEL_FILE)
  throw Error("Set LAKE_LLAMA_SERVER and LAKE_MODEL_FILE");
const exe = await realpath(env.LAKE_LLAMA_SERVER),
  file = await realpath(env.LAKE_MODEL_FILE);
if (!(await stat(exe)).isFile() || !(await stat(file)).isFile() || !file.endsWith(".gguf"))
  throw Error("Invalid model or executable");
const model = basename(file, ".gguf");
const origin = `http://${host}:${port}`;
const build = env.WORLD_TEST_BUILD || process.cwd();
await stat(build + "/.next/BUILD_ID");

async function freePort(n = 0) {
  const server = createServer();
  server.listen(n, host);
  await once(server, "listening");
  const picked = server.address().port;
  await new Promise((resolve) => server.close(resolve));
  return picked;
}
await freePort(port);
const inferencePort = await freePort();
if (inferencePort === port) throw Error("Retry with another port");
const base = `http://${host}:${inferencePort}`;
const token = randomBytes(32).toString("hex");
const vault = randomBytes(32).toString("base64");
const common = {
  PATH: env.PATH || env.Path,
  SystemRoot: env.SystemRoot,
  TEMP: env.TEMP,
  TMP: env.TMP,
  HOME: env.HOME,
};
const shutdown = Promise.withResolvers();
let stopping = false;
shutdown.promise.then(() => {
  stopping = true;
});
const children = [];
process.once("SIGINT", () => shutdown.resolve("stopped"));
process.once("SIGTERM", () => shutdown.resolve("stopped"));
function run(name, program, args, options) {
  const p = spawn(program, args, { stdio: "ignore", windowsHide: true, ...options });
  children.push(p);
  p.on("error", () => shutdown.resolve(name + " launch error"));
  p.on("exit", () => shutdown.resolve(name + " exited"));
  return p;
}
async function ready(p, url) {
  for (let i = 0; i < 200; i++) {
    if (p.exitCode !== null || p.signalCode) throw Error("Local service exited during startup");
    if ((await fetch(url, { signal: AbortSignal.timeout(1200) }).catch(() => null))?.ok) return;
    await wait(250);
  }
  throw Error("Loopback service startup timed out");
}

// Fictional posts, including an explicit follow-up and an unrelated one.
// Nothing is automatically approved just because it passes the JSON grammar.
const examples = [
  [
    "split-words",
    "PDF 换行把一个词拆成了两半",
    "我做了一个划词翻译工具，却总是漏掉右栏开头的半个单词。",
    "在图书馆读一本旧航海手册时，我选中灯塔这个单词，却只查到“光”。原来灯与塔分在两行，中间还多了一道短横。\n\n我在纸上画了两个蓝色半圆，沿着短横把两行对齐。两个半圆合成一轮蓝月时，才看清完整的词。我把这个办法用在了划词翻译里。",
    "@study",
    ["PDF", "翻译"],
    "旧航海手册",
    1,
  ],
  [
    "margin-notes",
    "旧航海手册的第二页，页边也有一行字",
    "上次找回了被拆开的单词，这次找回了一条被忽略的批注。",
    "上回我用两个蓝色半圆拼出了灯塔。今天我又翻到同一本旧手册的下一页，发现蓝色月亮旁有一条手写的批注。正文能复制出来，那一行却被扫描软件裁掉了。\n\n我对齐页角的三颗红点，重新扫描，才看清那行字是在提醒晚归的船留意回潮。",
    "@study",
    ["PDF", "翻译"],
    "旧航海手册",
    2,
  ],
  [
    "after-rain",
    "我在雨后录了三次鸟鸣",
    "想给我的小网站留一段窗外的声音。",
    "清晨我把录音机放到窗边，第一段录成了风，第二段全是水滴。我用一片大叶子挡住了屋檐落下的雨。第三次终于听见一只小鸟先短短叫两声，再拖一个长音。傍晚再去，隔岸也响起了同样的三声。",
    "@life",
    ["声音", "自然"],
    "",
    0,
  ],
];
async function publishExample(index) {
  const [slug, title, description, content, category, tags, series, chapter] = examples[index];
  const zh = {
    ...emptyTranslation(),
    date: "2026-12-15",
    title,
    description,
    content,
    category,
    tags,
    series,
    chapter,
  };
  const post = await createContent("posts");
  const draft = await updateContent("posts", post.id, {
    action: "save",
    version: post.version,
    slug,
    data: { zh },
  });
  await updateContent("posts", post.id, { action: "publish", version: draft.version, locale: "zh" });
  console.log("Local sample published", index + 1, title);
}

const db = await testDatabase();
try {
  const options = {
    DATABASE_URL: env.DATABASE_URL,
    SITE_ORIGIN: origin,
    LAKE_AI_BASE_URL: base + "/v1",
    LAKE_AI_MASTER_KEY: vault,
    LAKE_AI_LOCAL_MODEL: model,
  };
  Object.assign(env, options);
  const llm = run(
    "llama-server",
    exe,
    [
      "--model",
      file,
      "--alias",
      model,
      "--host",
      host,
      "--port",
      String(inferencePort),
      "--offline",
      "--no-webui",
      "--ctx-size",
      "16384",
      "--parallel",
      "1",
      "--threads",
      "6",
      "--flash-attn",
      "on",
      "--cache-type-k",
      "q8_0",
      "--cache-type-v",
      "q8_0",
      "--sleep-idle-seconds",
      "120",
    ],
    { env: { ...common, LLAMA_API_KEY: token } },
  );
  await ready(llm, base + "/health");
  const endpoint = base + "/v1/models";
  if ((await fetch(endpoint)).status !== 401) throw Error("Local model requires authentication");
  const models = await fetch(endpoint, { headers: { Authorization: "Bearer " + token } });
  if (!models.ok || !(await models.json()).data.some((r) => r.id === model))
    throw Error("Check the local model alias");
  console.log("Authenticated loopback model ready", model);
  await editStories({
    action: "configure",
    version: 0,
    settings: { ...initial, enabled: true, auto: true, review: true, provider: "compatible", model },
    secret: token,
  });
  const app = run(
    "Next.js",
    process.execPath,
    ["node_modules/next/dist/bin/next", "start", "-H", host, "-p", String(port)],
    {
      cwd: build,
      env: {
        ...common,
        ...options,
        ADMIN_USERNAME: env.ADMIN_USERNAME,
        ADMIN_PASSWORD: env.ADMIN_PASSWORD,
        NODE_ENV: "production",
        MEDIA_STORAGE: "local",
        NEXT_TELEMETRY_DISABLED: "1",
      },
    },
  );
  await ready(app, origin + "/icon");
  console.log("Local review", origin + "/admin/lake", origin + "/zh/world");
  await publishExample(0);
  let more = false,
    state = "";
  while (!stopping) {
    await wait(2000);
    if (stopping) break;
    const { jobs } = await desk();
    const statuses = jobs.map((j) => j.id + " " + j.status).join(", ");
    if (statuses !== state) console.log(new Date().toISOString(), statuses);
    state = statuses;
    if (!more && jobs.some((j) => j.title === examples[0][1] && j.current && j.status === "live")) {
      more = true;
      await publishExample(1);
      await publishExample(2);
    }
    if (more && jobs.length >= 3 && !jobs.some((j) => j.status === "queued" || j.status === "working"))
      break;
  }
  console.log(await shutdown.promise);
} finally {
  for (const p of children.reverse()) {
    if (p.exitCode === null && !p.signalCode && p.pid) {
      const exit = once(p, "exit").catch(() => {});
      p.kill();
      await Promise.race([exit, wait(5000, undefined, { ref: false })]);
    }
  }
  await db.cleanup();
}
