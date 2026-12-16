"use client";
import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowUp,
  ArrowDown,
  GripVertical,
  Plus,
  Trash2,
  Eye,
  EyeOff,
  Pencil,
  Check,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  categoryOf,
  parentOf,
  isPublicCategory,
  orderedCategories,
  categoryPath,
  catalogSchema,
  blankCategory,
  type Category,
} from "@/lib/categories";
import type { Config } from "@/lib/site-config";
import { adminApi, jsonBody, message } from "./api";
import { useUnsavedChanges } from "./shell";

type Row = Category & { isNew?: boolean };
export function CategoryEditor({
  initial,
  usage,
}: {
  initial: Config;
  usage: { current: string[]; published: string[] }[];
}) {
  const [saved, store] = useState(initial),
    [items, setItems] = useState<Row[]>(initial.settings.categories);
  const [open, edit] = useState(-1),
    [busy, saving] = useState(false),
    [notice, say] = useState("");
  const drag = useRef(-1);
  const { setDirty } = useUnsavedChanges(),
    router = useRouter();
  const dirty = JSON.stringify(items) !== JSON.stringify(saved.settings.categories);
  useEffect(() => {
    setDirty(dirty);
    return () => setDirty(false);
  }, [dirty, setDirty]);
  function change(next: Row[]) {
    setItems(next);
    say("");
  }
  function update(i: number, patch: Partial<Category>) {
    change(items.map((c, j) => (i === j ? { ...c, ...patch } : c)));
  }
  function add(parent?: string) {
    const index = items.length;
    change([...items, { ...blankCategory(), parent, isNew: true }]);
    edit(index);
    requestAnimationFrame(() =>
      document.getElementById("cat-name-" + index)?.focus(),
    );
  }
  function move(from: number, to: number) {
    if (from < 0 || to < 0 || to >= items.length || from === to) return;
    if (items[from]?.parent !== items[to]?.parent) {
      say("只能在同级排序。切换上级请点编辑。");
      return;
    }
    const next = [...items];
    next.splice(to, 0, ...next.splice(from, 1));
    edit(next.indexOf(items[open]));
    change(next);
  }
  const roots = items.filter((c) => !c.parent);
  const ownsSlug = (root: Row) =>
    !root.isNew ||
    (roots.find((r) => r.slug === root.slug && !r.isNew) === undefined &&
      roots.find((r) => r.slug === root.slug) === root);
  const validRoot = (root: Row) =>
    !!root.zh.trim() &&
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(root.slug) &&
    roots.filter((other) => other.slug === root.slug).length === 1;
  const assignments = (values: string[]) =>
    new Set(
      values.flatMap((value) => {
        const c = categoryOf(value, items);
        return c ? [c, parentOf(c, items)] : [];
      }),
    );
  const counts = new Map(items.map((c) => [c, { total: 0, published: 0 }]));
  for (const post of usage) {
    const current = assignments(post.current);
    const live = assignments(post.published);
    for (const c of new Set([...current, ...live])) {
      if (!c) continue;
      const count = counts.get(c)!;
      count.total++;
      if (live.has(c)) count.published++;
    }
  }
  async function save() {
    const result = catalogSchema.safeParse(items);
    if (!result.success) {
      const issue = result.error.issues[0],
        i = Number(issue.path[0]);
      if (Number.isInteger(i)) edit(i);
      say(
        "请检查第 " +
          (orderedCategories(items).indexOf(items[i]) + 1) +
          " 项的名称、图标和网址标识。" +
          (issue.code === "custom" || issue.code === "invalid_format"
            ? issue.message
            : ""),
      );
      return;
    }
    saving(true);
    try {
      const next = await adminApi<Config>(
        "settings",
        jsonBody({
          version: saved.version,
          settings: { ...saved.settings, categories: orderedCategories(result.data) },
        }),
      );
      store(next);
      setItems(next.settings.categories);
      edit(-1);
      say("分类已保存");
      router.refresh();
    } catch (e) {
      say(message(e));
    } finally {
      saving(false);
    }
  }
  return (
    <div className="admin-page category-desk">
      <header className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="admin-title">文章分类</h1>
          <p className="admin-muted mt-2">
            最多两层。一级分类统计包含子分类，同一篇文章只计一次。拖动或用箭头调整同级顺序。
          </p>
        </div>
        <Button disabled={busy || items.length >= 60} onClick={() => add()}>
          <Plus size={16} />
          新建分类
        </Button>
      </header>
      <fieldset disabled={busy} className="min-w-0 space-y-3">
        {items.length === 0 && (
          <p className="studio-empty">还没有分类，可以先新建一个。</p>
        )}
        {orderedCategories(items).map((c) => {
          const i = items.indexOf(c);
          const children =
            c.slug && !c.parent && ownsSlug(c)
              ? items.filter((s) => s.parent === c.slug)
              : [];
          const locked = !c.isNew || children.length > 0;
          const siblings = items.filter((s) => s.parent === c.parent);
          const position = siblings.indexOf(c);
          const inherited = c.visible && !isPublicCategory(c, items);
          const { total, published } = counts.get(c)!;
          return (
            <section
              className="category-card"
              key={i}
              data-active={i === open}
              data-child={!!c.parent}
              onDragOver={(e) => {
                if (drag.current >= 0) e.preventDefault();
              }}
              onDrop={(e) => {
                e.preventDefault();
                move(drag.current, i);
                drag.current = -1;
              }}
            >
              <div className="category-line">
                <span
                  draggable={!busy}
                  className="cursor-grab"
                  title="拖动排序"
                  onDragStart={(e) => {
                    drag.current = i;
                    e.dataTransfer.setData("text/plain", String(i));
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  onDragEnd={() => {
                    drag.current = -1;
                  }}
                >
                  <GripVertical size={17} />
                </span>
                <span className="category-icon" aria-hidden>
                  {c.icon}
                </span>
                <div className="min-w-0 flex-1">
                  <strong>{c.zh || "新分类"}</strong>{" "}
                  <span className="text-xs text-muted-foreground">{c.en}</span>
                  <div className="text-xs text-muted-foreground mt-1">
                    {c.parent
                      ? "二级"
                      : children.length
                        ? children.length + " 个子分类"
                        : "一级"}{" "}
                    · {inherited ? "随上级隐藏" : c.visible ? "显示" : "已隐藏"} ·{" "}
                    {total} 篇，已发布 {published} 篇
                  </div>
                </div>
                <div className="category-actions">
                  {!c.parent && (
                    <button
                      className="category-add-child"
                      aria-label={"新建子分类 " + c.zh}
                      title={
                        validRoot(c) ? "新建子分类" : "请先填写上级名称和唯一网址标识"
                      }
                      disabled={items.length >= 60 || !validRoot(c)}
                      onClick={() => add(c.slug)}
                    >
                      <Plus />
                      子分类
                    </button>
                  )}
                  <button
                    aria-label={"上移 " + c.zh}
                    disabled={!position}
                    onClick={() => move(i, items.indexOf(siblings[position - 1]))}
                  >
                    <ArrowUp />
                  </button>
                  <button
                    aria-label={"下移 " + c.zh}
                    disabled={position === siblings.length - 1}
                    onClick={() => move(i, items.indexOf(siblings[position + 1]))}
                  >
                    <ArrowDown />
                  </button>
                  <button
                    title={c.visible ? "隐藏分类" : "显示分类"}
                    aria-label={(c.visible ? "隐藏 " : "显示 ") + c.zh}
                    onClick={() => update(i, { visible: !c.visible })}
                  >
                    {c.visible ? <Eye /> : <EyeOff />}
                  </button>
                  <button
                    title={open === i ? "收起编辑" : "编辑分类"}
                    aria-label={"编辑 " + c.zh}
                    aria-expanded={open === i}
                    onClick={() => edit(i === open ? -1 : i)}
                  >
                    {open === i ? <Check /> : <Pencil />}
                  </button>
                  <button
                    disabled={!!children.length}
                    title={children.length ? "请先移出子分类" : "删除分类"}
                    aria-label={"删除 " + c.zh}
                    onClick={() => {
                      if (
                        !confirm(
                          "移除「" +
                            (c.zh || "新分类") +
                            "」？文章会保留。用相同标识重建可恢复关联。",
                        )
                      )
                        return;
                      change(items.filter((_, j) => i !== j));
                      edit(-1);
                    }}
                  >
                    <Trash2 />
                  </button>
                </div>
              </div>
              {open === i && (
                <div className="grid gap-4 border-t px-4 py-5 sm:grid-cols-2">
                  <label className="admin-field min-w-0 sm:col-span-2">
                    上级分类
                    <select
                      aria-label="上级分类"
                      className="admin-input mt-1.5"
                      value={c.parent ?? ""}
                      disabled={!!children.length}
                      onChange={(e) =>
                        update(i, { parent: e.target.value || undefined })
                      }
                    >
                      <option value="">无（一级分类）</option>
                      {roots
                        .filter((r) => r !== c && validRoot(r))
                        .map((r) => (
                          <option key={r.slug} value={r.slug}>
                            {r.icon} {r.zh}
                          </option>
                        ))}
                    </select>
                    <small className="block mt-1 text-muted-foreground">
                      {children.length
                        ? "移出全部子分类后，才能更换上级或删除本分类。"
                        : "更换上级会调整文章归属和统计，原有链接保持不变。"}
                    </small>
                  </label>
                  {(
                    [
                      "zh",
                      "en",
                      "slug",
                      "icon",
                      "description",
                      "descriptionEn",
                    ] as const
                  ).map((k) => (
                    <label key={k} className="admin-field min-w-0">
                      {
                        {
                          zh: "中文名称",
                          en: "英文名称",
                          slug: "网址标识",
                          icon: "图标（表情或短字符）",
                          description: "中文简介（选填）",
                          descriptionEn: "英文简介（选填）",
                        }[k]
                      }
                      <input
                        className="admin-input mt-1.5"
                        id={k === "zh" ? "cat-name-" + i : undefined}
                        readOnly={k === "slug" && locked}
                        placeholder={k === "slug" ? "例如 web-design" : undefined}
                        value={c[k]}
                        maxLength={
                          k === "slug"
                            ? 60
                            : k === "icon"
                              ? 12
                              : k.startsWith("description")
                                ? 240
                                : 36
                        }
                        onChange={(e) =>
                          update(i, {
                            [k]:
                              k === "slug"
                                ? e.target.value.toLowerCase()
                                : e.target.value,
                          })
                        }
                      />
                      {k === "slug" && (
                        <small className="block mt-1 text-muted-foreground">
                          {c.slug ? categoryPath(c.slug, "zh") + " · " : ""}
                          {c.isNew && children.length
                            ? "已关联子分类，移出后可修改"
                            : "保存后固定"}
                        </small>
                      )}
                    </label>
                  ))}
                  <label className="admin-field min-w-0">
                    星落湖 · 文章所在岛屿
                    <select
                      className="admin-input mt-1.5"
                      value={c.island || ""}
                      onChange={(event) =>
                        update(i, {
                          island: (event.target.value ||
                            undefined) as Category["island"],
                        })
                      }
                    >
                      <option value="">
                        {c.parent ? "跟随上级分类" : "按分类和内容自动分配"}
                      </option>
                      <option value="seo">远灯港</option>
                      <option value="indie">晶石工坊</option>
                      <option value="study">藏书林</option>
                      <option value="life">花信屿</option>
                      <option value="ai">观星台</option>
                      <option value="startup">风帆集市</option>
                    </select>
                    <small className="block mt-1 text-muted-foreground">
                      保存后，同分类的公开文章一起移岛。换回原岛会保留原址。
                    </small>
                  </label>
                </div>
              )}
            </section>
          );
        })}
      </fieldset>
      <footer className="category-save" data-dirty={dirty}>
        <span role="status">
          {notice ||
            (dirty
              ? "更改尚未保存"
              : items.filter((c) => isPublicCategory(c, items)).length +
                " 个公开分类")}
        </span>
        <Button
          variant="outline"
          disabled={busy || !dirty}
          onClick={() => {
            change(saved.settings.categories);
            edit(-1);
          }}
        >
          撤销更改
        </Button>
        <Button disabled={busy || !dirty} onClick={save}>
          {busy ? "保存中…" : "保存分类"}
        </Button>
      </footer>
    </div>
  );
}
