/* eslint-disable @next/next/no-img-element */
import type { ReactNode } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowUpRight,
  Clock3,
  Github,
  MessageCircle,
  Tag,
} from "lucide-react";
import { messages, type Locale } from "@/lib/i18n";
import { isNote } from "@/lib/notes";
import { categoryPath } from "@/lib/categories";
import type { Translation, ProjectData } from "@/lib/cms-types";
import type { DiscussionPage } from "@/lib/discussion";
import { articleImages } from "@/lib/article-images";
import { publishedMetadata } from "@/lib/posts";
import { markdownMetadata, noteDefaults } from "@/lib/markdown";
import { formatDate } from "@/lib/utils";
import { PublicationTime } from "./publication-time";
import { NoteNavigation, Pixel } from "@/components/lake/frame";
import { ReaderTools } from "./reader-tools";
import { MarkdownBody } from "./markdown-body";
import { Discussion, ReadingActions } from "./discussion";
import "./reading.css";

type Common = {
  slug: string;
  locale: Locale;
  page?: DiscussionPage;
  edit?: string;
  children?: ReactNode;
};

function Top({
  locale,
  edit,
  back,
  label,
  children,
}: { back: string; label: string } & Common) {
  const zh = locale === "zh";
  if (edit)
    return (
      <div className="read-top draft-strip">
        <span>草稿预览 · 仅管理员可见</span>
        {children}
        <Link href={edit}>
          继续编辑 <ArrowUpRight size={14} />
        </Link>
      </div>
    );
  return (
    <div className="read-top">
      <Link href={back}>
        <ArrowLeft size={16} />
        {label}
      </Link>
      {children ?? (
        <a className="read-jump" href="#comments">
          <MessageCircle size={16} />
          {zh ? "前往评论" : "Jump to comments"}
        </a>
      )}
    </div>
  );
}
function Hero({
  art,
  category,
  title,
  description,
  children,
}: {
  art: ReactNode;
  category: ReactNode;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <header className="read-hero">
      <div className="read-intro">
        <div className="read-kicker">
          <i aria-hidden />
          {category}
        </div>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
        <div className="read-byline">{children}</div>
      </div>
      <div className="read-art">{art}</div>
    </header>
  );
}

function Actions({
  slug,
  locale,
  page,
  project = false,
}: Common & { project?: boolean }) {
  return page ? (
    <ReadingActions
      key={[slug, locale, page.helpful].join(":")}
      target={{ slug, locale, kind: project ? "projects" : "posts" }}
      helpful={page.helpful}
    />
  ) : null;
}

function Conversation({
  slug,
  locale,
  page,
  project = false,
}: Common & { project?: boolean }) {
  return page ? (
    <Discussion
      key={[slug, locale, page.total, page.threads[0]?.id].join(":")}
      target={{ slug, locale, kind: project ? "projects" : "posts" }}
      page={page}
    />
  ) : (
    <div className="read-private">
      <MessageCircle size={17} />
      草稿预览不记录阅读，也不会开放评论。
    </div>
  );
}

export async function PostReading({
  post,
  slug,
  locale,
  page,
  edit,
  children,
  name,
  avatar,
  notice,
  project,
}: Common & {
  post: Translation & { categorySlug?: string; parentCategory?: string; parentSlug?: string; publishedAt?: string };
  name: string;
  avatar: string;
  notice?: string;
  project?: { slug: string; name: string };
}) {
  const zh = locale === "zh",
    t = messages[locale],
    note = isNote(post),
    blog = zh ? "/zh/blog" : "/blog";
  const { toc, readingMinutes } = edit
    ? markdownMetadata(post.content)
    : publishedMetadata(post.content);
  const sizes = await articleImages(post.cover, post.content);
  const kind = note ? (zh ? "短记" : "Note") : t.blog;
  const defaults = note ? noteDefaults(post.content, post.date, locale) : null;
  const derivedTitle =
    defaults && (!post.title || post.title.trim() === defaults.title);
  const summary =
    defaults &&
    post.description.trim() !== defaults.description &&
    post.description.trim() !== post.title.trim()
      ? post.description
      : null;
  const category = (
    <>
      {post.parentSlug && (
        <>
          {edit ? post.parentCategory : <Link href={categoryPath(post.parentSlug, locale)}>{post.parentCategory}</Link>}
          <b>/</b>
        </>
      )}
      {post.categorySlug && !edit ? (
        <Link href={categoryPath(post.categorySlug, locale)}>
          {post.category}
        </Link>
      ) : (
        post.category || kind
      )}
      {post.series && (
        <>
          <b>/</b>
          <span>
            {post.series}
            {!!post.chapter && " · " + String(post.chapter).padStart(2, "0")}
          </span>
        </>
      )}
    </>
  );
  const art = post.cover ? (
    <img
      data-zoom
      src={post.cover}
      {...sizes.get(post.cover)}
      decoding="async"
      alt={post.coverAlt || post.title}
    />
  ) : (
    <Pixel kind={note ? 0 : post.project ? 1 : 7} />
  );
  const byline = (
    <>
      <span className="read-author">
        {avatar ? <img src={avatar} alt="" /> : <Pixel kind={4} />}
        {post.author || name}
      </span>
      {note && <span className="note-category">{category}</span>}
      <PublicationTime at={post.publishedAt} date={post.date} locale={locale} />
    </>
  );
  const tools = (
    <ReaderTools
      slug={slug}
      cn={zh}
      toc={toc.map(({ id, title, depth }) => ({ id, title, depth }))}
      preview={!!edit}
    />
  );
  const body = (
    <article
      data-prose
      lang={locale}
      className="prose max-w-none dark:prose-invert wrap-anywhere"
    >
      <MarkdownBody
        content={post.content}
        images={sizes}
        paragraphLabel={
          edit ? undefined : zh ? "复制段落链接" : "Copy paragraph link"
        }
      />
    </article>
  );
  const tags = !!post.tags.length && (
    <div className="read-tags">
      <Tag size={14} />
      {post.tags.map((tag) =>
        edit ? (
          <span key={tag}>{tag}</span>
        ) : (
          <Link key={tag} href={blog + "?tag=" + encodeURIComponent(tag)}>
            {tag}
          </Link>
        ),
      )}
    </div>
  );
  const actions = <Actions {...{ slug, locale, page }} />;
  const outline = toc.length >= 2;
  const compact =
    note &&
    !outline &&
    post.content.length <= 180 &&
    !/!\[|^```|^\||^#{1,6} /m.test(post.content);

  return (
    <div
      className="reading"
      lang={locale}
      id="reading-top"
      data-note={note || undefined}
    >
      <Top
        {...{ slug, locale, page, edit }}
        back={note ? "/notes" : blog}
        label={note ? (zh ? "全部短记" : "All notes") : t.backBlog}
      >
        {outline ? null : tools}
      </Top>
      {notice && <p className="read-notice">{notice}</p>}

      {note && !edit && <NoteNavigation />}
      {!note && (
        <Hero
          title={post.title || "未命名文章"}
          description={post.description}
          category={category}
          art={art}
        >
          {byline}
          <span>
            <Clock3 size={13} />
            {readingMinutes} {t.minRead}
          </span>
          {post.updatedAt && post.updatedAt !== post.date && (
            <time dateTime={post.updatedAt}>
              {t.updated} {formatDate(post.updatedAt, locale)}
            </time>
          )}
        </Hero>
      )}
      <div className="read-sheet" data-outline={outline || undefined}>
        {outline && tools}
        <div className="read-text">
          {note ? (
            <section className="note-paper" data-compact={compact || undefined}>
              <div className="note-main">
                <div className="note-copy">
                  <header>
                    <div className="read-byline">{byline}</div>
                    <h1 className={derivedTitle ? "sr-only" : undefined}>
                      {post.title || defaults?.title}
                    </h1>
                    {summary && <p className="note-intro">{summary}</p>}
                  </header>
                  {compact && body}
                </div>
                {(compact || post.cover) && (
                  <div
                    className="note-art"
                    data-cover={!!post.cover || undefined}
                  >
                    {art}
                  </div>
                )}
              </div>
              {!compact && body}
              {actions}
            </section>
          ) : (
            body
          )}
          {tags}
          {project && (
            <Link
              className="read-project"
              id="article-project"
              href={"/projects/" + project.slug}
            >
              {zh ? "关联作品" : "Project"} · {project.name}
              <ArrowUpRight size={16} />
            </Link>
          )}
          {!note && actions}
          <Conversation {...{ slug, locale, page }} />
          {children}
        </div>
      </div>
    </div>
  );
}

export async function ProjectReading({
  item: p,
  slug,
  locale,
  page,
  edit,
  children,
}: Common & {
  item: Omit<ProjectData, "description" | "status"> & {
    description: string;
    publishedAt?: string;
    status?: ProjectData["status"];
  };
}) {
  const t = messages[locale],
    zh = locale === "zh";
  const archived = p.status === "Archived";
  const pics = p.gallery?.filter(Boolean) ?? [];
  const text =
    p.description +
    (p.log ? "\n\n## " + (zh ? "更新日志" : "Changelog") + "\n\n" + p.log : "");
  const sizes = await articleImages(p.image, [text, ...pics].join("\n"));
  const toc = (edit ? markdownMetadata(text) : publishedMetadata(text)).toc;
  const outline = toc.length >= 2;
  const tools = (
    <ReaderTools
      slug={"project:" + slug}
      cn={zh}
      toc={toc.map(({ id, title, depth }) => ({ id, title, depth }))}
      preview={!!edit}
    />
  );
  return (
    <div className="reading" id="reading-top" data-project lang={locale}>
      <Top
        {...{ slug, locale, page, edit }}
        back="/projects"
        label={t.allProjects}
      >
        {outline ? null : tools}
      </Top>
      <Hero
        title={p.name || "未命名作品"}
        category={
          <>
            {t.projects}
            {p.status && (
              <>
                <b>/</b>
                {archived
                  ? t.archived
                  : p.status === "Live"
                    ? t.live
                    : t.building}
              </>
            )}
            {p.dates && (
              <>
                <b>/</b>
                {p.dates}
              </>
            )}
          </>
        }
        art={
          p.image ? (
            <img src={p.image} data-zoom {...sizes.get(p.image)} alt={p.name} />
          ) : (
            <Pixel kind={1} />
          )
        }
      >
        <PublicationTime at={p.publishedAt} locale={locale} label />
        {(p.github || (p.demo && !archived)) && (
          <div className="read-destinations">
            {p.demo && !archived && (
              <a
                className="read-visit"
                href={p.demo}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t.demo}
                <ArrowUpRight size={15} />
              </a>
            )}
            {p.github && (
              <a href={p.github} target="_blank" rel="noopener noreferrer">
                <Github size={15} />
                GitHub
              </a>
            )}
          </div>
        )}
        {!p.github && (!p.demo || archived) && (
          <span>{p.technologies.join(" · ")}</span>
        )}
      </Hero>
      <div className="read-sheet" data-outline={outline || undefined}>
        {outline && tools}
        <div className="read-text">
          {archived && p.archivedReason && (
            <p className="read-notice">{p.archivedReason}</p>
          )}
          {p.video && (
            <video
              aria-label={p.name}
              className="read-film"
              src={p.video}
              poster={p.image || undefined}
              controls
              playsInline
              preload="metadata"
            />
          )}
          <article
            data-prose
            lang={locale}
            className="prose max-w-none dark:prose-invert wrap-anywhere"
          >
            <MarkdownBody
              content={text}
              images={sizes}
              paragraphLabel={
                edit ? undefined : zh ? "复制段落链接" : "Copy paragraph link"
              }
            />
          </article>
          {!!pics.length && (
            <div className="read-gallery">
              {pics.map((url, i) => (
                <img
                  key={i}
                  data-zoom
                  src={url}
                  {...sizes.get(url)}
                  alt={p.name + " " + (i + 1)}
                  loading="lazy"
                  decoding="async"
                />
              ))}
            </div>
          )}
          {!!p.technologies.length && !!(p.github || (p.demo && !archived)) && (
            <div className="read-tags">
              <Tag size={14} />
              {p.technologies.map((k) => (
                <span key={k}>{k}</span>
              ))}
            </div>
          )}
          <Actions {...{ slug, locale, page }} project />
          <Conversation {...{ slug, locale, page }} project />
          {children}
        </div>
      </div>
    </div>
  );
}
