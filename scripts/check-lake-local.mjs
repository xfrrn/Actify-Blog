// Run against scripts/lake-local.mjs only. Human inspection and release are separate steps.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { join } from "node:path";
import { episode } from "../src/lib/lake-ai/contract.ts";
const port = Number(process.argv[2] || 3232);
assert.ok(Number.isInteger(port) && port >= 1024 && port < 65536);
const origin = "http://127.0.0.1:" + port;
const title = "PDF 换行把一个词拆成了两半";
const br = await chromium.launch({
  channel: process.env.WORLD_LAB_CHANNEL || (process.platform === "win32" ? "msedge" : undefined),
});
try {
  const ctx = await br.newContext({
    baseURL: origin,
    viewport: { width: 1400, height: 925 },
    extraHTTPHeaders: { Origin: origin },
  });
  const publicRows = async () =>
    (await ctx.request.get("/api/world?lang=zh", { maxRedirects: 0 })).json();
  assert.ok((await publicRows()).some((e) => e.slug === "split-words" && e.title === title));
  const auth = await ctx.request.post("/api/admin/login", {
    data: { username: process.env.ADMIN_USERNAME, password: process.env.ADMIN_PASSWORD },
    maxRedirects: 0,
  });
  assert.ok(auth.ok(), "Check isolated preview login");
  const get = async () => (await ctx.request.get("/api/admin/lake", { maxRedirects: 0 })).json();
  const status = await get();
  assert.ok(status.local && status.localModel && status.settings.model === status.localModel);
  assert.ok(status.settings.review && status.settings.enabled && status.settings.auto);
  assert.equal(status.spent + status.held, 0);
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (err) => errors.push(err.name));
  p.setDefaultTimeout(8500);
  await p.goto("/admin/lake");
  await p.getByText("使用本机算力", { exact: false }).first().waitFor();
  const shot = async (name) => {
    if (process.env.WORLD_SHOTS)
      await p.screenshot({
        path: join(process.env.WORLD_SHOTS, "local-" + name + ".png"),
        fullPage: true,
      });
  };
  await p.getByRole("button", { name: "生成设置" }).click();
  assert.ok(
    await p.getByText("先由我审核", { exact: true }).locator("..").getByRole("checkbox").isDisabled(),
  );
  assert.equal(await p.getByText("API Key", { exact: true }).count(), 0);
  await shot("settings");
  await p.getByRole("button", { name: "取消", exact: true }).click();
  const map = await publicRows();
  console.log("Requests", status.localRequests, "live", map.filter((e) => e.legend).length);
  for (const j of status.jobs.filter((j) => j.current && j.id <= 3)) {
    console.log(j.id, j.status, j.message);
    if (!j.result) continue;
    const r = episode.parse(j.result);
    assert.notEqual(r.destination, j.zone);
    if (j.status !== "live") assert.ok(!JSON.stringify(map).includes(j.ref));
    const row = p.locator(".tale-job").filter({ hasText: "原作 · " + j.title });
    await row.locator("summary").click();
    await row.getByText(r.zh.request, { exact: true }).waitFor();
    await shot("story-" + j.id);
    // Print only the sample story, never configuration, prompts, identifiers or credentials.
    console.log(
      [r.destination, r.material, r.tool, r.previous ? "sequel" : "independent"].join(" "),
      r.zh.title,
    );
    console.log(
      r.zh.npc,
      r.zh.request,
      r.zh.item,
      r.zh.discovery,
      r.zh.question,
      r.zh.answer,
      "/",
      r.zh.other,
      r.zh.ending,
      r.zh.thread,
    );
    console.log(r.en.request, r.en.discovery, r.en.question, r.en.answer, "/", r.en.other, r.en.ending);
    await row.locator("summary").click();
  }
  const accept = process.argv[3];
  if (accept?.startsWith("--revise=")) {
    const { id, title: expected, changes } = JSON.parse(accept.slice(9));
    const job = status.jobs.find(
      (j) =>
        j.id === id &&
        j.id <= 3 &&
        j.current &&
        j.status === "review" &&
        j.result?.zh.title === expected,
    );
    assert.ok(job && status.total <= 3, "Only correct the inspected local sample");
    const row = p.locator(".tale-job").filter({ hasText: "原作 · " + job.title });
    await row.locator("summary").click();
    for (const locale of ["zh", "en"]) {
      if (!changes[locale]) continue;
      if (locale === "en") await row.getByText("English", { exact: true }).click();
      await row.getByRole("button", { name: locale === "en" ? "修订英文" : "修订中文" }).click();
      for (const [key, value] of Object.entries(changes[locale])) {
        assert.ok(["title", "request", "ending", "npc", "thread"].includes(key));
        await row.locator("textarea[name=" + key + "]").fill(value);
      }
      await shot("revision-" + id + "-" + locale);
      const saved = p.waitForResponse(
        (r) => r.url().endsWith("/api/admin/lake") && r.request().method() === "POST",
      );
      await row.getByRole("button", { name: "保存修订" }).click();
      assert.ok((await saved).ok());
      await row.locator(".tale-revision").waitFor({ state: "detached" });
      const after = await get();
      const fresh = after.jobs.find((j) => j.id === id);
      assert.equal(fresh.status, "review");
      assert.equal(fresh.ref, job.ref);
      assert.deepEqual(fresh.result[locale], { ...job.result[locale], ...changes[locale] });
    }
    console.log("PASS reviewed sample corrected, still awaiting approval", id);
  } else if (accept?.startsWith("--retry=")) {
    const id = Number(accept.slice(8));
    const job = status.jobs.find((j) => j.id === id && j.id <= 3 && j.current && j.status === "failed");
    assert.ok(job && status.total <= 3, "Only retry failed local samples");
    const row = p.locator(".tale-job").filter({ hasText: "原作 · " + job.title });
    await row.locator("summary").click();
    p.once("dialog", (dialog) => dialog.accept());
    await row.getByRole("button", { name: "重新生成" }).click();
    await p.getByText("已更新任务。", { exact: true }).waitFor();
    console.log("Requeued the failed local sample", id);
  } else if (accept) {
    const first = status.jobs.find(
      (j) => j.id === 1 && j.title === title && j.current && j.status === "review",
    );
    assert.ok(
      first && first.result && first.result.zh.title === accept && status.total === 1,
      "Only the reviewed first local sample can be accepted",
    );
    const row = p.locator(".tale-job").filter({ hasText: "原作 · " + title });
    p.once("dialog", (dialog) => dialog.accept());
    await row.locator("summary").click();
    await row.getByRole("button", { name: "审核通过并入湖" }).click();
    await row.getByText("已入湖", { exact: true }).waitFor();
    assert.ok((await publicRows()).some((e) => e.slug === "split-words" && e.legend?.ref === first.ref));
    console.log("PASS local sample approved and playable");
  }
  assert.deepEqual(errors, []);
} finally {
  await br.close();
}
