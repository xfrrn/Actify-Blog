"use client";
/* eslint-disable @next/next/no-img-element */
import { useState } from "react";
import {
  GripVertical,
  ArrowUp,
  ArrowDown,
  ChevronDown,
  PanelsTopLeft,
  Map,
  Image as ImageIcon,
  Mail,
  PanelBottom,
  TextCursorInput,
} from "lucide-react";
import type { HomeConfig, SiteSettings } from "@/lib/site-config";
import {
  homeLabels,
  homeText,
  homeKeys,
  spotDefaults,
  defaultMenu,
  defaultFooter,
  maxCopyLength,
  type HomeKey,
  type CopyKey,
  type SiteLink,
} from "@/lib/home-options";
import { Button } from "@/components/ui/button";
import { MediaPicker } from "./media-library";

export const groups = [
  ["layout", "模块与排序", PanelsTopLeft],
  ["menu", "导航与地图", Map],
  ["visual", "场景与图片", ImageIcon],
  ["titles", "标题与侧栏", TextCursorInput],
  ["letters", "留言板", Mail],
  ["footer", "页脚", PanelBottom],
] as const;

function move<T>(list: T[], i: number, dir: number) {
  const next = [...list];
  next.splice(i + dir, 0, ...next.splice(i, 1));
  return next;
}
function arrows(
  i: number,
  length: number,
  label: string,
  shift: (d: number) => void,
) {
  return (
    <span className="flex gap-1">
      {[-1, 1].map((d) => (
        <button
          key={d}
          type="button"
          className="p-2 rounded-md hover:bg-muted disabled:opacity-25"
          disabled={i + d < 0 || i + d >= length}
          aria-label={(d < 0 ? "上移" : "下移") + label}
          onClick={() => shift(d)}
        >
          {d < 0 ? <ArrowUp size={15} /> : <ArrowDown size={15} />}
        </button>
      ))}
    </span>
  );
}
function Links({
  items,
  update,
  footer,
}: {
  items: SiteLink[];
  update: (items: SiteLink[]) => void;
  footer: boolean;
}) {
  const defaults = footer ? defaultFooter : defaultMenu;
  return (
    <div className="space-y-3">
      <p className="admin-muted">
        {footer
          ? "页脚链接从左到右排列，在所有前台页面生效。"
          : "前五个可见项目进入桌面导航，全部可见项目进入探索地图和手机菜单。"}{" "}
        选择内置功能，或填写站内路径、HTTPS
        地址。关闭“关于我”或“留言板”后，相应的首页锚点自动隐藏。
      </p>
      <div className="flex flex-wrap gap-2">
        {items
          .filter((it) => it.visible)
          .map((it, i) => (
            <span
              key={i}
              className="rounded-md bg-muted px-2 py-1 text-xs wrap-anywhere"
            >
              {it.zh}
            </span>
          ))}
      </div>
      {items.map((item, i) => {
        const patch = (v: Partial<SiteLink>) =>
          update(items.map((it, j) => (j === i ? { ...it, ...v } : it)));
        const special = [
          "map",
          "resources",
          "saved",
          "search",
          "settings",
        ].includes(item.href);
        return (
          <div className="home-link-row" key={i}>
            <div className="flex items-start gap-2">
              <label className="mt-2">
                <input
                  type="checkbox"
                  checked={item.visible}
                  aria-label={"显示链接 " + (i + 1)}
                  onChange={() => patch({ visible: !item.visible })}
                />
              </label>
              <details className="flex-1 min-w-0">
                <summary className="flex gap-2 items-center py-1 cursor-pointer">
                  <span className="flex-1 truncate">
                    {item.zh || "新链接"}{" "}
                    <span className="text-muted-foreground">/ {item.en}</span>
                  </span>
                  <ChevronDown size={16} />
                </summary>
                <div className="grid gap-3 sm:grid-cols-2 py-3">
                  {(["zh", "en"] as const).map((lang) => (
                    <label key={lang} className="admin-field">
                      {lang === "zh" ? "中文名称" : "英文名称"}
                      <input
                        className="admin-input"
                        maxLength={36}
                        value={item[lang]}
                        onChange={(e) => patch({ [lang]: e.target.value })}
                      />
                    </label>
                  ))}
                  <label className="admin-field">
                    目标类型
                    <select
                      className="admin-input"
                      value={special ? item.href : "url"}
                      onChange={(e) =>
                        patch({
                          href: e.target.value === "url" ? "/" : e.target.value,
                          newTab: false,
                        })
                      }
                    >
                      <option value="url">站内或外部链接</option>
                      {footer && <option value="map">探索地图</option>}
                      <option value="resources">资源补给</option>
                      <option value="saved">随身书架</option>
                      <option value="search">搜索</option>
                      <option value="settings">场景设置</option>
                    </select>
                  </label>
                  {!footer && (
                    <label className="admin-field">
                      地图插画
                      <select
                        className="admin-input"
                        value={item.icon}
                        onChange={(e) =>
                          patch({ icon: Number(e.target.value) })
                        }
                      >
                        {[
                          "小屋",
                          "电脑",
                          "湖边",
                          "信箱",
                          "人物",
                          "工作台",
                          "实验室",
                          "书架",
                        ].map((x, i) => (
                          <option key={x} value={i}>
                            {x}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {!special && (
                    <>
                      <label className="admin-field sm:col-span-2">
                        链接地址
                        <input
                          className="admin-input"
                          list="home-targets"
                          value={item.href}
                          onChange={(e) => patch({ href: e.target.value })}
                        />
                      </label>
                      <label>
                        <input
                          type="checkbox"
                          checked={item.newTab}
                          onChange={() => patch({ newTab: !item.newTab })}
                        />{" "}
                        新标签页打开
                      </label>
                    </>
                  )}
                  <button
                    className="justify-self-end"
                    onClick={() => update(items.filter((_, j) => j !== i))}
                  >
                    移除链接
                  </button>
                </div>
              </details>
              {arrows(i, items.length, item.zh, (d) =>
                update(move(items, i, d)),
              )}
            </div>
          </div>
        );
      })}
      <div className="flex flex-wrap gap-4">
        <Button
          variant="outline"
          size="sm"
          disabled={items.length >= (footer ? 12 : 24)}
          onClick={() =>
            update([
              ...items,
              {
                zh: "新链接",
                en: "New link",
                href: "/",
                visible: true,
                icon: 0,
                newTab: false,
              },
            ])
          }
        >
          ＋ 添加链接
        </Button>
        <button
          onClick={() => {
            if (window.confirm("恢复这组链接的默认值？保存设置后才会生效。"))
              update(defaults);
          }}
        >
          恢复默认链接
        </button>
      </div>
    </div>
  );
}

type ImageKey = "logo" | "heroImage" | "shoreImage";
export type HomePanel = (typeof groups)[number][0] | "profile" | "site";
export function HomeEditor({
  panel,
  choose,
  visual,
  highlight,
  selected,
  s,
  change,
  lang,
  language,
}: {
  panel: HomePanel | null;
  choose: (p: HomePanel) => void;
  visual: boolean;
  highlight: (k: string) => void;
  selected: string;
  s: SiteSettings;
  change: (p: Partial<SiteSettings>) => void;
  lang: "zh" | "en";
  language: (v: "zh" | "en") => void;
}) {
  const [drag, setDrag] = useState<{ area: string; index: number } | null>(
    null,
  );
  const [picker, pick] = useState<ImageKey | null>(null);
  const h = s.home,
    defaults = homeText(lang, s.name);
  function patch(p: Partial<HomeConfig>) {
    change({ home: { ...h, ...p } });
  }
  function toggle(k: HomeKey) {
    const legacy = {
      contact: "showContact",
      now: "showNow",
      projects: "showProjects",
    } as const;
    const flag =
      k === "contact" || k === "now" || k === "projects" ? legacy[k] : null;
    const visible = flag ? s[flag] : !h.hidden.includes(k);
    return (
      <label key={k} className="inline-flex gap-2 items-center text-sm py-1">
        <input
          type="checkbox"
          checked={visible}
          onChange={() =>
            flag
              ? change({ [flag]: !visible })
              : patch({
                  hidden: visible
                    ? [...h.hidden, k]
                    : h.hidden.filter((x) => x !== k),
                })
          }
        />
        {homeKeys[k]}
      </label>
    );
  }
  function orderList(area: "order" | "rail") {
    const list = area === "order" ? s.order : h.rail;
    function touchTarget(el: HTMLElement, x: number, y: number) {
      const rows = Array.from(
        el
          .closest(".order-item")!
          .parentElement!.querySelectorAll(".order-item"),
      );
      const target = document.elementFromPoint(x, y)?.closest(".order-item");
      const index = target ? rows.indexOf(target) : -1;
      rows.forEach((r, j) => r.classList.toggle("drop-here", j === index));
      return index;
    }
    function moveTo(from: number, to: number) {
      if (from !== to) {
        if (area === "order") change({ order: move(s.order, from, to - from) });
        else patch({ rail: move(h.rail, from, to - from) });
      }
    }
    return (
      <div className="min-w-0">
        <h3 className="font-semibold mb-2">
          {area === "order" ? "主栏与手机顺序" : "桌面侧栏"}
        </h3>
        {list.map((key, i) => (
          <div
            key={key}
            className="order-item"
            data-module={key}
            data-selected={selected === key}
            onDragOver={(e) => {
              if (drag?.area === area) {
                e.preventDefault();
                e.currentTarget.classList.add("drop-here");
              }
            }}
            onDragLeave={(e) => e.currentTarget.classList.remove("drop-here")}
            onDrop={(e) => {
              e.preventDefault();
              if (drag?.area === area) moveTo(drag.index, i);
              e.currentTarget.classList.remove("drop-here");
              setDrag(null);
            }}
            onDragEnd={() => {
              setDrag(null);
              document
                .querySelectorAll(".drop-here")
                .forEach((el) => el.classList.remove("drop-here"));
            }}
          >
            <span
              draggable
              onPointerDown={(e) => {
                if (e.pointerType === "touch")
                  e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                if (
                  e.pointerType === "touch" &&
                  e.currentTarget.hasPointerCapture(e.pointerId)
                )
                  touchTarget(e.currentTarget, e.clientX, e.clientY);
              }}
              onPointerUp={(e) => {
                if (e.pointerType !== "touch") return;
                const target = touchTarget(
                  e.currentTarget,
                  e.clientX,
                  e.clientY,
                );
                touchTarget(e.currentTarget, -1, -1);
                if (target >= 0) moveTo(i, target);
              }}
              onPointerCancel={(e) => touchTarget(e.currentTarget, -1, -1)}
              title={"拖动" + homeKeys[key]}
              onDragStart={(e) => {
                e.dataTransfer.setData("text/plain", key);
                e.dataTransfer.effectAllowed = "move";
                setDrag({ area, index: i });
              }}
              className="grip"
            >
              <GripVertical size={16} />
            </span>
            {toggle(key)}
            {visual && (
              <button
                className="edit-module"
                aria-label={"编辑" + homeKeys[key]}
                onClick={() => highlight(key)}
              >
                编辑
              </button>
            )}
            {arrows(i, list.length, homeKeys[key], (d) =>
              area === "order"
                ? change({ order: move(s.order, i, d) })
                : patch({ rail: move(h.rail, i, d) }),
            )}
          </div>
        ))}
      </div>
    );
  }
  function copyFields(keys: CopyKey[]) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          {(["zh", "en"] as const).map((l) => (
            <Button
              size="sm"
              key={l}
              variant={l === lang ? "default" : "outline"}
              onClick={() => language(l)}
            >
              {l === "zh" ? "中文" : "English"}
            </Button>
          ))}
          <span className="admin-muted">留空使用默认文字，双语分别保存。</span>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {keys.map((k) => {
            const props = {
              className: "admin-input mt-1",
              maxLength: maxCopyLength(k),
              placeholder: defaults[k],
              value: h[lang][k] || "",
              onChange: (
                e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
              ) => patch({ [lang]: { ...h[lang], [k]: e.target.value } }),
            };
            return (
              <label key={k} data-copy={k} className="admin-field">
                {homeLabels[k]}
                {props.maxLength > 100 ? (
                  <textarea rows={3} {...props} />
                ) : (
                  <input {...props} />
                )}
              </label>
            );
          })}
        </div>
      </div>
    );
  }
  function art(key: ImageKey, name: string) {
    return (
      <div className="rounded-xl border p-3 space-y-2 min-w-0">
        {h[key] && /^(https:\/\/|\/(?!\/|\\))/.test(h[key]) && (
          <img
            className="h-20 w-full rounded object-contain"
            src={h[key]}
            referrerPolicy="no-referrer"
            alt={name}
          />
        )}
        <label className="admin-field">
          {name}
          <input
            className="admin-input mt-1"
            placeholder="留空使用内置像素画"
            value={h[key]}
            onChange={(e) => patch({ [key]: e.target.value })}
          />
        </label>
        <div className="flex flex-wrap gap-3">
          <button onClick={() => pick(key)}>选择图片</button>
          {h[key] && (
            <button onClick={() => patch({ [key]: "" })}>恢复内置</button>
          )}
        </div>
      </div>
    );
  }
  return (
    <section className="sheet space-y-4 home-config">
      <div className="config-caption flex items-center justify-between">
        <h2 className="!mb-0">首页定制</h2>
        <a
          className="text-[var(--ink)] text-sm"
          href="/"
          target="_blank"
          rel="noreferrer"
        >
          查看已保存首页 ↗
        </a>
      </div>
      <div className="config-tabs">
        {groups.map(([id, label, Icon]) => (
          <button
            key={id}
            className="home-tab"
            aria-expanded={panel === id}
            onClick={() => choose(id)}
          >
            <Icon size={17} />
            {label}
          </button>
        ))}
        {visual && (
          <>
            <button
              className="home-tab"
              aria-expanded={panel === "profile"}
              onClick={() => choose("profile")}
            >
              资料与近况
            </button>
            <button
              className="home-tab"
              aria-expanded={panel === "site"}
              onClick={() => choose("site")}
            >
              站点信息
            </button>
          </>
        )}
      </div>
      <datalist id="home-targets">
        {[
          "/",
          "/blog",
          "/projects",
          "/notes",
          "/blog/category/seo",
          "/reader",
          "/rss.xml",
          "/#about",
          "/#feedback",
          "/#contact",
        ].map((u) => (
          <option key={u} value={u} />
        ))}
      </datalist>
      {!panel && (
        <p className="admin-muted">
          展开上面的分区进行设置。个人资料、近况、置顶文章和默认天气在下方编辑。
        </p>
      )}
      {panel === "layout" && (
        <>
          <div className="grid gap-6 sm:grid-cols-2">
            {orderList("order")}
            {orderList("rail")}
          </div>
          <div className="flex flex-wrap gap-x-5">
            {toggle("autoNow")}
            {toggle("profileLinks")}
          </div>
          <p className="admin-muted">
            手机上名片、统计和标签在留言板前显示，最近动态与主栏重复时省略。隐藏模块不会删除内容。关闭留言板同时暂停接收新留言。
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            {(["postLimit", "newsLimit", "tagLimit"] as const).map((key, i) => (
              <label key={key} className="admin-field">
                {["首页文章上限", "最近动态上限", "热门标签上限"][i]}
                <select
                  className="admin-input mt-1"
                  value={h[key]}
                  onChange={(e) => patch({ [key]: Number(e.target.value) })}
                >
                  {Array.from({ length: [12, 8, 24][i] }, (_, n) => (
                    <option key={n}>{n + 1}</option>
                  ))}
                </select>
              </label>
            ))}
            <label className="admin-field">
              统计起算日（北京时间）
              <input
                type="date"
                className="admin-input mt-1"
                value={h.startDate}
                onChange={(e) => patch({ startDate: e.target.value })}
              />
            </label>
          </div>
        </>
      )}
      {panel === "menu" && (
        <>
          <div className="flex flex-wrap gap-4">
            {toggle("passport")}
            {toggle("sound")}
          </div>
          {copyFields(["explore", "map"])}
          <Links
            items={h.menu}
            update={(menu) => patch({ menu })}
            footer={false}
          />
        </>
      )}
      {panel === "visual" && (
        <>
          <div className="flex gap-x-5 flex-wrap">
            {toggle("hero")}
            {toggle("badge")}
            {toggle("clock")}
            {toggle("fishing")}
            {toggle("voyage")}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {art("logo", "导航图标")}
            {art("heroImage", "首页背景图")}
          </div>
          <p className="admin-muted">
            自定义大图会替代动画湖景，场景入口改为文字按钮，钓鱼暂停。清空即可恢复互动湖景。
          </p>
          <label className="admin-field">
            画面色调
            <select
              className="admin-input mt-1"
              value={h.tone}
              onChange={(e) =>
                patch({ tone: e.target.value as HomeConfig["tone"] })
              }
            >
              <option value="normal">原色</option>
              <option value="amber">琥珀</option>
              <option value="indigo">靛蓝</option>
              <option value="mist">薄雾</option>
            </select>
          </label>
          <div className="grid gap-3 sm:grid-cols-3">
            {(Object.keys(spotDefaults) as (keyof typeof spotDefaults)[]).map(
              (k) => (
                <div key={k} className="min-w-0">
                  {toggle(k)}
                  <input
                    list="home-targets"
                    aria-label={homeKeys[k] + "地址"}
                    className="admin-input"
                    value={h.spots[k]}
                    onChange={(e) =>
                      patch({ spots: { ...h.spots, [k]: e.target.value } })
                    }
                  />
                </div>
              ),
            )}
          </div>
          {copyFields([
            "heroTitle",
            "badge",
            "homeSpot",
            "workSpot",
            "postSpot",
            "fish",
            "caught",
          ])}
        </>
      )}
      {panel === "titles" &&
        copyFields([
          "writing",
          "allPosts",
          "now",
          "featured",
          "viewProjects",
          "about",
          "role",
          "notes",
          "contact",
          "mailbox",
          "stats",
          "postCount",
          "projectCount",
          "words",
          "updates",
          "days",
          "news",
          "tags",
        ])}
      {panel === "letters" && (
        <>
          <div className="flex flex-wrap gap-x-5">
            {toggle("feedback")}
            {toggle("searchField")}
            {toggle("publicLetters")}
          </div>
          <p className="admin-muted">
            审核流程和 10–2,000 字限制保持不变。选填搜索词仅站长可见。
          </p>
          {copyFields(
            (Object.keys(homeLabels) as CopyKey[]).filter((k) =>
              k.startsWith("feedback"),
            ),
          )}
        </>
      )}
      {panel === "footer" && (
        <>
          <div className="flex gap-x-5 flex-wrap">
            {toggle("footer")}
            {toggle("footerBrand")}
            {toggle("shore")}
            {toggle("fireflies")}
          </div>
          {art("shoreImage", "首页底部装饰图")}
          {copyFields(["footerBrand", "footerNote"])}
          <Links
            items={h.footer}
            update={(footer) => patch({ footer })}
            footer
          />
        </>
      )}
      {picker && (
        <MediaPicker
          onClose={() => pick(null)}
          onSelect={(m) => patch({ [picker]: m.url })}
        />
      )}
    </section>
  );
}
