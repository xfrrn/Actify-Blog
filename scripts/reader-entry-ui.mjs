import assert from "node:assert/strict";
import { join } from "node:path";

// Same-origin browser flows only. The fixture never reaches a real SMTP service.
export async function checkReaderEntry({ browser, origin, inbox, db }) {
  const context = await browser.newContext({
    baseURL: origin,
    viewport: { width: 1280, height: 830 },
    extraHTTPHeaders: { Origin: origin },
    reducedMotion: "reduce",
  });
  context.setDefaultTimeout(9000);
  const errors = [];
  let gets = 0;
  await context.route("**/*", (r) => {
    const url = new URL(r.request().url());
    if (url.origin !== origin) return r.abort();
    if (url.pathname === "/api/reader" && r.request().method() === "GET") gets++;
    return r.continue();
  });
  const p = await context.newPage();
  const capture = async (page, name) => {
    if (!process.env.WORLD_SHOTS || (await page.locator(".reader-signin").count())) return;
    await page.screenshot({ path: join(process.env.WORLD_SHOTS, name + ".png") });
  };
  p.on("pageerror", (error) => errors.push(error.name));
  const nav = p.locator(".reader-entry-nav");
  const dialog = p.locator('dialog[data-lake-panel="reader"][open]');
  const signed = (page, state) =>
    page.locator('.reader-entry-nav[data-signed="' + state + '"]').waitFor();
  const email = "lantern@example.test";
  const verify = async (address) => {
    await dialog.locator("input[name=email]").fill(address);
    await dialog.getByRole("button", { name: "发送验证码" }).click();
    const code = dialog.locator("input[name=code]");
    await code.waitFor();
    if (address === email) {
      await code.fill("13");
      await p.keyboard.press("Escape");
      await dialog.waitFor({ state: "detached" });
      await p.locator(".reader-entry-comment").click();
      await code.waitFor();
      assert.equal(await code.inputValue(), "");
      assert.ok(await dialog.getByRole("button", { name: /重新发送/ }).isDisabled());
      assert.ok(
        await p.evaluate(
          () =>
            ![localStorage, sessionStorage].some((store) =>
              JSON.stringify(store).includes("@example.test"),
            ),
        ),
      );
    }
    const value = inbox.get(email);
    assert.ok(value && /^\d{6}$/.test(value), "Local delivery");
    await code.fill(value);
    await dialog.getByRole("button", { name: "验证并登录" }).click();
    await dialog.waitFor({ state: "hidden" });
    await signed(p, true);
    await p.getByText("已登录读者账号").waitFor();
  };
  const fit = async () => {
    const result = await p.evaluate(() => {
      const rect = (s) => document.querySelector(s).getBoundingClientRect();
      const box = document.querySelector("dialog[open]");
      const header = [".logo", ".lake-nav", ".bar .actions"].map(rect).filter((r) => r.width > 0);
      return (
        document.documentElement.scrollWidth <= innerWidth + 1 &&
        header.every(
          (r, i) =>
            r.left >= 0 && r.right <= innerWidth + 1 && (!i || r.left >= header[i - 1].right - 1),
        ) &&
        (!box || box.scrollWidth <= box.clientWidth + 1)
      );
    });
    assert.ok(result, "Header and reader dialog fit at " + p.viewportSize().width);
  };
  try {
    await context.addCookies([{ name: "site-language", value: "zh", url: origin }]);
    await p.goto("/");
    await nav.waitFor();
    for (const width of [320, 375, 390, 768, 801, 950, 1024, 1440]) {
      await p.setViewportSize({ width, height: 800 });
      await fit();
    }
    assert.equal(gets, 0, "No account lookup for anonymous homepage");
    await nav.click();
    await dialog.locator("input[name=email]").waitFor();
    await p.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    const path = "/zh/blog/night-shift#comments";
    await p.goto(path);
    const draft = p.locator("#comments > form textarea");
    const nick = p.locator("#comments > form input[name=author]");
    await draft.fill("还没写完的评论");
    await nick.fill("秋叶");
    await p.locator(".reader-entry-comment").click();
    const beforeVerification = await p.evaluate(() => scrollY);
    await verify(email);
    assert.equal(p.url(), origin + path);
    assert.ok(
      Math.abs((await p.evaluate(() => scrollY)) - beforeVerification) < 5,
      "Reading position",
    );
    assert.equal(await draft.inputValue(), "还没写完的评论");
    assert.equal(await nick.inputValue(), "秋叶");
    assert.ok(!(await p.locator("body").innerText()).includes(email));
    const bookmark = p.locator(".read-commands button[aria-pressed]");
    await bookmark.click();
    await p.locator('.read-commands button[aria-pressed="true"]').waitFor();
    await nav.click();
    await dialog.getByText("la***@example.test").waitFor();
    await capture(p, "reader-signed-panel");
    await dialog.getByRole("button", { name: "我的书架" }).click();
    await p
      .locator('dialog[data-lake-panel="saved"] .hit')
      .filter({ hasText: "一座会生长的小岛" })
      .waitFor();
    await p.keyboard.press("Escape");
    const tab = await context.newPage();
    await tab.goto("/zh/reader");
    await signed(tab, true);
    assert.equal(await tab.locator("input[name=subscribe]").isChecked(), false);
    await capture(tab, "reader-signed");
    await tab.locator(".reader-entry-nav").click();
    assert.ok(
      await tab.locator(".reader-links button").evaluate((el) => el === document.activeElement),
    );
    await tab.locator(".reader-options input[name=topic]").fill("独立开发");
    await tab.getByRole("button", { name: "确认订阅偏好" }).click();
    await tab.getByText("订阅偏好已更新").waitFor();
    await tab.reload();
    assert.equal(await tab.locator(".reader-options input[name=topic]").inputValue(), "独立开发");
    assert.equal(await tab.locator("input[name=subscribe]").isChecked(), false);
    await tab.getByRole("button", { name: "退出登录" }).click();
    await signed(tab, false);
    await signed(p, false);
    await p.locator('.read-commands button[aria-pressed="false"]').waitFor();
    assert.equal(await draft.inputValue(), "还没写完的评论");
    console.log(
      "PASS homepage, anonymous request count, desktop registration, same-page draft, bookmarks and cross-tab logout",
    );
    await p.setViewportSize({ width: 320, height: 690 });
    await p.goto("/zh/blog/evening");
    await p.locator(".bar .mobile").click();
    await p.locator(".reader-entry-map").click();
    await dialog.locator("input[name=email]").waitFor();
    await fit();
    await verify("LANTERN@example.test");
    await signed(tab, true);
    assert.equal((await db.query("SELECT id FROM readers WHERE email=$1", [email])).rowCount, 1);
    await p.goto("/zh/blog/night-shift");
    await signed(p, true);
    await p.locator('.read-commands button[aria-pressed="true"]').waitFor();
    await nav.click();
    await dialog.getByRole("button", { name: "退出登录" }).click();
    await dialog.locator("input[name=email]").waitFor();
    await signed(tab, false);
    await tab.close();
    await p.keyboard.press("Escape");
    await p.goto("/projects/night-shift");
    await p.route("**/api/reader", (r) => r.fulfill({ status: 503 }), { times: 1 });
    await p.locator(".reader-entry-comment").click();
    await dialog.getByRole("button", { name: "重试" }).click();
    await dialog.locator("input[name=email]").waitFor();
    await p.keyboard.press("Escape");
    await p.route("**/api/reader", (r) => r.fulfill({ json: { enabled: false, profile: null } }));
    await p.goto("/zh/reader");
    await p.getByText(/邮箱登录暂未开放/).waitFor();
    assert.equal(await p.locator(".reader-signin").count(), 0);
    await p.unroute("**/api/reader");
    await context.addCookies([{ name: "site-language", value: "en", url: origin }]);
    await p.goto("/reader");
    await p.locator(".reader-signin input[name=email]").waitFor();
    await nav.click();
    assert.equal(await p.locator("dialog[open]").count(), 0);
    assert.equal(await p.locator(".reader-signin").count(), 1);
    await fit();
    await p.goto("/");
    for (const width of [320, 375, 390, 801, 951, 1024, 1280, 320]) {
      await p.setViewportSize({ width, height: 800 });
      await fit();
    }
    await nav.click();
    await dialog.getByText("Sign in or register").waitFor();
    await fit();
    assert.deepEqual(errors, []);
    console.log(
      "PASS mobile menu, repeat login, note, project, retry, mail disabled, English and 320-1440px widths",
    );
  } finally {
    await context.close();
  }
}
