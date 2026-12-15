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
  const dirty =
    JSON.stringify(items) !== JSON.stringify(saved.settings.categories);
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
  function move(from: number, to: number) {
    if (from < 0 || to < 0 || to >= items.length || from === to) return;
    const next = [...items];
    next.splice(to, 0, ...next.splice(from, 1));
    edit(next.indexOf(items[open]));
    change(next);
  }
  const counts = new Map(items.map((c) => [c, { total: 0, published: 0 }]));
  for (const post of usage) {
    const current = new Set(
      post.current.map((value) => categoryOf(value, items)),
    );
    const live = new Set(
      post.published.map((value) => categoryOf(value, items)),
    );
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
          (i + 1) +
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
          settings: { ...saved.settings, categories: result.data },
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
            拖动调整顺序，或使用上下箭头。隐藏分类后，文章仍在全部文章中。
          </p>
        </div>
        <Button
          disabled={busy || items.length >= 60}
          onClick={() => {
            change([...items, { ...blankCategory(), isNew: true }]);
            edit(items.length);
            requestAnimationFrame(() =>
              document.getElementById("cat-name-" + items.length)?.focus(),
            );
          }}
        >
          <Plus size={16} />
          新建分类
        </Button>
      </header>
      <fieldset disabled={busy} className="min-w-0 space-y-3">
        {items.length === 0 && (
          <p className="studio-empty">还没有分类，可以先新建一个。</p>
        )}
        {items.map((c, i) => {
          const locked = !c.isNew;
          const { total, published } = counts.get(c)!;
          return (
            <section
              className="category-card"
              key={i}
              data-active={i === open}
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
                    {c.visible ? "显示" : "已隐藏"} · {total} 篇，已发布{" "}
                    {published} 篇
                  </div>
                </div>
                <div className="category-actions">
                  <button
                    aria-label={"上移 " + c.zh}
                    disabled={!i}
                    onClick={() => move(i, i - 1)}
                  >
                    <ArrowUp />
                  </button>
                  <button
                    aria-label={"下移 " + c.zh}
                    disabled={i === items.length - 1}
                    onClick={() => move(i, i + 1)}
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
                    title="删除分类"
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
                        placeholder={
                          k === "slug" ? "例如 web-design" : undefined
                        }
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
                          保存后固定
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
                        update(i, { island: (event.target.value || undefined) as Category["island"] })
                      }
                    >
                      <option value="">按分类和内容自动分配</option>
                      <option value="seo">远灯港</option>
                      <option value="indie">晶石工坊</option>
                      <option value="study">藏书林</option>
                      <option value="life">花信屿</option>
                      <option value="ai">观星台</option>
                      <option value="startup">风帆集市</option>
                    </select>
                    <small className="block mt-1 text-muted-foreground">保存后，同分类的公开文章一起移岛。换回原岛会保留原址。</small>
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
              : items.filter((c) => c.visible).length + " 个公开分类")}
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
