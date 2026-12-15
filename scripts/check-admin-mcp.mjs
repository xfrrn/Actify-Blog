import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createAdminBridge } from "./admin-mcp.mjs";
import { randomUUID } from "node:crypto";
import { bottleAction } from "../src/lib/drift/store.ts";

export async function checkAdminBridge({ origin, username, password, image }) {
  assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
  assert.throws(() => createAdminBridge({ origin: "https://example.org" }));
  for (const mode of ["read", "drafts", "manage"]) {
    let logins = 0;
    const { server, logout } = createAdminBridge({
      origin,
      mode,
      inbox: process.env.DATA_DIR,
      credentials: () => {
        logins++;
        return { username, password };
      },
    });
    const client = new Client({ name: "isolated-check", version: "1.0" });
    const [left, right] = InMemoryTransport.createLinkedPair();
    await server.connect(left);
    await client.connect(right);
    const invoke = (name, args = {}) =>
      client.callTool({ name, arguments: args });
    const ok = async (name, args) => {
      const result = await invoke(name, args);
      assert.ok(
        !result.isError,
        name + " failed: " + result.content[0].text.slice(0, 250),
      );
      assert.ok(!result.content[0].text.includes(password));
      return JSON.parse(result.content[0].text);
    };
    const denied = async (name, args) =>
      assert.ok((await invoke(name, args)).isError, name + " must reject");
    try {
      const names = (await client.listTools()).tools.map((t) => t.name);
      assert.equal(names.includes("update_draft"), mode !== "read");
      for (const name of [
        "get_bottle_rules",
        "check_bottle_text",
        "list_bottles",
      ])
        assert.ok(names.includes(name));
      for (const t of [
        "change_status",
        "schedule_post",
        "update_settings",
        "delete_media",
        "moderate_bottle",
        "update_bottle_rules",
        "get_bottle",
      ])
        assert.equal(names.includes(t), mode === "manage");
      assert.equal(logins, 0);
      if (mode !== "manage") continue;
      const [status, list] = await Promise.all([
        ok("status"),
        ok("list_content", { kind: "posts" }),
      ]);
      assert.equal(status.mode, mode);
      assert.ok(list.items.length > 0);
      assert.equal(logins, 1);
      const slug = "mcp-isolated",
        locale = "zh",
        kind = "posts";
      const input = {
        slug,
        locale,
        fields: { title: "本机测试", description: "摘要", content: "原文" },
      };
      const { id, version } = await ok("create_draft", input);
      assert.ok(id);
      assert.equal((await ok("create_draft", input)).created, false);
      const patch = { id, version, locale, fields: { content: "第二版" } };
      const edited = await ok("update_draft", patch);
      await denied("update_draft", patch);
      const en = await ok("update_draft", {
        id,
        version: edited.entry.version,
        locale: "en",
        fields: { title: "English draft" },
      });
      const draft = (await ok("get_content", { kind, id })).entry;
      assert.equal(draft.data.zh.title, input.fields.title);
      assert.equal(draft.data.zh.content, "第二版");
      assert.equal(draft.data.en.title, "English draft");
      assert.equal(draft.published, null);
      assert.ok(
        (await ok("article_history", { id, locale })).history.items.length >= 2,
      );
      const release = {
        id,
        kind,
        version: en.entry.version,
        locale,
        action: "publish",
        confirmSlug: slug,
      };
      const approval = "隔离测试授权";
      const policy = await ok("get_bottle_rules");
      const changeWords = { version: policy.version, add: ["违规样例"] };
      await denied("update_bottle_rules", changeWords);
      assert.equal(
        (await ok("check_bottle_text", { text: "违规样例" })).pass,
        true,
      );
      const revised = await ok("update_bottle_rules", {
        ...changeWords,
        approval,
      });
      await denied("update_bottle_rules", { ...changeWords, approval });
      assert.equal(
        (await ok("check_bottle_text", { text: "违规 · 样例" })).pass,
        false,
      );
      assert.equal((await ok("get_bottle_rules")).stats.blocked, 0);
      await ok("update_bottle_rules", {
        version: revised.version,
        remove: ["违规样例"],
        approval,
      });
      const body = "来自测试星系的湖畔信件";
      const { landed } = await bottleAction("reader:" + randomUUID(), {
        action: "cast",
        shore: "home",
        nonce: randomUUID(),
        locale: "zh",
        body,
        seal: "moon",
      });
      const results = await ok("list_bottles", { status: "live" });
      assert.ok(!JSON.stringify(results).includes(body));
      const letter = results.items.find((x) => x.id === landed);
      assert.ok(letter && !("owner" in letter));
      const ref = { id: letter.id, version: letter.version };
      await denied("get_bottle", ref);
      assert.equal(
        (await ok("get_bottle", { ...ref, approval })).letter.body,
        body,
      );
      const changeState = { ...ref, from: "live", status: "hidden" };
      await denied("moderate_bottle", changeState);
      await denied("moderate_bottle", {
        ...changeState,
        from: "reported",
        approval,
      });
      await ok("moderate_bottle", { ...changeState, approval });
      await denied("moderate_bottle", { ...changeState, approval });
      assert.equal(
        (await ok("list_bottles", { status: "hidden" })).items[0].id,
        letter.id,
      );
      console.log(
        "PASS MCP keyword simulation, optimistic edits, metadata, explicit single-letter access and moderation",
      );
      await denied("change_status", release);
      await denied("change_status", {
        ...release,
        approval,
        confirmSlug: "wrong",
      });
      const published = await ok("change_status", { ...release, approval });
      assert.deepEqual(published.entry.published, ["zh"]);
      const undone = await ok("change_status", {
        ...release,
        approval,
        version: published.entry.version,
        action: "unpublish",
      });
      assert.deepEqual(undone.entry.published, []);
      const plan = {
        id,
        version: undone.entry.version,
        locale,
        action: "schedule",
        approval,
        confirmSlug: slug,
        due: new Date(Date.now() + 86400000).toISOString(),
      };
      const job = await ok("schedule_post", plan);
      await ok("schedule_post", {
        ...plan,
        version: job.entry.version,
        action: "cancel",
      });
      const project = (await ok("create_project")).entry;
      assert.equal(
        (
          await ok("update_project", {
            id: project.id,
            version: project.version,
            slug: "mcp-work",
            fields: { name: "MCP" },
          })
        ).entry.title,
        "MCP",
      );
      const settings = await ok("get_settings");
      const change = {
        version: settings.version,
        patch: { scene: { time: 2 } },
      };
      await denied("update_settings", change);
      await ok("update_settings", { ...change, approval });
      const next = await ok("get_settings");
      assert.equal(next.settings.scene.time, 2);
      assert.deepEqual(next.settings.zh, settings.settings.zh);
      await denied("update_settings", { ...change, approval });
      await writeFile(join(process.env.DATA_DIR, "封面.png"), image);
      await denied("upload_file", { name: "../封面.png" });
      await denied("upload_file", { name: "..\\封面.png" });
      const localUpload = await ok("upload_file", { name: "封面.png" });
      assert.equal(localUpload.media.name, "封面.png");
      const { media } = await ok("upload_image", {
        mime: "image/png",
        name: "bridge.png",
        base64: image.toString("base64"),
      });
      assert.equal(
        (await ok("list_media", { q: "bridge.png" })).items[0].id,
        media.id,
      );
      const remove = { id: media.id, confirmUrl: media.url };
      await denied("delete_media", remove);
      await denied("delete_media", {
        ...remove,
        approval,
        confirmUrl: "/media/wrong.png",
      });
      assert.equal(
        (await ok("delete_media", { ...remove, approval })).deleted,
        true,
      );
      assert.equal(logins, 1);
      console.log(
        "Admin MCP access modes, version checks, bilingual drafts, published snapshots, scheduling, projects, settings, media and approval checks passed.",
      );
    } finally {
      await logout();
      await client.close();
      await server.close();
    }
  }
}
