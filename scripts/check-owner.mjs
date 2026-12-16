import { ownerPassword } from "../src/lib/owner-password.ts";
import enrollment from "./enroll-owner.cjs";
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
import { createHash, randomBytes } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createAdminBridge } from "./admin-mcp.mjs";

// Disposable fixture + loopback-only SMTP from check-reading. Never log proofs or sessions.
export async function checkOwner({
  browser,
  origin,
  inbox,
  db,
  username,
  password,
}) {
  assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
  const context = () =>
    browser.newContext({
      baseURL: origin,
      extraHTTPHeaders: { Origin: origin },
    });
  const c = await context(),
    second = await context();
  const page = await c.newPage();
  page.setDefaultTimeout(9000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.name));
  await c.route("**/*", (r) =>
    new URL(r.request().url()).origin === origin ? r.continue() : r.abort(),
  );
  const post = (ctx, path, data) =>
    ctx.request.post("/api/admin/" + path, { data });
  const status = async (ctx, path, data, n) =>
    assert.equal((await post(ctx, path, data)).status(), n, path);
  const first = "100000001",
    other = "200000002";
  const people = await db.query(
    `INSERT INTO readers(email,locale,registered_at,registration_pending)
    VALUES ($1,'zh',now(),false),($2,'zh',now(),false),('hidden@example.test','en',null,true) RETURNING id`,
    [first + "@qq.com", other + "@example.test"],
  );
  const [one, two, pending] = people.rows.map((r) => r.id);
  const getCode = async (who, prev) => {
    for (let i = 0; i < 80; i++) {
      const v = inbox.get(who + "@example.test");
      if (v?.length === 8 && v !== prev) return v;
      await wait(60);
    }
    throw Error("No new loopback proof");
  };
  const list = { action: "list", q: "", page: 1, filter: "all" };
  await status(second, "users", list, 401);
  const bind = { purpose: "bind", id: one };
  await status(
    second,
    "access/start",
    { action: bind, username, password },
    401,
  );
  for (const ctx of [c, second])
    await status(ctx, "login", { username, password }, 200);
  await status(
    c,
    "access/start",
    { action: bind, username, password: "wrong" },
    401,
  );
  await status(
    c,
    "access/start",
    { action: { ...bind, id: pending }, username, password },
    409,
  );
  await page.goto("/admin/users");
  const button = (name) => page.getByRole("button", { name, exact: true });
  const find = async (text) => {
    await page.getByLabel("搜索用户").fill(text);
    await button("查询").click();
    await page.waitForFunction(
      () => document.querySelectorAll(".user-line").length === 1,
    );
  };
  assert.ok(!(await page.content()).includes(first + "@qq.com"));
  await find(first);
  await button("绑定管理员").click();
  await page.locator("dialog [name=username]").fill(username);
  await page.locator("dialog [name=password]").fill(password);
  await button("发送验证码").click();
  await page.locator("dialog [name=code]").waitFor();
  const code = await getCode(first);
  await status(second, "access/verify", { action: bind, code }, 400);
  await status(c, "access/verify", { action: { ...bind, id: two }, code }, 400);
  await page.locator("dialog [name=code]").fill(code);
  await button("确认绑定并退出").click();
  await page.waitForURL("**/admin/login");
  assert.equal(await page.locator("input[type=password]").count(), 0);
  await status(second, "login", { username, password }, 401);
  await status(second, "users", list, 401);
  await status(c, "users", list, 401);
  const ordinary = randomBytes(32).toString("hex");
  await db.query(
    "INSERT INTO reader_keys VALUES($1,$2,'session',now()+interval '1 day')",
    [createHash("sha256").update(ordinary).digest("hex"), one],
  );
  await c.addCookies([{ name: "actify-reader", value: ordinary, url: origin }]);
  await page.goto("/zh/reader");
  const studio = page.getByRole("link", { name: "进入管理后台" });
  await studio.waitFor();
  await studio.click();
  await page.waitForURL("**/admin/login");
  await status(c, "users", list, 401);
  const login = { purpose: "login", email: first };
  await status(
    second,
    "access/start",
    { action: { ...login, email: other + "@example.test" } },
    200,
  );
  await status(second, "access/verify", { action: login, code }, 400);
  assert.ok(!inbox.get(other + "@example.test"));
  await page.locator("input[name=email]").fill(first);
  await button("发送验证码").click();
  await page.locator("input[name=code]").waitFor();
  await page.locator("input[name=code]").fill(await getCode(first, code));
  await button("进入后台").click();
  await page.waitForURL("**/admin");
  await page.goto("/admin/users");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("link", { name: "管理 MCP 连接 →" }).click();
  await page.waitForURL("**/admin/mcp");
  await button("新建连接").waitFor();
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
  await status(c, "users", { action: "suspend", id: one }, 409);
  await status(c, "users", { action: "revoke", id: one }, 409);
  const readerToken = randomBytes(32).toString("hex");
  await db.query(
    "INSERT INTO reader_keys VALUES($1,$2,'session',now()+interval '1 day')",
    [createHash("sha256").update(readerToken).digest("hex"), two],
  );
  await status(c, "users", { action: "suspend", id: two }, 200);
  assert.equal(
    (await db.query("SELECT 1 FROM reader_keys WHERE reader_id=$1", [two]))
      .rowCount,
    0,
  );
  await status(
    c,
    "access/start",
    { action: { purpose: "bind", id: two } },
    409,
  );
  await status(c, "users", { action: "resume", id: two }, 200);
  const prev = inbox.get(first + "@example.test");
  const agent = {
    purpose: "agent",
    label: "临时设备",
    scope: "read",
    minutes: 60,
  };
  await button("新建连接").click();
  await page.locator("dialog [name=label]").fill(agent.label);
  await button("发送验证码").click();
  await page.locator("dialog [name=code]").waitFor();
  const proof = await getCode(first, prev);
  await status(
    c,
    "access/verify",
    { action: { ...agent, scope: "manage" }, code: proof },
    400,
  );
  await page.locator("dialog [name=code]").fill(proof);
  await button("确认创建").click();
  const grant = await page.getByLabel("本次密钥").inputValue();
  assert.ok(grant?.length === 64);
  const config = await page.locator("dialog pre").innerText();
  assert.ok(config.includes("env_vars") && !config.includes(grant));
  assert.ok(
    await page
      .locator(".mcp-desk dialog")
      .evaluate((d) => d.scrollWidth <= d.clientWidth + 1),
  );
  await button("关闭").click();
  await button("查看配置").click();
  assert.equal(await page.getByLabel("本次密钥").count(), 0);
  await button("关闭").click();
  const items = async () =>
    (await (await post(c, "mcp", { action: "list" })).json()).items;
  const firstList = await items();
  assert.equal(firstList.length, 1);
  assert.ok(!JSON.stringify(firstList).includes(grant));
  assert.ok(
    Math.abs(firstList[0].expires - firstList[0].created - 3600000) < 1000,
  );
  assert.equal(firstList[0].last, null);
  const headers = { Authorization: "Bearer " + grant };
  assert.equal(
    (await second.request.get("/api/admin/session", { headers })).status(),
    200,
  );
  assert.equal(
    (
      await second.request.post("/api/admin/users", { headers, data: list })
    ).status(),
    403,
  );
  assert.equal(
    (await second.request.get("/api/admin/reader-mail", { headers })).status(),
    403,
  );
  assert.equal(
    (await second.request.post("/api/admin/projects", { headers })).status(),
    403,
  );
  assert.equal(
    (
      await second.request.post("/api/admin/mcp", {
        headers,
        data: { action: "disconnect" },
      })
    ).status(),
    403,
  );
  assert.ok((await items())[0].last);
  await second.addCookies([
    { name: "actify-admin", value: grant, url: origin },
  ]);
  await status(second, "users", list, 401);
  await second.clearCookies();
  await status(second, "access/start", { action: login }, 200);
  const expired = await getCode(first, proof);
  await db.query(
    "UPDATE reader_challenges SET expires=now()-interval '1 second' WHERE purpose='studio:login'",
  );
  await status(second, "access/verify", { action: login, code: expired }, 400);
  const { server, logout } = createAdminBridge({
    origin,
    mode: "manage",
    credentials: async () => ({ username: "actify-agent", password: grant }),
  });
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "local-owner-check", version: "1" });
  await server.connect(b);
  await client.connect(a);
  const answer = await client.callTool({ name: "status", arguments: {} });
  assert.equal(JSON.parse(answer.content[0].text).mode, "read");
  await logout();
  await client.close();
  await server.close();
  const transfer = { purpose: "bind", id: two };
  await status(c, "access/start", { action: transfer }, 200);
  const current = await getCode(first, expired),
    next = await getCode(other);
  await status(c, "access/verify", { action: transfer, code: next }, 400);
  const results = await Promise.all(
    [1, 2].map(() =>
      post(c, "access/verify", { action: transfer, code: next, current }),
    ),
  );
  assert.equal(results.filter((r) => r.ok()).length, 1);
  assert.deepEqual(
    (await db.query("SELECT reader_id,generation FROM studio_owner")).rows,
    [{ reader_id: two, generation: 2 }],
  );
  assert.equal(
    (await second.request.get("/api/admin/session", { headers })).status(),
    401,
  );
  await status(c, "users", list, 401);
  await status(c, "login", { username, password }, 401);
  const signed = { purpose: "login", email: other + "@example.test" };
  await status(c, "access/start", { action: signed }, 200);
  const valid = await getCode(other, next);
  const wrong = valid === "00000000" ? "11111111" : "00000000";
  for (let i = 0; i < 5; i++)
    await status(c, "access/verify", { action: signed, code: wrong }, 400);
  await status(c, "access/verify", { action: signed, code: valid }, 400);
  await status(c, "access/start", { action: signed }, 200);
  const newCode = await getCode(other, valid);
  await status(c, "access/verify", { action: signed, code: newCode }, 200);
  await status(c, "access/verify", { action: signed, code: newCode }, 400);
  await status(c, "access/start", { action: signed }, 429);
  async function issueGrant(scope) {
    const previous = inbox.get(other + "@example.test");
    const action = { ...agent, scope, label: scope, minutes: 15 };
    await status(c, "access/start", { action }, 200);
    const code = await getCode(other, previous);
    const response = await post(c, "access/verify", { action, code });
    assert.equal(response.status(), 200);
    const { id, grant } = await response.json();
    const headers = { Authorization: "Bearer " + grant };
    return {
      id,
      headers,
      check: async () =>
        (await second.request.get("/api/admin/session", { headers })).status(),
    };
  }
  const draft = await issueGrant("drafts");
  const full = await issueGrant("manage");
  assert.equal((await items()).length, 2);
  assert.equal(await draft.check(), 200);
  assert.equal(await full.check(), 200);
  const project = await second.request.post("/api/admin/projects", {
    headers: draft.headers,
  });
  assert.equal(project.status(), 201);
  const row = await project.json();
  assert.equal(
    (
      await second.request.patch("/api/admin/projects/" + row.id, {
        headers: draft.headers,
        data: { version: row.version, action: "publish" },
      })
    ).status(),
    403,
  );
  await db.query("UPDATE sessions SET expires=0 WHERE grant_id=$1", [full.id]);
  assert.equal(await full.check(), 401);
  assert.equal((await items()).length, 1);
  await page.goto("/admin/mcp");
  page.once("dialog", (d) => d.accept());
  await button("撤销").click();
  await page.getByText("暂无有效密钥").waitFor();
  assert.equal(await draft.check(), 401);
  await status(c, "mcp", { action: "disconnect" }, 200);
  assert.equal(
    (await (await c.request.get("/api/reader")).json()).profile.studio,
    false,
  );
  // Start another initial-enrollment scenario in the disposable test DB.
  await db.query(
    "UPDATE studio_owner SET reader_id=NULL,generation=0 WHERE id=1",
  );
  const mail = "owner@foxmail.com";
  const secret = randomBytes(18).toString("hex") + ".";
  const verifier = await ownerPassword(secret);
  const conn = await db.connect();
  try {
    await enrollment.enrollOwner(conn, mail, verifier);
    await assert.rejects(
      enrollment.enrollOwner(conn, "other@example.test", verifier),
    );
  } finally {
    conn.release();
  }
  const pendingOwner = async () =>
    (
      await db.query(
        "SELECT registration_pending AS pending FROM readers WHERE email=$1",
        [mail],
      )
    ).rows[0].pending;
  assert.equal(await pendingOwner(), true);
  await status(c, "users", list, 401);
  const address = { purpose: "login", email: mail };
  await status(c, "access/start", { action: address }, 401);
  await status(
    c,
    "access/start",
    { action: address, password: secret.slice(0, -1) },
    401,
  );
  await status(
    c,
    "access/start",
    { action: { ...address, email: "wrong@example.test" }, password: secret },
    401,
  );
  assert.ok(!inbox.get("owner@example.test"));
  await page.goto("/admin/login");
  await page.locator("input[name=email]").fill(mail);
  await page.locator("input[name=password]").fill(secret);
  await button("发送验证码").click();
  await page.locator("input[name=code]").waitFor();
  assert.equal(await pendingOwner(), true);
  await page.locator("input[name=code]").fill(await getCode("owner"));
  await button("进入后台").click();
  await page.waitForURL("**/admin");
  assert.equal(await pendingOwner(), false);
  await status(c, "users", list, 200);
  assert.equal(errors.length, 0);
  console.log(
    "PASS owner binding, QQ login, desktop/mobile UI, old sessions, single-use OTP, throttling, suspension, MCP, atomic transfer, multi-domain owner, password and email verification",
  );
  await c.close();
  await second.close();
}
