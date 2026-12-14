"use client";
import { useState } from "react";
import { adminApi, jsonBody, message } from "./api";
import { uploadFile } from "./media-library";
import {
  emptyTranslation,
  translationSchema,
  type Translation,
  type ContentRecord,
} from "@/lib/cms-types";
import { Button } from "@/components/ui/button";
import { parse, stringify } from "yaml";
import { zipSync, strToU8 } from "fflate";
type Archive = {
  posts: ContentRecord<"posts">[];
  projects: unknown[];
  media: unknown[];
};
type Candidate = {
  path: string;
  slug: string;
  locale: "zh" | "en";
  draft: Translation;
  status: string;
  files: Map<string, File>;
};
function pathOf(f: File) {
  return f.webkitRelativePath || f.name;
}
function basename(s: string) {
  return s.split("/").pop()!.replace(/\.md$/i, "");
}
function find<T extends { path: string }>(
  parent: string,
  name: string,
  all: T[],
) {
  const target = decodeURIComponent(name).split("#")[0];
  const parts = parent.split("/").slice(0, -1);
  for (const s of target.split("/")) {
    if (s === "..") parts.pop();
    else if (s && s !== ".") parts.push(s);
  }
  const exact = all.find((a) => a.path === parts.join("/"));
  if (exact) return exact;
  const same = all.filter((a) => basename(a.path) === basename(target));
  return same.length === 1 ? same[0] : null;
}
async function parseFile(file: File): Promise<Candidate> {
  if (file.size > 1500000) throw Error(file.name + " 超出大小限制");
  const path = pathOf(file),
    raw = (await file.text()).replace(/\r\n/g, "\n"),
    front = raw.match(/^---\n([\s\S]*?)\n---(?:\n|$)/);
  const m = front ? parse(front[1], { maxAliasCount: 0 }) || {} : {},
    content = raw.slice(front?.[0].length || 0);
  const title = m.title || content.match(/^# (.+)$/m)?.[1] || basename(path);
  const stem = basename(path)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  const hash = Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(path)),
    ),
  )
    .slice(0, 6)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  const slug = String(m.slug || stem || "note-" + hash),
    locale = (m.locale || m.lang) === "en" ? "en" : "zh";
  const draft = translationSchema.parse({
    ...emptyTranslation(),
    ...m,
    title,
    description:
      m.description ||
      m.summary ||
      content
        .replace(/[#*_\n]/g, " ")
        .trim()
        .slice(0, 130),
    tags:
      typeof m.tags === "string"
        ? m.tags.split(/[,， ]+/).filter(Boolean)
        : m.tags || [],
    content,
  });
  return { path, locale, slug, draft, status: "", files: new Map() };
}
export function Transfer() {
  const [items, set] = useState<Candidate[]>([]),
    [busy, lock] = useState(false),
    [note, say] = useState("");
  async function load(files: File[]) {
    lock(true);
    set([]);
    say("");
    try {
      const md = files.filter((f) => /\.md$/i.test(f.name)),
        images = files
          .filter((f) => /\.(png|jpe?g|webp|gif)$/i.test(f.name))
          .map((file) => ({ path: pathOf(file), file }));
      if (!md.length || md.length > 100)
        throw Error("请选择 1 至 100 篇 Markdown。");
      const { posts } = await adminApi<{ posts: { slug: string }[] }>("import"),
        rows = await Promise.all(md.map(parseFile));
      for (const r of rows) {
        function image(name: string, alt: string) {
          if (/^(?:https?:|\/|data:)/i.test(name))
            return "![" + alt + "](" + name + ")";
          const match = find(r.path, name, images);
          if (!match) {
            r.status = "图片缺失或重名 · " + name;
            return "![" + alt + "](" + name + ")";
          }
          const token = "actify-import-" + crypto.randomUUID();
          r.files.set(token, match.file);
          return "![" + (alt || basename(name)) + "](" + token + ")";
        }
        r.draft.content = r.draft.content
          .replace(/!\[([^\]]*)\]\(([^)\n]+)\)/g, (_, alt, name) =>
            image(name, alt),
          )
          .replace(
            /(!?)\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g,
            (raw, bang, name, label) => {
              if (bang) return image(name, label || "");
              const dest = find(r.path, name, rows);
              if (!dest) {
                r.status = "双链缺失或重名 · " + name;
                return raw;
              }
              return (
                "[" +
                (label || basename(name)) +
                "](" +
                (dest.locale === "zh" ? "/zh" : "") +
                "/blog/" +
                dest.slug +
                ")"
              );
            },
          );
        if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(r.slug) || r.slug.length > 100)
          r.status = "地址格式错误";
        if (
          posts.some((p) => p.slug === r.slug) ||
          rows.some((p) => p !== r && p.slug === r.slug)
        )
          r.status = "地址已存在或重复，跳过";
      }
      set(rows);
    } catch (e) {
      say(message(e));
    } finally {
      lock(false);
    }
  }
  async function run() {
    lock(true);
    say("");
    const cache = new Map<File, string>();
    try {
      for (const row of items) {
        if (row.status) continue;
        let content = row.draft.content;
        for (const [token, file] of row.files) {
          if (!cache.has(file)) cache.set(file, (await uploadFile(file)).url);
          content = content.replace(token, cache.get(file)!);
        }
        const res = await adminApi<{ created: boolean }>(
          "import",
          jsonBody(
            {
              slug: row.slug,
              locale: row.locale,
              draft: { ...row.draft, content },
            },
            "POST",
          ),
        );
        row.status = res.created ? "已导入草稿" : "重复，已跳过";
        set([...items]);
      }
    } catch (e) {
      say(message(e));
    } finally {
      lock(false);
    }
  }
  async function download() {
    lock(true);
    try {
      const archive = await adminApi<Archive>("export"),
        out: Record<string, Uint8Array> = {
          "archive.json": strToU8(JSON.stringify(archive, null, 2)),
          "attachments.json": strToU8(JSON.stringify(archive.media, null, 2)),
        };
      for (const p of archive.posts)
        for (const [locale, { content, ...rest }] of Object.entries(p.data))
          out[
            (p.deletedAt ? "trash/" : "posts/") + locale + "/" + p.slug + ".md"
          ] = strToU8(
            "---\n" +
              stringify({ ...rest, locale, slug: p.slug }) +
              "---\n" +
              content,
          );
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([new Uint8Array(zipSync(out))]));
      a.download = "actify-" + new Date().toISOString().slice(0, 10) + ".zip";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    } catch (e) {
      say(message(e));
    } finally {
      lock(false);
    }
  }
  return (
    <div className="desk space-y-5">
      <h1 className="admin-title">导入与导出</h1>
      <fieldset disabled={busy} className="sheet space-y-4">
        <h2>Markdown / Obsidian</h2>
        <p>
          仅在本机解析选中的文件，确认后上传引用的图片并新建草稿。地址冲突、缺失图片和未解析双链将跳过。Frontmatter
          可指定 slug、locale、title、tags、date。
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          {[false, true].map((dir) => (
            <label key={String(dir)}>
              {dir ? "选择笔记文件夹" : "选择文件"}
              <input
                type="file"
                multiple
                {...(dir ? { webkitdirectory: "" } : { accept: ".md,image/*" })}
                className="admin-input"
                onChange={(e) => void load(Array.from(e.target.files || []))}
              />
            </label>
          ))}
        </div>
        {items.map((r) => (
          <details key={r.path}>
            <summary className="break-all">
              {r.path} · {r.locale} / {r.slug} · {r.files.size} 图 ·{" "}
              {r.status || "待导入"}
            </summary>
            <h3>{r.draft.title}</h3>
            <pre className="max-h-56 whitespace-pre-wrap overflow-auto">
              {r.draft.content}
            </pre>
          </details>
        ))}
        <Button disabled={!items.some((r) => !r.status)} onClick={run}>
          确认导入 {items.filter((r) => !r.status).length} 篇草稿
        </Button>
      </fieldset>
      <section className="sheet">
        <h2>内容归档</h2>
        <p className="mb-4">
          包含未发布草稿、回收站、作品、站点配置与附件清单。压缩包不含图片文件与数据库历史，请私密存放。
        </p>
        <Button disabled={busy} onClick={download}>
          导出 ZIP
        </Button>
      </section>
      <p role="status">{busy ? "处理中…" : note}</p>
    </div>
  );
}
