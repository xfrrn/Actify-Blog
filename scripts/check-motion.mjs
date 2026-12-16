import assert from "node:assert/strict";

// Launched by check-lake-impact-ui --motion with its own temporary local database.
export async function checkMotion(browser, origin, username, password) {
  assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
  const ctx = await browser.newContext({
    baseURL: origin,
    viewport: { width: 1440, height: 928 },
    reducedMotion: "no-preference",
    extraHTTPHeaders: { Origin: origin },
  });
  await ctx.addCookies([{ name: "site-language", value: "zh", url: origin }]);
  const errors = [];
  const page = await ctx.newPage();
  page.setDefaultTimeout(7000);
  page.on("pageerror", (err) => errors.push(err.name));
  await page.addInitScript(() => {
    window.events = [];
    const native = Element.prototype.animate;
    Element.prototype.animate = function (frames, options) {
      if (options?.id) window.events.push(options.id);
      return native.call(this, frames, options);
    };
    document.addEventListener("transitionrun", (e) => {
      if (e.target instanceof HTMLDialogElement && e.propertyName === "opacity" && !e.pseudoElement)
        window.events.push(e.target.open ? "open" : "close");
    });
    if (document.startViewTransition) {
      const start = document.startViewTransition.bind(document);
      document.startViewTransition = (fn) => {
        const kind = document.documentElement.dataset.actifySwap;
        const result = start(fn);
        result.ready.then(
          () => {
            if (
              document.getAnimations().some((a) => a.effect?.pseudoElement?.includes("view-transition"))
            )
              window.events.push(kind);
          },
          () => {},
        );
        return result;
      };
    }
  });
  const el = (selector) => page.locator(selector).first();
  const button = (name) => page.getByRole("button", { name, exact: true }).first();
  const key = (k) => page.keyboard.press(k);
  const until = async (event) => {
    try {
      await page.waitForFunction((type) => window.events.includes(type), event);
    } catch {
      const seen = await page.evaluate(() => Array.from(new Set(window.events)));
      throw Error(`Missing ${event} among [${seen}]`);
    }
  };
  const reset = () =>
    page.evaluate(() => {
      window.events = [];
    });
  const settle = () =>
    page.waitForFunction(() => !document.documentElement.hasAttribute("data-actify-swap"));
  const swap = async (kind, control) => {
    await reset();
    await control.click();
    if (await page.evaluate(() => !!document.startViewTransition)) await until(kind);
    await settle();
  };
  const fits = async () =>
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  const search = "dialog[open] input[type=search]";
  await page.goto("/");
  await el(".world #lake").waitFor();
  await page.waitForTimeout(450);
  await button("湖浪声").click();
  await page.evaluate(() => {
    window.lakeCanvas = document.getElementById("lake");
  });
  await button("Switch to English").click();
  await button("Lake waves").waitFor();
  assert.equal(await button("Lake waves").getAttribute("aria-pressed"), "true");
  await button("切换到中文").click();
  await button("湖浪声").waitFor();
  assert.ok(await page.evaluate(() => window.lakeCanvas === document.getElementById("lake")));
  await button("湖浪声").click();
  await key("Control+k");
  await until("open");
  await el(search).fill("湖");
  await page.waitForTimeout(230);
  // Escape in a non-empty native search input can clear its text first.
  await button("关闭").click();
  await until("close");
  await key("Control+k");
  await page.waitForFunction(() => document.activeElement?.matches("dialog[open] input[type=search]"));
  assert.equal(await el(search).inputValue(), "");
  await key("Escape");
  await button("湖畔场景").click();
  await swap("theme", el("dialog .audio button[aria-label]"));
  await el(".lake.day").waitFor();
  await key("Escape");
  await el('a[href="/#about"]').click();
  await page.waitForFunction(() => location.hash === "#about" && scrollY > 20);
  await page.waitForFunction(
    () => {
      const y = scrollY;
      const stopped = window.lastScroll === y;
      window.lastScroll = y;
      return stopped && document.querySelector("#about").getBoundingClientRect().top < 40;
    },
    undefined,
    { polling: 90 },
  );
  await reset();
  // Activate the link while still scrolled down. Playwright's click would
  // otherwise scroll the header into view before Next handles navigation.
  await el('.lake-nav a[href*="blog"]').evaluate((link) => link.click());
  await until("page-arrival");
  await until("nav-glide");
  await page.waitForFunction(() => scrollY === 0);
  await page.goBack();
  await page.waitForFunction(
    () => location.hash === "#about" && document.querySelector("#about")?.getBoundingClientRect().top < 40,
  );
  // Do not return the browser's scroll promise. Interrupt it while it is still moving.
  await page.evaluate(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
  await page.waitForFunction(() => scrollY > 200 && scrollY < 1200);
  await el('.lake-nav a[href*="blog"]').evaluate((link) => link.click());
  await page.waitForURL(/\/blog$/);
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => scrollY), 0, "interrupted smooth scroll carried into archive");
  console.log("PASS language, live canvas, focus on quick reopen, theme, anchor and page transition");

  assert.equal(
    (
      await ctx.request.post("/api/admin/login", { data: { username, password }, maxRedirects: 0 })
    ).status(),
    200,
  );
  await page.goto("/admin");
  const nav = (section) => el('.studio-nav a[href="/admin/' + section + '"]').click();
  await page.waitForTimeout(450);
  await key("Control+k");
  await until("open");
  await page.waitForTimeout(220);
  await key("Escape");
  await until("close");
  await swap("theme", el(".theme-toggle"));
  await nav("posts");
  await until("page-arrival");
  await el(".shelf-art").waitFor();
  await reset();
  await button("卡片视图").click();
  await until("library");
  await el(".library-cards").waitFor();
  await button("列表视图").click();
  await el(".library-list").waitFor();
  await button("卡片视图").click();
  await el(".library-cards").waitFor();
  await settle();
  await el(".shelf-art").click();
  await el(".cm-content").waitFor();
  await page.evaluate(() => {
    window.editor = document.querySelector(".cm-content");
  });
  await swap("editor", button("分栏"));
  await el(".draft-preview").waitFor();
  await swap("editor", el(".draft-settings"));
  await el(".draft-side").waitFor();
  await swap("editor", button("专注写作"));
  await key("Escape");
  await el(".editing-cabin[data-focus=false]").waitFor();
  await settle();
  assert.ok(await page.evaluate(() => window.editor === document.querySelector(".cm-content")));
  await nav("home");
  await el(".preview-viewport iframe").waitFor();
  const tabs = el(".config-tabs");
  const start = await tabs.boundingBox();
  await reset();
  await page.locator(".home-tab").nth(1).click();
  await until("pane-arrival");
  assert.ok(Math.abs((await tabs.boundingBox()).y - start.y) < 1, "tab bar moved");
  await swap("preview", button("手机"));
  await swap("preview", button("放大预览"));
  await swap("preview", button("退出大图"));
  await swap("settings", el(".switch-edit"));
  await fits();
  console.log(
    "PASS command palette, navigation, list interruption, editor identity, home tabs and devices",
  );

  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await reset();
  await nav("posts");
  await el(".shelf-art").waitFor();
  await button("卡片视图").click();
  await el(".library-cards").waitFor();
  await el(".shelf-art").click();
  await el(".draft-work").waitFor();
  await el(".draft-settings").click();
  await el(".draft-side").waitFor();
  await button("关闭文章设置").click();
  await el(".draft-work").waitFor();
  await fits();
  assert.deepEqual(await page.evaluate(() => window.events), []);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.evaluate(() => {
    document.startViewTransition = undefined;
  });
  await button("预览").click();
  await el(".draft-preview").waitFor();
  await button("写作").click();
  await el(".cm-content").waitFor();
  await fits();
  assert.deepEqual(errors, []);
  console.log("PASS mobile editor, reduced motion and fallback without View Transitions");
  await ctx.close();
}
