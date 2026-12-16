"use client";
import { Writer } from "./writer";
import { swapLayout } from "@/components/layout/motion";
import { ImpactButton } from "./impact-button";
import { Revisions } from "./revisions";
import { categoryOf, type Category } from "@/lib/categories";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  memo,
  useState,
  useRef,
  useEffect,
  useDeferredValue,
  useMemo,
} from "react";
import type { EditorView } from "@codemirror/view";
import {
  ArrowLeft,
  ExternalLink,
  PanelRight,
  Maximize2,
  Minimize2,
  Columns2,
  Eye,
  PenLine,
  Check,
  CloudCheck,
  Clock3,
  ListTree,
  X,
} from "lucide-react";
import { MarkdownPad, insertImage } from "./markdown-pad";
import { IconTile } from "./scenery";
import "./writing.css";
import { Button } from "@/components/ui/button";
import dynamic from "next/dynamic";
import { LanguageProvider } from "@/components/layout/language-provider";
import { PublicationTime } from "@/components/blog/publication-time";
import { isNote } from "@/lib/notes";
import { markdownMetadata, noteDefaults } from "@/lib/markdown";
import {
  emptyTranslation,
  type ContentRecord,
  type Translation,
} from "@/lib/cms-types";
import { useEditor } from "./use-editor";
import { MediaPicker, uploadFile } from "./media-library";
import { message } from "./api";
import { TagsInput } from "./fields";

import { EditorError } from "./editor-error";
const MarkdownBody = memo(
  dynamic(
    () => import("@/components/blog/markdown-body").then((m) => m.MarkdownBody),
    { loading: () => <p role="status">正在加载预览…</p> },
  ),
);
export function PostEditor({
  initial,
  preferNote = false,
  categories,
}: {
  preferNote?: boolean;
  categories: Category[];
  initial: ContentRecord<"posts">;
}) {
  const editor = useEditor(initial);
  const preferredLocale = useSearchParams().get("locale");
  const [locale, setLocale] = useState<"zh" | "en">(
    preferredLocale === "en" && initial.data.en
      ? "en"
      : initial.data.zh &&
          (!initial.data.en ||
            !!isNote(initial.data.zh) === preferNote ||
            !!isNote(initial.data.en) !== preferNote)
        ? "zh"
        : "en",
  );

  const [view, setView] = useState<"edit" | "preview" | "split">("edit");
  const [picker, setPicker] = useState<"body" | "cover" | null>(null);
  const [uploading, setUploading] = useState(false);
  const [focus, toggle] = useState(false);
  const [panel, showPanel] = useState<boolean | null>(
    preferNote ? false : null,
  );
  const [attempted, warn] = useState(false);
  const controllerRef = useRef<EditorView | null>(null);
  const post = editor.draft.data[locale];
  const note = post
    ? !!isNote(post)
    : Object.values(editor.draft.data).some((p) => p && isNote(p));
  const label = note ? "短记" : "文章";
  const content = useDeferredValue(post?.content || "");
  const metadata = useMemo(() => markdownMetadata(content), [content]);
  const missing = post
    ? [
        !note && !post.title.trim() && "标题",
        !note && !post.description.trim() && "摘要",
        !post.content.trim() && "正文",
        !post.date && "日期",
      ].filter(Boolean)
    : [];
  const disabled = editor.acting || !!editor.server.deletedAt || uploading;
  const previewPane = useRef<HTMLDivElement>(null);
  useEffect(() => {
    function escape(event: KeyboardEvent) {
      if (
        event.key !== "Escape" ||
        event.defaultPrevented ||
        document.querySelector("dialog[open]")
      )
        return;
      if (focus) swapLayout("editor", () => toggle(false));
      else if (panel === true) swapLayout("editor", () => showPanel(false));
    }
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [focus, panel]);
  useEffect(() => {
    if (view !== "split") return;
    const scroller = controllerRef.current?.scrollDOM;
    const pane = previewPane.current;
    if (!scroller || !pane) return;
    const sync = () => {
      pane.scrollTop =
        ((pane.scrollHeight - pane.clientHeight) * scroller.scrollTop) /
        Math.max(1, scroller.scrollHeight - scroller.clientHeight);
    };
    sync();
    scroller.addEventListener("scroll", sync);
    return () => scroller.removeEventListener("scroll", sync);
  }, [view, locale]);
  useEffect(() => {
    const narrow = window.matchMedia("(max-width:760px)");
    function preferSingle() {
      if (narrow.matches) setView((mode) => (mode === "split" ? "edit" : mode));
    }
    narrow.addEventListener("change", preferSingle);
    return () => narrow.removeEventListener("change", preferSingle);
  }, []);
  function togglePanel() {
    if (focus) toggle(false);
    if (view === "split") setView("edit");
    showPanel(
      focus ||
        view === "split" ||
        !(panel ?? window.matchMedia("(min-width: 1180px)").matches),
    );
  }
  async function upload(file: File) {
    setUploading(true);
    try {
      return (await uploadFile(file)).url;
    } catch (e) {
      editor.setError(message(e));
    } finally {
      setUploading(false);
    }
  }
  const update = (patch: Partial<Translation>) =>
    editor.change({
      ...editor.draft,
      data: {
        ...editor.draft.data,
        [locale]: { ...(post || emptyTranslation()), ...patch },
      },
    });
  async function switchLanguage(next: "zh" | "en") {
    if (editor.dirty) {
      try {
        await editor.save();
      } catch {
        return;
      }
    }
    swapLayout("editor", () => {
      toggle(false);
      setLocale(next);
      warn(false);
      setView("edit");
    });
  }
  function prepareNote() {
    if (
      !note ||
      !post?.content.trim() ||
      (post.title.trim() && post.description.trim())
    )
      return;
    const defaults = noteDefaults(post.content, post.date, locale);
    update({
      title: post.title.trim() ? post.title : defaults.title,
      description: post.description.trim()
        ? post.description
        : defaults.description,
    });
  }
  async function publish() {
    if (!post) return;
    if (missing.length) {
      toggle(false);
      if ((!note && !post.description.trim()) || !post.date) {
        setView("edit");
        showPanel(true);
        if (!post.date)
          document
            .querySelector<HTMLDetailsElement>(".draft-extra")
            ?.setAttribute("open", "");
      }
      const field =
        !note && !post.description.trim()
          ? "文章摘要"
          : !post.date
            ? "归档日期"
            : !note && !post.title.trim()
              ? "文章标题"
              : "Markdown 正文";
      if (field === "文章标题" || field === "Markdown 正文") {
        setView("edit");
        showPanel(false);
      }
      requestAnimationFrame(() =>
        document
          .querySelector<HTMLElement>('[aria-label="' + field + '"]')
          ?.focus(),
      );
      warn(true);
      return;
    }
    if (
      !confirm(
        note
          ? "确认发布" +
              (locale === "zh" ? "中文" : "英文") +
              "短记？发布后可在前台「短记」查看。"
          : `将${locale === "zh" ? "中文" : "英文"}版本发布到 ${locale === "zh" ? "/zh" : ""}/blog/${editor.draft.slug}？`,
      )
    )
      return;
    prepareNote();
    await editor.action("publish", locale);
  }
  async function preview() {
    const tab = window.open("", "_blank");
    if (!tab) {
      editor.setError("请允许打开新标签页后重试预览。");
      return;
    }
    tab.opener = null;
    try {
      prepareNote();
      await editor.save();
      tab.location.href = `/admin/posts/${initial.id}/preview?locale=${locale}`;
    } catch {
      tab.close();
    }
  }
  const status = editor.saving
    ? "保存中…"
    : editor.error
      ? "保存失败 / 待处理"
      : editor.dirty
        ? "有未保存的修改"
        : `已保存 ${new Date(editor.server.updatedAt).toLocaleTimeString("zh-CN", { timeZone: "Asia/Shanghai", hour: "2-digit", minute: "2-digit" })}`;

  return (
    <div
      className="editing-cabin"
      data-note={note}
      data-panel={focus || view === "split" ? "false" : (panel ?? "auto")}
      data-mode={view}
      data-focus={focus}
    >
      <header className="draft-top">
        <Link
          href={note ? "/admin/notes" : "/admin/posts"}
          className="draft-back"
          aria-label={label + "列表"}
        >
          <ArrowLeft size={16} />
          <span>{label}列表</span>
        </Link>
        <span
          role="status"
          className="draft-save"
          title="保存时间按北京时间显示"
        >
          {!editor.dirty && !editor.error && <CloudCheck size={15} />}
          {uploading ? "上传图片中…" : status}
        </span>
        {post && (
          <button
            type="button"
            className="draft-settings"
            aria-controls="post-settings"
            onClick={() => swapLayout("editor", togglePanel)}
          >
            <PanelRight size={16} />
            {label}设置
          </button>
        )}
        {post && (
          <ImpactButton
            disabled={disabled}
            input={{
              kind: "posts",
              id: initial.id,
              version: editor.server.version,
              slug: editor.draft.slug,
              locale,
              draft: post,
            }}
          />
        )}
        <Button
          variant="outline"
          size="sm"
          disabled={
            uploading ||
            editor.saving ||
            editor.acting ||
            !!editor.server.deletedAt
          }
          onClick={() => void editor.save().catch(() => {})}
        >
          保存草稿
        </Button>
        <Button
          size="sm"
          disabled={
            !post || editor.acting || !!editor.server.deletedAt || uploading
          }
          onClick={publish}
        >
          {editor.server.published?.[locale]
            ? "发布更新"
            : note
              ? "发布短记"
              : "发布"}
        </Button>
      </header>
      <EditorError
        error={editor.error}
        retry={() => void editor.save().catch(() => {})}
      />
      {editor.server.deletedAt && (
        <div className="my-5 flex items-center justify-between rounded-lg border p-4 text-sm">
          这篇{label}在回收站中。
          <Button variant="outline" onClick={() => editor.action("restore")}>
            恢复为草稿
          </Button>
        </div>
      )}
      <fieldset disabled={disabled} className="min-w-0">
        <legend className="sr-only">{label}编辑</legend>

        {!post ? (
          <div className="py-20 text-center">
            <h1 className="text-xl font-semibold">
              还没有{locale === "en" ? "英文" : "中文"}版本
            </h1>
            <p className="admin-muted mt-3">
              译文独立保存和发布，未发布时网站继续展示已有版本。
            </p>
            <Button
              className="mt-6 mr-3"
              variant="outline"
              onClick={() => switchLanguage(locale === "en" ? "zh" : "en")}
            >
              返回{locale === "en" ? "中文" : "英文"}版本
            </Button>
            <Button
              className="mt-6"
              onClick={() =>
                update({
                  ...emptyTranslation(),
                  ...(note ? { note: true, hideFromBlog: true } : {}),
                })
              }
            >
              开始写{locale === "en" ? "英文" : "中文"}版本
            </Button>
          </div>
        ) : (
          <div className="draft-layout">
            <section className="draft-work">
              <div className="draft-switch">
                <h1 className="sr-only">编辑{label}</h1>
                <div className="draft-languages">
                  {(["zh", "en"] as const).map((lang) => (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => switchLanguage(lang)}
                      aria-pressed={locale === lang}
                      className="draft-lang"
                    >
                      {lang === "zh" ? "中文" : "English"}
                      <span className="lang-state">
                        {editor.server.published?.[lang]
                          ? "已发布"
                          : editor.draft.data[lang]
                            ? "草稿"
                            : "未创建"}
                      </span>
                    </button>
                  ))}
                </div>
                <div className="draft-views">
                  {(
                    [
                      ["edit", "写作", PenLine],
                      ["split", "分栏", Columns2],
                      ["preview", "预览", Eye],
                    ] as const
                  ).map(([id, text, Icon]) => (
                    <button
                      type="button"
                      data-view={id}
                      key={id}
                      aria-pressed={view === id}
                      onClick={() => {
                        const select = () => {
                          setView(id);
                          if (id !== "preview")
                            requestAnimationFrame(() =>
                              controllerRef.current?.focus(),
                            );
                        };
                        if (id === view) select();
                        else swapLayout("editor", select);
                      }}
                    >
                      <Icon />
                      {text}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className="draft-icon"
                  title={focus ? "退出专注 (Esc)" : "专注写作"}
                  aria-label={focus ? "退出专注" : "专注写作"}
                  onClick={() => swapLayout("editor", () => toggle(!focus))}
                >
                  {focus ? <Minimize2 /> : <Maximize2 />}
                </button>
              </div>
              <div className="draft-paper">
                {note && (
                  <p className="short-note-hint">
                    <strong>短记</strong>{" "}
                    直接写正文即可。预览或发布时，空白标题和摘要会从正文提取。
                  </p>
                )}
                <textarea
                  rows={1}
                  aria-label={label + "标题"}
                  className="draft-title"
                  placeholder={note ? "短记标题（选填）" : "文章标题"}
                  value={post.title}
                  maxLength={200}
                  onChange={(event) =>
                    update({
                      title: event.target.value.replace(/[\r\n]+/g, " "),
                    })
                  }
                  onKeyDown={(event) => {
                    if (event.key !== "Enter" || event.nativeEvent.isComposing)
                      return;
                    event.preventDefault();
                    if (view === "preview") setView("edit");
                    requestAnimationFrame(() => controllerRef.current?.focus());
                  }}
                />
                <div className="draft-body">
                  <MarkdownPad
                    key={locale}
                    controllerRef={controllerRef}
                    value={post.content}
                    onChange={(value) => update({ content: value })}
                    disabled={disabled}
                    onImage={upload}
                    pick={() => setPicker("body")}
                  />
                  {view !== "edit" && (
                    <section className="draft-preview" aria-label="网站预览">
                      <div className="draft-preview-head">
                        <Eye size={15} />
                        网站预览
                        <button type="button" onClick={preview}>
                          完整预览 <ExternalLink size={13} />
                        </button>
                      </div>
                      <div ref={previewPane} className="draft-render">
                        <LanguageProvider locale={locale}>
                          <div className="prose min-w-0 max-w-full dark:prose-invert wrap-anywhere">
                            <MarkdownBody
                              content={content || "*预览会显示在这里。*"}
                            />
                          </div>
                        </LanguageProvider>
                      </div>
                    </section>
                  )}
                </div>
                <footer className="draft-meter">
                  <span>{metadata.wordCount} 字</span>
                  <span>
                    <Clock3 size={13} />
                    {metadata.readingMinutes} 分钟阅读
                  </span>
                  <label className="draft-outline" title="跳转到小标题">
                    <ListTree size={15} />
                    大纲 {metadata.toc.length}
                    <select
                      aria-label={label + "大纲"}
                      value=""
                      disabled={!metadata.toc.length}
                      onChange={(e) => {
                        const item = metadata.toc[Number(e.target.value)];
                        if (!item) return;
                        if (view === "preview") {
                          document
                            .getElementById(item.id)
                            ?.scrollIntoView({ block: "start" });
                          return;
                        }
                        const v = controllerRef.current;
                        if (!v) return;
                        const offset = item.offset;
                        if (offset != null && offset <= v.state.doc.length) {
                          v.dispatch({
                            selection: { anchor: offset },
                            scrollIntoView: true,
                          });
                          v.focus();
                        }
                      }}
                    >
                      <option disabled value="">
                        跳到小标题
                      </option>
                      {metadata.toc.map((h, i) => (
                        <option value={i} key={h.id}>
                          {h.depth === 3 ? "　" : ""}
                          {h.title}
                        </option>
                      ))}
                    </select>
                  </label>
                  {view === "edit" && (
                    <button type="button" onClick={preview}>
                      完整预览 <ExternalLink size={13} />
                    </button>
                  )}
                </footer>
              </div>
              {attempted && missing.length > 0 && (
                <p role="alert">发布前还需要填写{missing.join("、")}</p>
              )}
            </section>
            <aside
              className="draft-side"
              id="post-settings"
              aria-label={label + "设置"}
            >
              <div className="draft-side-head">
                <IconTile i={1} />
                <h2>{label}设置</h2>
                <button
                  type="button"
                  className="draft-icon"
                  aria-label={"关闭" + label + "设置"}
                  onClick={() => swapLayout("editor", () => showPanel(false))}
                >
                  <X />
                </button>
              </div>
              {attempted && missing.length > 0 && (
                <p role="alert">请补充{missing.join("、")}</p>
              )}
              <div className="draft-side-fields">
                <label className="admin-field">
                  内容类型
                  <select
                    className="admin-input mt-2"
                    value={note ? "note" : "article"}
                    onChange={(e) => {
                      const next = e.target.value === "note";
                      const legacy = (v: string) =>
                        isNote({ category: v, tags: [] });
                      if (
                        !next &&
                        isNote({ ...post, note: false }) &&
                        !confirm(
                          "转为文章将移除用于识别短记的旧分类或标签，其他分类和标签会保留。继续吗？",
                        )
                      )
                        return;
                      update({
                        note: next,
                        hideFromBlog: next,
                        ...(!next
                          ? {
                              category: legacy(post.category)
                                ? ""
                                : post.category,
                              tags: post.tags.filter((tag) => !legacy(tag)),
                            }
                          : {}),
                      });
                    }}
                  >
                    <option value="article">文章</option>
                    <option value="note">短记</option>
                  </select>
                </label>
                <label className="admin-field">
                  {note ? "摘要（选填）" : "摘要"}
                  <textarea
                    aria-label={label + "摘要"}
                    className="admin-input mt-2 resize-y"
                    placeholder={
                      note ? "默认从正文提取" : "用一两句话概括文章内容"
                    }
                    rows={3}
                    value={post.description}
                    maxLength={1000}
                    onChange={(event) =>
                      update({ description: event.target.value })
                    }
                  />
                </label>
                <div className="admin-field">
                  <div className="flex items-baseline justify-between">
                    <label htmlFor="post-category">分类</label>
                    <Link
                      className="text-xs font-normal text-[var(--ink)]"
                      href="/admin/categories"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      管理分类 ↗
                    </Link>
                  </div>
                  <select
                    id="post-category"
                    className="admin-input mt-2"
                    value={post.category}
                    onChange={(e) => update({ category: e.target.value })}
                  >
                    <option value="">未分类</option>
                    {post.category &&
                      !categories.some(
                        (c) => "@" + c.slug === post.category,
                      ) && (
                        <option value={post.category}>
                          {categoryOf(post.category, categories)?.[locale] ||
                            (post.category.startsWith("@")
                              ? "分类已移除"
                              : post.category)}{" "}
                          · 原分类
                        </option>
                      )}
                    {categories.map((c) => (
                      <option value={"@" + c.slug} key={c.slug}>
                        {c.icon} {c[locale]}
                        {!c.visible ? "（已隐藏）" : ""}
                      </option>
                    ))}
                  </select>
                </div>
                <label className="admin-field">
                  标签（逗号分隔）
                  <TagsInput
                    key={locale}
                    values={post.tags}
                    onChange={(tags) => update({ tags })}
                  />
                </label>

                <label className="admin-field">
                  {label}地址
                  <input
                    className="admin-input mt-2 font-mono"
                    value={editor.draft.slug}
                    disabled={editor.server.locked}
                    onChange={(e) =>
                      editor.change({ ...editor.draft, slug: e.target.value })
                    }
                  />
                  <span className="mt-1 block break-all text-xs font-normal text-muted-foreground">
                    {locale === "zh" ? "/zh" : ""}/blog/{editor.draft.slug}
                    {editor.server.locked && " · 发布后锁定"}
                  </span>
                </label>
              </div>
              <details className="draft-extra">
                <summary>封面、作者与日期</summary>
                <div className="grid gap-4 mt-4">
                  <p className="admin-muted text-xs">
                    {editor.server.firstPublished?.[locale] ? (
                      <PublicationTime at={editor.server.firstPublished[locale]} locale="zh" label />
                    ) : "发布时自动记录北京时间"} · 归档日期用于排序和年月归档
                  </p>
                  <label className="admin-field">
                    归档日期
                    <input
                      type="date"
                      className="admin-input mt-2"
                      aria-label="归档日期"
                      value={post.date}
                      onChange={(e) => update({ date: e.target.value })}
                    />
                  </label>
                  <label className="admin-field">
                    更新日期
                    <input
                      type="date"
                      className="admin-input mt-2"
                      value={post.updatedAt}
                      onChange={(e) => update({ updatedAt: e.target.value })}
                    />
                  </label>
                  <label className="admin-field">
                    作者
                    <input
                      className="admin-input mt-2"
                      value={post.author}
                      placeholder="Actify"
                      onChange={(e) => update({ author: e.target.value })}
                    />
                  </label>
                  <label className="admin-field ">
                    封面地址
                    <div className="mt-2 flex gap-2 min-w-0">
                      <input
                        className="admin-input"
                        value={post.cover}
                        onChange={(e) => update({ cover: e.target.value })}
                      />
                      <Button
                        variant="outline"
                        onClick={() => setPicker("cover")}
                      >
                        选择图片
                      </Button>
                    </div>
                  </label>
                  <label className="admin-field">
                    封面说明
                    <input
                      className="admin-input mt-2"
                      value={post.coverAlt}
                      onChange={(e) => update({ coverAlt: e.target.value })}
                    />
                  </label>
                </div>
              </details>
              <Writer key={"writer" + locale} post={post} update={update} />
              <Revisions
                beforeSchedule={prepareNote}
                editor={editor}
                key={locale}
                locale={locale}
              />
              <div className="draft-check">
                {missing.length ? (
                  <span>待填写 · {missing.join("、")}</span>
                ) : (
                  <span>
                    <Check size={14} />
                    发布信息完整
                  </span>
                )}
                {post.cover && !post.coverAlt && <p>请补充封面说明</p>}
                {/!\[(?:图片说明)?\]\(/.test(post.content) && (
                  <p>请检查正文图片说明</p>
                )}
                {editor.server.published?.[locale] && (
                  <button
                    className="underline underline-offset-4"
                    onClick={() => {
                      if (confirm("撤回当前语言版本？其他已发布译文不受影响。"))
                        void editor.action("unpublish", locale);
                    }}
                  >
                    撤回当前版本
                  </button>
                )}
              </div>
            </aside>
          </div>
        )}
      </fieldset>
      {picker && (
        <MediaPicker
          onClose={() => setPicker(null)}
          onSelect={(media) =>
            picker === "cover"
              ? update({ cover: media.url, coverAlt: media.alt || "" })
              : insertImage(controllerRef.current, media.url, media.alt)
          }
        />
      )}
    </div>
  );
}
