import assert from "node:assert/strict";

// Run only against check-lake-impact-ui's disposable local site.
export async function checkAppearance(browser, origin, username, password, draftId) {
  assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
  const desktop = { width: 1360, height: 900 };
  const ctx = await browser.newContext({
    baseURL: origin,
    viewport: desktop,
    colorScheme: "dark",
    reducedMotion: "reduce",
    extraHTTPHeaders: { Origin: origin },
  });
  await ctx.addCookies([{ name: "site-language", value: "zh", url: origin }]);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" && /hydration|#418|#423/.test(m.text())) errors.push(m.text());
  });
  page.setDefaultTimeout(6500);
  const el = (s) => page.locator(s);
  const button = (name) => page.getByRole("button", { name, exact: true });
  const mode = (name) =>
    el(
      'html[data-lake-theme="' + name + '"] .lake.' + (name === "dark" ? "dark" : "day"),
    ).waitFor();
  const fontsReady = () =>
    page.evaluate(async () => {
      document.body.getBoundingClientRect();
      await document.fonts.ready;
    });
  const type = async (selector, size, weight) => {
    await fontsReady();
    const style = await el(selector)
      .first()
      .evaluate((node) => {
        const s = getComputedStyle(node);
        return [s.fontSize, s.fontWeight, s.fontFamily];
      });
    assert.equal(style[0], size + "px", selector + " size " + style[0]);
    if (weight) assert.equal(style[1], String(weight), selector + " weight " + style[1]);
    assert.match(style[2], /Nunito Sans/);
  };
  const shot = async (name) => {
    if (!process.env.WORLD_SHOTS) return;
    await page.waitForTimeout(320);
    await page.screenshot({ path: process.env.WORLD_SHOTS + "/" + name + ".png" });
  };
  await page.goto("/");
  await mode("light");
  await type(".journal .story h3", 21, 550);
  await type(".journal .story p", 16);
  const fonts = await page.evaluate(() => {
    const assets = performance.getEntriesByType("resource").filter((r) => /\.woff2/.test(r.name));
    return {
      count: assets.length,
      bytes: assets.reduce((n, r) => n + r.encodedBodySize, 0),
      local: assets.every((r) => new URL(r.name).origin === location.origin),
      families: [
        ...new Set([...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family)),
      ],
    };
  });
  console.log("Fresh home fonts", fonts);
  assert.ok(fonts.local);
  assert.ok(fonts.families.some((f) => f.includes("Nunito Sans")));
  assert.ok(fonts.families.some((f) => f.includes("Lake SC")));
  await shot("home-light");
  const canvas = await el("#lake").elementHandle();
  await button("切换到深色").click();
  await mode("dark");
  assert.ok(await canvas.evaluate((node) => node === document.querySelector("#lake")));
  await shot("home-dark");
  await page.reload();
  await mode("dark");
  await button("湖畔场景").click();
  await button("跟随系统").click();
  await page.emulateMedia({ colorScheme: "light" });
  await mode("light");
  await shot("settings");
  await page.keyboard.press("Escape");
  await page.goto("/zh/blog/letters-1");
  await mode("light");
  await el(".reading").waitFor();
  await type(".reading h1", 34, 570);
  await type(".reading [data-prose] p", 18);
  const sectionSize = await el(".reading [data-prose] h2")
    .first()
    .evaluate((node) => parseFloat(getComputedStyle(node).fontSize));
  assert.ok(sectionSize > 23 && sectionSize < 26, "Article section heading: " + sectionSize);
  await shot("article-light");
  await page.setViewportSize({ width: 390, height: 844 });
  await type(".reading h1", 28, 570);
  await type(".reading [data-prose] p", 17);
  await shot("article-phone");
  await page.setViewportSize(desktop);
  await page.emulateMedia({ colorScheme: "dark" });
  await mode("dark");
  await shot("article-dark");
  await button("切换到浅色").click();
  await mode("light");
  await page.goto("/projects/lake-lens");
  await mode("light");
  await el(".reading").waitFor();
  await shot("project-light");
  await page.goto("/zh/blog/sunset-note");
  await el(".reading").waitFor();
  await shot("note-light");
  await page.goto("/");
  for (const language of ["zh", "en"]) {
    await ctx.addCookies([{ name: "site-language", value: language, url: origin }]);
    await page.reload();
    await mode("light");
    await fontsReady();
    for (const width of [
      1024, 951, 910, 856, 855, 832, 801, 768, 480, 461, 430, 406, 390, 386, 361, 360, 320,
    ]) {
      await page.setViewportSize({ width, height: 844 });
      const fits = await el(".bar").evaluate((bar) => {
        const logo = bar.querySelector(".logo").getBoundingClientRect();
        const actions = bar.querySelector(".actions").getBoundingClientRect();
        const nav = bar.querySelector(".lake-nav");
        const title = bar.querySelector(".logo span");
        if (title && title.scrollWidth > title.clientWidth)
          throw Error("wordmark clipped at " + innerWidth + " in " + document.documentElement.lang);
        return [
          document.documentElement.scrollWidth,
          Math.round(logo.width),
          Math.round(actions.right),
          nav.scrollWidth - nav.clientWidth,
        ];
      });
      if (width === 390 && language === "zh") {
        await type(".journal .story p", 15);
        await type(".journal .story .byline", 13);
        await shot("mobile-light");
        await el(".journal").evaluate((e) => e.scrollIntoView({ behavior: "instant" }));
        await shot("feed-phone");
        await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
        await el(".appearance-toggle").click();
        await mode("dark");
        await shot("mobile-dark");
        await el(".appearance-toggle").click();
        await mode("light");
        await el(".reader-entry-nav").click();
        await shot("mobile-reader");
        await page.keyboard.press("Escape");
      }
      assert.ok(fits[0] <= width && fits[2] <= width && fits[3] <= 1 && fits[1] > 60);
    }
  }
  await ctx.addCookies([{ name: "site-language", value: "zh", url: origin }]);
  await page.setViewportSize(desktop);
  await page.evaluate(() => {
    localStorage.removeItem("actify:appearance");
    localStorage.setItem("actify:lake:v1", JSON.stringify({ light: false, time: 1, paused: true }));
  });
  await page.reload();
  await mode("dark");
  await button("切换到浅色").click();
  await mode("light");
  await page.reload();
  await mode("light");
  await shot("daylight");
  assert.equal(
    await page.evaluate(() => JSON.parse(localStorage.getItem("actify:lake:v1")).time),
    1,
  );
  assert.equal(
    (await ctx.request.post("/api/admin/login", { data: { username, password } })).status(),
    200,
  );
  await page.goto("/admin");
  await el('.cabin-studio[data-theme="light"]').waitFor();
  await type(".admin-title", 26, 570);
  await shot("studio-light");
  await el(".theme-toggle").click();
  await button("切换主题 · 自动").waitFor();
  await el(".theme-toggle").click();
  await el('.cabin-studio[data-theme="dark"]').waitFor();
  await page.reload();
  await el('.cabin-studio[data-theme="dark"]').waitFor();
  await shot("studio-dark");
  assert.equal(await el("html").getAttribute("data-studio-start"), "dark");
  for (const height of [768, 900]) {
    await page.setViewportSize({ width: 1360, height });
    const toggle = await el(".theme-toggle").boundingBox();
    assert.ok(toggle.y + toggle.height <= height);
    const nav = el(".studio-nav nav");
    assert.ok(await nav.evaluate((node) => node.clientHeight > 200));
    await nav.locator("a").last().click();
    await page.waitForURL("**/admin/insights");
    await page.goto("/admin");
  }
  await page.goto("/");
  await mode("light");
  await page.goto("/admin/posts/" + draftId);
  await el(".cm-content").waitFor();
  await type(".cm-scroller", 17);
  await type(".draft-title", 34, 570);
  await shot("editor-dark");
  assert.deepEqual(errors, []);
  console.log("PASS appearance, system, persistence, scene, mobile, reading, studio");
  await ctx.close();
}
