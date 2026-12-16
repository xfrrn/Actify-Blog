"use client";
import Link from "next/link";
import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { useUnsavedChanges } from "./shell";
import { adminApi, jsonBody, message } from "./api";
import type { Config, SiteSettings } from "@/lib/site-config";
import { isPublicCategory, categoryLabel, orderedCategories } from "@/lib/categories";
import { nowPages as basePages, type UpdateItem } from "@/lib/now-links";
import { LivePreview, type PreviewData } from "./live-preview";
import { Undo2, Redo2 } from "lucide-react";
import { HomeEditor, type HomePanel } from "./home-editor";
import { MediaPicker } from "./media-library";
import { swapLayout, usePaneMotion } from "@/components/layout/motion";
export function SettingsEditor({
  initial,
  visual: initialMode,
  content,
  posts,
  projects,
}: {
  visual: boolean;
  content: PreviewData;
  initial: Config;
  posts: {
    slug: string;
    title: string;
    hiddenZh?: boolean;
    hiddenEn?: boolean;
  }[];
  projects: { slug: string; title: string }[];
}) {
  const [visual, mode] = useState(initialMode),
    [panel, tab] = useState<HomePanel | null>(initialMode ? "layout" : null),
    [selection, mark] = useState({ key: "" }),
    [past, back] = useState<SiteSettings[]>([]),
    [future, ahead] = useState<SiteSettings[]>([]);
  const [saved, store] = useState(initial),
    [s, set] = useState(initial.settings),
    [lang, language] = useState<"zh" | "en">("zh"),
    [picker, pick] = useState<"avatar" | number | null>(null),
    [busy, saving] = useState(false),
    [notice, say] = useState("");
  const { setDirty } = useUnsavedChanges(),
    dirty = JSON.stringify(saved.settings) !== JSON.stringify(s),
    p = s[lang];
  const fields = usePaneMotion<HTMLFieldSetElement>(
    `${panel}-${lang}`,
    visual && (panel === "profile" || panel === "site")
      ? `:scope > .settings-${panel}`
      : ".home-config > #home-targets ~ :not(dialog)",
  );
  useEffect(() => {
    setDirty(dirty);
    return () => setDirty(false);
  }, [dirty, setDirty]);
  const nowPages: Record<string, string> = {
    ...basePages,
    ...Object.fromEntries(
      orderedCategories(s.categories)
        .filter((c) => isPublicCategory(c, s.categories))
        .map((c) => ["/blog/category/" + c.slug, "分类 · " + categoryLabel(c, s.categories, lang)]),
    ),
  };
  function change(data: Partial<SiteSettings>) {
    back([...past.slice(-79), s]);
    ahead([]);
    set({ ...s, ...data });
    say("");
  }
  function undo(redo = false) {
    const stack = redo ? future : past;
    const value = stack.at(-1);
    if (!value) return;
    if (redo) {
      back([...past, s]);
      ahead(stack.slice(0, -1));
    } else {
      ahead([...future, s]);
      back(stack.slice(0, -1));
    }
    say("");
    set(value);
  }
  function choose(k: HomePanel, target = "") {
    tab(k);
    if (visual)
      requestAnimationFrame(() =>
        document
          .querySelector(".config-tabs [aria-expanded=true]")
          ?.scrollIntoView({ block: "nearest", inline: "nearest" }),
      );
    mark({
      key:
        target ||
        {
          menu: "menu",
          visual: "hero",
          letters: "feedback",
          profile: "now",
          footer: "footer",
          site: "profile",
          titles: "writing",
          layout: "",
        }[k],
    });
    requestAnimationFrame(() => {
      const box = document.querySelector(".settings-fields");
      if (box) box.scrollTop = 0;
    });
  }
  function select(key: string) {
    const card = key.startsWith("update-")
      ? key.slice(7)
      : key === "now" && p.now.length
        ? "0"
        : "";
    const group: HomePanel =
      card || ["about", "now", "contact"].includes(key)
        ? "profile"
        : key === "profile"
          ? "site"
          : key === "feedback"
            ? "letters"
            : key === "hero"
              ? "visual"
              : key === "menu"
                ? "menu"
                : key === "footer"
                  ? "footer"
                  : "titles";
    choose(group, key);
    requestAnimationFrame(() => {
      const column = document.querySelector(".settings-fields");
      let control: HTMLElement | null = null;
      if (card) {
        const details = document.querySelector<HTMLDetailsElement>(
          "#now-editor-" + card,
        );
        if (details) {
          details.open = true;
          control = details.querySelectorAll("input")[1];
        }
      } else if (key === "about" || key === "contact") {
        control = document.querySelectorAll<HTMLTextAreaElement>(
          ".settings-profile textarea",
        )[key === "about" ? 1 : 3];
      } else if (group === "site")
        control = document.querySelector(".settings-site input");
      else {
        const field =
          (
            {
              hero: "heroTitle",
              projects: "featured",
              feedback: "feedbackTitle",
              footer: "footerBrand",
              menu: "explore",
            } as Record<string, string>
          )[key] || key;
        control =
          column?.querySelector<HTMLElement>(
            '[data-copy="' + field + '"] input',
          ) || null;
      }
      if (control) {
        control.focus({ preventScroll: true });
        control.scrollIntoView({ block: "center", inline: "nearest" });
      } else if (matchMedia("(max-width:950px)").matches)
        column?.scrollIntoView({ block: "start" });
    });
  }
  function profile(data: Partial<typeof p>) {
    change({ [lang]: { ...p, ...data } });
  }
  function editUpdate(index: number, patch: Partial<UpdateItem>) {
    profile({
      now: p.now.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    });
  }
  const availablePosts = posts.filter(
    (a) => !(lang === "zh" ? a.hiddenZh : a.hiddenEn),
  );
  async function save() {
    saving(true);
    try {
      const next = await adminApi<Config>(
        "settings",
        jsonBody({ version: saved.version, settings: s }),
      );
      store(next);
      set(next.settings);
      say("已保存，刷新前台可查看。");
    } catch (e) {
      say(message(e));
    } finally {
      saving(false);
    }
  }
  function field(
    name: string,
    v: string,
    setValue: (v: string) => void,
    rows = 0,
  ) {
    return (
      <label key={name} className="admin-field">
        {name}
        {rows ? (
          <textarea
            className="admin-input mt-2 h-auto"
            style={{ height: "auto" }}
            rows={rows}
            value={v}
            onChange={(e) => setValue(e.target.value)}
          />
        ) : (
          <input
            className="admin-input mt-2"
            value={v}
            onChange={(e) => setValue(e.target.value)}
          />
        )}
      </label>
    );
  }
  return (
    <div
      className={"desk settings-desk " + (visual ? "visual-mode" : "")}
      data-panel={panel}
    >
      <div className="studio-head sticky top-0 z-10 bg-background py-4">
        <h1 className="admin-title">{visual ? "首页定制" : "网站设置"}</h1>
        <button
          className="switch-edit"
          onClick={() => swapLayout("settings", () => {
            mode(!visual);
            choose("layout");
          })}
        >
          {visual ? "表单模式" : "可视化编辑"}
        </button>
        <button
          title="撤销"
          aria-label="撤销"
          onClick={() => undo()}
          disabled={busy || !past.length}
        >
          <Undo2 size={18} />
        </button>
        <button
          title="重做"
          aria-label="重做"
          onClick={() => undo(true)}
          disabled={busy || !future.length}
        >
          <Redo2 size={18} />
        </button>
        <span role="status">
          {notice || (dirty ? "修改尚未保存" : "已同步")}
        </span>
        <Button disabled={!dirty || busy} onClick={save}>
          保存设置
        </Button>
      </div>
      <div className="settings-body">
        <fieldset ref={fields} disabled={busy} className="settings-fields space-y-5 min-w-0">
          <HomeEditor
            selected={selection.key}
            highlight={select}
            panel={panel}
            visual={visual}
            choose={choose}
            s={s}
            change={change}
            lang={lang}
            language={language}
          />
          <section className="sheet settings-site">
            <h2>身份与联系方式</h2>
            <Link className="block underline my-3 text-sm" href="/admin/settings/email">读者登录与 QQ 邮箱发信设置 →</Link>
            <div className="grid gap-4 sm:grid-cols-2">
              {field("网站名称", s.name, (name) => change({ name }))}
              <div>
                {field("头像地址（留空使用像素头像）", s.avatar, (avatar) =>
                  change({ avatar }),
                )}
                <button onClick={() => pick("avatar")}>从素材库选择</button>
              </div>
              {field("邮箱", s.email, (email) => change({ email }))}
              {field("GitHub", s.github, (github) => change({ github }))}
              {field("X", s.x, (x) => change({ x }))}
            </div>
          </section>
          <section className="sheet space-y-4 settings-profile">
            <div className="studio-head">
              <h2>个人资料与近况</h2>
              {(["zh", "en"] as const).map((l) => (
                <Button
                  key={l}
                  variant={lang === l ? "default" : "outline"}
                  onClick={() => language(l)}
                >
                  {l === "zh" ? "中文" : "English"}
                </Button>
              ))}
            </div>
            {field("湖畔标语", p.tagline, (tagline) => profile({ tagline }))}
            {field(
              "个人卡片",
              p.description,
              (description) => profile({ description }),
              2,
            )}
            {field(
              "关于我 · Markdown",
              p.summary,
              (summary) => profile({ summary }),
              4,
            )}
            {field("博客简介", p.blog, (blog) => profile({ blog }), 2)}
            {field("联系说明", p.contact, (contact) => profile({ contact }), 2)}
            <label className="admin-field">
              近况默认日期（中英文共用）
              <input
                className="admin-input"
                type="date"
                value={s.updatedAt}
                onChange={(e) => change({ updatedAt: e.target.value })}
              />
            </label>
            <p className="admin-muted">
              每种语言可添加 12
              条。独立日期留空时沿用默认日期，封面留空时显示像素插画。更换语言后可单独编辑。
            </p>
            {p.now.map((item, i) => {
              const dest = item.destination || "";
              const external = !!dest && !dest.startsWith("/");
              const unavailable =
                dest.startsWith("/") &&
                !Object.hasOwn(nowPages, dest) &&
                !availablePosts.some((a) => "/blog/" + a.slug === dest) &&
                !projects.some((a) => "/projects/" + a.slug === dest);
              const update = (patch: Partial<UpdateItem>) =>
                editUpdate(i, patch);
              return (
                <details
                  id={"now-editor-" + i}
                  key={lang + i}
                  className="group min-w-0 rounded-xl border bg-background"
                >
                  <summary className="flex cursor-pointer items-center gap-3 p-4 list-none">
                    <span className="text-xs text-muted-foreground">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <span className="min-w-0 flex-1">
                      <strong className="block wrap-anywhere">
                        {item.title || "新近况"}
                      </strong>
                      <span className="block text-xs text-muted-foreground mt-1">
                        {item.date || s.updatedAt} ·{" "}
                        {unavailable
                          ? "关联已失效"
                          : external
                            ? "外部链接"
                            : nowPages[dest]
                              ? nowPages[dest]
                              : dest.startsWith("/blog/")
                                ? "文章"
                                : dest.startsWith("/projects/")
                                  ? "作品"
                                  : "仅展示"}
                      </span>
                    </span>
                    <span className="text-sm text-[var(--ink)] group-open:hidden">
                      编辑
                    </span>
                    <span className="text-sm text-[var(--ink)] hidden group-open:block">
                      收起
                    </span>
                  </summary>
                  <div className="space-y-4 border-t p-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                      {field("栏目", item.label, (label) => update({ label }))}
                      {field("标题", item.title, (title) => update({ title }))}
                    </div>
                    {field(
                      "近况内容",
                      item.description,
                      (description) => update({ description }),
                      2,
                    )}
                    <div className="grid gap-4 sm:grid-cols-2">
                      <label className="admin-field">
                        独立更新日期
                        <input
                          className="admin-input mt-2"
                          type="date"
                          value={item.date || ""}
                          onChange={(e) => update({ date: e.target.value })}
                        />
                      </label>
                      <label className="admin-field">
                        点击后前往
                        <select
                          className="admin-input mt-2"
                          value={external ? "external" : dest}
                          onChange={(e) => {
                            const value = e.target.value;
                            update({
                              destination:
                                value === "external" ? "https://" : value,
                              newTab: value === "external",
                            });
                          }}
                        >
                          <option value="">仅展示（不跳转）</option>
                          <option value="external">自定义外部链接</option>
                          {unavailable && (
                            <option disabled value={dest}>
                              不可用 · {dest}
                            </option>
                          )}
                          <optgroup label="站内栏目">
                            {Object.entries(nowPages).map(([path, name]) => (
                              <option key={path} value={path}>
                                {name}
                              </option>
                            ))}
                          </optgroup>
                          <optgroup label="关联文章">
                            {availablePosts.length ? (
                              availablePosts.map((a) => (
                                <option key={a.slug} value={"/blog/" + a.slug}>
                                  {a.title} · {a.slug}
                                </option>
                              ))
                            ) : (
                              <option disabled>暂无可选文章</option>
                            )}
                          </optgroup>
                          <optgroup label="关联作品">
                            {projects.length ? (
                              projects.map((a) => (
                                <option
                                  key={a.slug}
                                  value={"/projects/" + a.slug}
                                >
                                  {a.title} · {a.slug}
                                </option>
                              ))
                            ) : (
                              <option disabled>暂无已发布作品</option>
                            )}
                          </optgroup>
                        </select>
                      </label>
                    </div>
                    {unavailable && (
                      <p className="text-sm text-amber-600">
                        原关联已隐藏或撤下，前台只展示卡片。可以选择其他目标。
                      </p>
                    )}
                    {external &&
                      field("外部链接（HTTPS）", dest, (destination) =>
                        update({ destination: destination || "https://" }),
                      )}
                    {!!dest && !unavailable && (
                      <label className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={!!item.newTab}
                          onChange={(e) => update({ newTab: e.target.checked })}
                        />
                        在新标签页打开
                      </label>
                    )}
                    {field(
                      "封面地址（站内路径或 HTTPS）",
                      item.cover || "",
                      (cover) => update({ cover }),
                    )}
                    <div className="flex flex-wrap items-center gap-3">
                      {item.cover &&
                        /^(https:\/\/|\/(?!\/|\\))/.test(item.cover) && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            className="w-24 aspect-video rounded-md object-cover"
                            alt="近况封面预览"
                            src={item.cover}
                            referrerPolicy="no-referrer"
                          />
                        )}
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => pick(i)}
                      >
                        从素材库选择封面
                      </Button>
                      {item.cover && (
                        <button onClick={() => update({ cover: "" })}>
                          恢复像素插画
                        </button>
                      )}
                      <button
                        className="ml-auto"
                        onClick={() =>
                          profile({ now: p.now.filter((_, j) => i !== j) })
                        }
                      >
                        移除近况
                      </button>
                    </div>
                  </div>
                </details>
              );
            })}
            <Button
              variant="outline"
              disabled={p.now.length >= 12}
              onClick={() => {
                profile({
                  now: [
                    ...p.now,
                    { title: "", label: "", description: "", destination: "" },
                  ],
                });
                requestAnimationFrame(() => {
                  const card = document.getElementById(
                    "now-editor-" + p.now.length,
                  );
                  if (card instanceof HTMLDetailsElement) {
                    card.open = true;
                    card.querySelector("input")?.focus();
                  }
                });
              }}
            >
              ＋ 添加近况
            </Button>
          </section>
          <section className="sheet space-y-4 settings-site">
            <h2>置顶文章</h2>
            <p>按选择顺序排列，最多 3 篇。显示数量和顺序在首页定制中调整。</p>
            {posts.length ? (
              posts.map((a) => (
                <label key={a.slug} className="block">
                  <input
                    type="checkbox"
                    checked={s.pinned.includes(a.slug)}
                    disabled={
                      !s.pinned.includes(a.slug) && s.pinned.length >= 3
                    }
                    onChange={(e) =>
                      change({
                        pinned: e.target.checked
                          ? [...s.pinned, a.slug]
                          : s.pinned.filter((k) => k !== a.slug),
                      })
                    }
                  />{" "}
                  {a.title}
                </label>
              ))
            ) : (
              <p className="admin-muted">文章发布后可选择置顶。</p>
            )}
            <h2>湖畔默认场景</h2>
            <div className="studio-row">
              {(["time", "season", "weather"] as const).map((k, i) => (
                <label key={k}>
                  {["时段", "季节", "天气"][i]}
                  <select
                    className="admin-input mt-2"
                    value={s.scene[k]}
                    onChange={(e) =>
                      change({
                        scene: { ...s.scene, [k]: Number(e.target.value) },
                      })
                    }
                  >
                    {[
                      ["清晨", "白天", "黄昏", "夜晚", "跟随时钟"],
                      ["春樱", "盛夏", "秋枫", "冬雪", "跟随月份"],
                      ["晴", "雨", "雪", "雷雨"],
                    ][i].map((v, j) => (
                      <option key={v} value={j}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            <p className="admin-muted">读者已保存的偏好优先。</p>
          </section>
          <section className="sheet space-y-4 settings-site">
            <h2>资源与友情链接</h2>
            {s.resources.map((r, i) => (
              <div className="studio-row" key={i}>
                {(["name", "url", "tags", "description"] as const).map((k, n) =>
                  field(
                    ["名称", "HTTPS 链接", "标签", "推荐理由"][n],
                    r[k],
                    (v) =>
                      change({
                        resources: s.resources.map((a, j) =>
                          i === j ? { ...a, [k]: v } : a,
                        ),
                      }),
                  ),
                )}
                <button
                  onClick={() =>
                    change({ resources: s.resources.filter((_, j) => j !== i) })
                  }
                >
                  移除
                </button>
              </div>
            ))}
            <Button
              variant="outline"
              onClick={() =>
                change({
                  resources: [
                    ...s.resources,
                    { name: "", url: "", description: "", tags: "" },
                  ],
                })
              }
            >
              ＋ 添加资源
            </Button>
          </section>
          <section className="sheet space-y-4 settings-site">
            <h2>搜索与旧链接</h2>
            <p>
              每行一组，用 =&gt;
              分隔，留空表示关闭。标签只合并前台展示，不改写原始草稿。
            </p>
            {field(
              "标签别名，例如 搜索优化 => SEO",
              s.tagAliases,
              (tagAliases) => change({ tagAliases }),
              4,
            )}
            {field(
              "旧文章 301 跳转，例如 old-slug => new-slug",
              s.redirects,
              (redirects) => change({ redirects }),
              4,
            )}
          </section>
        </fieldset>
        {visual && (
          <LivePreview
            lang={lang}
            language={language}
            s={s}
            content={content}
            selection={selection}
            select={select}
          />
        )}
      </div>
      {picker !== null && (
        <MediaPicker
          onClose={() => pick(null)}
          onSelect={(m) =>
            picker === "avatar"
              ? change({ avatar: m.url })
              : editUpdate(picker, { cover: m.url })
          }
        />
      )}
    </div>
  );
}
