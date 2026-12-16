/* eslint-disable @next/next/no-img-element */
import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowUpRight, Clock3, Github, MessageCircle, Tag } from "lucide-react";
import { messages, type Locale } from "@/lib/i18n";
import { isNote } from "@/lib/notes";
import { categoryPath } from "@/lib/categories";
import type { Translation, ProjectData } from "@/lib/cms-types";
import type { DiscussionPage } from "@/lib/discussion";
import { articleImages } from "@/lib/article-images";
import { publishedMetadata } from "@/lib/posts";
import { markdownMetadata } from "@/lib/markdown";
import { formatDate } from "@/lib/utils";
import { Pixel } from "@/components/lake/frame";
import { ReaderActions } from "@/components/lake/discover";
import { CopyPage, ReaderTools } from "./reader-tools";
import { MarkdownBody } from "./markdown-body";
import { Discussion } from "./discussion";
import "./reading.css";

type Common = {
  slug: string;
  locale: Locale;
  page?: DiscussionPage;
  edit?: string;
  children?: ReactNode;
};

function Top({
  slug,
  locale,
  page,
  edit,
  back,
  label,
  project = false,
}: { back: string; label: string; project?: boolean } & Common) {
  const zh = locale === "zh";
  if (edit)
    return (
      <div className="read-top draft-strip">
        <span>草稿预览 · 仅管理员可见</span>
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
      <div className="read-commands">
        <CopyPage zh={zh} />
        {!project && <ReaderActions slug={slug} />}
        {page && (
          <a
            href="#comments"
            className="read-count"
            aria-label={(zh ? "评论 " : "Comments ") + page.total}
          >
            <MessageCircle size={16} />
            <span>{zh ? "评论" : "Comments"}</span>
            {page.total}
          </a>
        )}
      </div>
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

function Conversation({
  slug,
  locale,
  page,
  note,
  project = false,
}: Common & { project?: boolean; note?: boolean }) {
  return page ? (
    <Discussion
      key={[slug, locale, page.total, page.threads[0]?.id].join(":")}
      target={{ slug, locale, kind: project ? "projects" : "posts" }}
      page={page}
      note={note}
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
  post: Translation & { categorySlug?: string };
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
  return (
    <div className="reading" lang={locale} id="reading-top" data-note={note || undefined}>
      <Top
        {...{ slug, locale, page, edit }}
        back={note ? "/notes" : blog}
        label={note ? (zh ? "全部短记" : "All notes") : t.backBlog}
      />
      {notice && <p className="read-notice">{notice}</p>}
      <Hero
        title={post.title || "未命名文章"}
        description={post.description}
        category={
          <>
            {note && post.category && (
              <>
                {kind}
                <b>/</b>
              </>
            )}
            {post.categorySlug && !edit ? (
              <Link href={categoryPath(post.categorySlug, locale)}>{post.category}</Link>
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
        }
        art={
          post.cover ? (
            <img
              data-zoom
              src={post.cover}
              {...sizes.get(post.cover)}
              decoding="async"
              alt={post.coverAlt || post.title}
            />
          ) : (
            <Pixel kind={note ? 0 : post.project ? 1 : 7} />
          )
        }
      >
        <span className="read-author">
          {avatar ? <img src={avatar} alt="" /> : <Pixel kind={4} />}
          {post.author || name}
        </span>
        {post.date && <time dateTime={post.date}>{formatDate(post.date, locale)}</time>}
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
      <div className="read-sheet" data-outline={toc.length >= 2 || undefined}>
        <ReaderTools slug={slug} cn={zh} toc={toc.map(({ id, title, depth }) => ({ id, title, depth }))} preview={!!edit} />
        <div className="read-text">
          <article
            data-prose
            lang={locale}
            className="prose max-w-none dark:prose-invert wrap-anywhere"
          >
            <MarkdownBody
              content={post.content}
              images={sizes}
              paragraphLabel={edit ? undefined : zh ? "复制段落链接" : "Copy paragraph link"}
            />
          </article>
          {!!post.tags.length && (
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
          )}
          {project && (
            <Link className="read-project" id="article-project" href={"/projects/" + project.slug}>
              {zh ? "关联作品" : "Project"} · {project.name}
              <ArrowUpRight size={16} />
            </Link>
          )}
          <Conversation {...{ slug, locale, page }} note={note} />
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
    status?: ProjectData["status"];
  };
}) {
  const t = messages[locale],
    zh = locale === "zh";
  const archived = p.status === "Archived";
  const pics = p.gallery?.filter(Boolean) ?? [];
  const text =
    p.description + (p.log ? "\n\n## " + (zh ? "更新日志" : "Changelog") + "\n\n" + p.log : "");
  const sizes = await articleImages(p.image, [text, ...pics].join("\n"));
  const toc = (edit ? markdownMetadata(text) : publishedMetadata(text)).toc;
  return (
    <div className="reading" id="reading-top" data-project lang={locale}>
      <Top {...{ slug, locale, page, edit }} back="/projects" label={t.allProjects} project />
      <Hero
        title={p.name || "未命名作品"}
        category={
          <>
            {t.projects}
            {p.status && (
              <>
                <b>/</b>
                {archived ? t.archived : p.status === "Live" ? t.live : t.building}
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
        {p.demo && !archived && (
          <a className="read-visit" href={p.demo} target="_blank" rel="noopener noreferrer">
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
        {!p.github && (!p.demo || archived) && p.technologies.join(" · ")}
      </Hero>
      <div className="read-sheet" data-outline={toc.length >= 2 || undefined}>
        <ReaderTools slug={"project:" + slug} cn={zh} toc={toc.map(({ id, title, depth }) => ({ id, title, depth }))} preview={!!edit} />
        <div className="read-text">
          {archived && p.archivedReason && <p className="read-notice">{p.archivedReason}</p>}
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
              paragraphLabel={edit ? undefined : zh ? "复制段落链接" : "Copy paragraph link"}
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
          <Conversation {...{ slug, locale, page }} project />
          {children}
        </div>
      </div>
    </div>
  );
}
