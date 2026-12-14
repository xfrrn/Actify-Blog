"use client";
import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { useUnsavedChanges } from "./shell";
import { adminApi, jsonBody, message } from "./api";
import type { Config, SiteSettings } from "@/lib/site-config";
import { MediaPicker } from "./media-library";
export function SettingsEditor({
  initial,
  posts,
}: {
  initial: Config;
  posts: { slug: string; title: string }[];
}) {
  const [saved, store] = useState(initial),
    [s, set] = useState(initial.settings),
    [lang, language] = useState<"zh" | "en">("zh"),
    [picker, pick] = useState(false),
    [busy, saving] = useState(false),
    [notice, say] = useState("");
  const { setDirty } = useUnsavedChanges(),
    dirty = JSON.stringify(saved.settings) !== JSON.stringify(s),
    p = s[lang];
  useEffect(() => {
    setDirty(dirty);
    return () => setDirty(false);
  }, [dirty, setDirty]);
  function change(data: Partial<SiteSettings>) {
    set({ ...s, ...data });
    say("");
  }
  function profile(data: Partial<typeof p>) {
    change({ [lang]: { ...p, ...data } });
  }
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
    <div className="desk">
      <div className="studio-head sticky top-0 z-10 bg-background py-4">
        <h1 className="admin-title">网站设置</h1>
        <span role="status">
          {notice || (dirty ? "修改尚未保存" : "已同步")}
        </span>
        <Button disabled={!dirty || busy} onClick={save}>
          保存设置
        </Button>
      </div>
      <fieldset disabled={busy} className="space-y-5 min-w-0">
        <section className="sheet">
          <h2>身份与联系方式</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {field("网站名称", s.name, (name) => change({ name }))}
            <div>
              {field("头像地址（留空使用像素头像）", s.avatar, (avatar) =>
                change({ avatar }),
              )}
              <button onClick={() => pick(true)}>从素材库选择</button>
            </div>
            {field("邮箱", s.email, (email) => change({ email }))}
            {field("GitHub", s.github, (github) => change({ github }))}
            {field("X", s.x, (x) => change({ x }))}
          </div>
        </section>
        <section className="sheet space-y-4">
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
            近况更新日期
            <input
              className="admin-input"
              type="date"
              value={s.updatedAt}
              onChange={(e) => change({ updatedAt: e.target.value })}
            />
          </label>
          {p.now.map((item, i) => (
            <div key={i} className="studio-row">
              {(["label", "title", "description"] as const).map((key, k) =>
                field(["栏目", "标题", "近况"][k], item[key], (v) =>
                  profile({
                    now: p.now.map((n, j) =>
                      i === j ? { ...n, [key]: v } : n,
                    ),
                  }),
                ),
              )}
              <button
                onClick={() =>
                  profile({ now: p.now.filter((_, j) => j !== i) })
                }
              >
                移除
              </button>
            </div>
          ))}
          <Button
            variant="outline"
            disabled={p.now.length >= 12}
            onClick={() =>
              profile({
                now: [...p.now, { title: "", label: "", description: "" }],
              })
            }
          >
            ＋ 添加近况
          </Button>
        </section>
        <section className="sheet space-y-4">
          <h2>主页布局</h2>
          {(["showProjects", "showNow", "showContact"] as const).map((k, i) => (
            <label className="mr-6" key={k}>
              <input
                type="checkbox"
                checked={s[k]}
                onChange={(e) => change({ [k]: e.target.checked })}
              />{" "}
              {["作品", "近况", "联系"][i]}
            </label>
          ))}
          <div className="flex flex-wrap gap-3">
            <p className="w-full text-sm">
              点击向前移动。联系卡在桌面固定于右栏，在手机上按此顺序排列。
            </p>
            {s.order.map((k, i) => (
              <Button
                key={k}
                variant="outline"
                disabled={!i}
                onClick={() => {
                  const order = [...s.order];
                  order.splice(i, 1);
                  order.splice(i - 1, 0, k);
                  change({ order });
                }}
              >
                ←{" "}
                {
                  {
                    projects: "作品",
                    now: "近况",
                    about: "关于",
                    contact: "联系",
                  }[k]
                }
              </Button>
            ))}
          </div>
          <p>置顶文章 · 按选择顺序排列，最多 3 篇</p>
          {posts.length ? (
            posts.map((a) => (
              <label key={a.slug} className="block">
                <input
                  type="checkbox"
                  checked={s.pinned.includes(a.slug)}
                  disabled={!s.pinned.includes(a.slug) && s.pinned.length >= 3}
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
        <section className="sheet space-y-4">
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
        <section className="sheet space-y-4">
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
      {picker && (
        <MediaPicker
          onClose={() => pick(false)}
          onSelect={(m) => change({ avatar: m.url })}
        />
      )}
    </div>
  );
}
